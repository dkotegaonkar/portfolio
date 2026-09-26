import { GoogleAuth } from 'google-auth-library';

/**
 * Retrieval against a Vertex AI RAG Engine corpus.
 *
 * The corpus holds a knowledge base generated from Dhruv's commit history
 * across the four Mple.AI repositories — far more detail than fits in a system
 * prompt. The agent reaches it through the `search_work_history` tool.
 *
 * Latency is the whole design constraint here. Live API function calls are
 * synchronous: the model stops generating until the tool returns, and the
 * visitor hears that as dead air. So this client keeps `similarityTopK` small,
 * caps itself with an abort timeout, and returns an empty result rather than
 * throwing — an agent that says "I don't have that detail" is better than one
 * that stalls for three seconds or drops the turn.
 */

const DEFAULT_LOCATION = 'us-central1';

export type RagChunk = {
  /** Source file in the corpus, e.g. `11-outbound-calling-platform.md`. */
  source: string;
  text: string;
  /** Vector distance; lower is closer. Absent on some responses. */
  distance?: number;
};

type RetrieveContextsResponse = {
  contexts?: {
    contexts?: {
      sourceUri?: string;
      sourceDisplayName?: string;
      text?: string;
      distance?: number;
    }[];
  };
};

export class RagClient {
  private readonly auth: GoogleAuth;
  private readonly project: string;
  private readonly location: string;
  private readonly corpus: string;
  /** Token minting is ~100ms uncached, which is most of our latency budget. */
  private token?: { value: string; expiresAt: number };

  constructor() {
    this.project = process.env.GCP_PROJECT_ID ?? '';
    this.location = process.env.VERTEX_LOCATION ?? DEFAULT_LOCATION;
    // Either a bare numeric id or a full resource name.
    this.corpus = process.env.RAG_CORPUS_ID ?? '';
    this.auth = new GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/cloud-platform'],
    });
  }

  /** False when the corpus isn't configured, so the tool can be left out entirely. */
  get configured(): boolean {
    return Boolean(this.project && this.corpus);
  }

  private get corpusPath(): string {
    return this.corpus.startsWith('projects/')
      ? this.corpus
      : `projects/${this.project}/locations/${this.location}/ragCorpora/${this.corpus}`;
  }

  private async accessToken(): Promise<string> {
    if (this.token && Date.now() < this.token.expiresAt)
      return this.token.value;
    const client = await this.auth.getClient();
    const { token, res } = await client.getAccessToken();
    if (!token) throw new Error('no access token');
    // getAccessToken does not surface expiry directly; 45 minutes is safely
    // inside the 60-minute lifetime.
    void res;
    this.token = { value: token, expiresAt: Date.now() + 45 * 60_000 };
    return token;
  }

  /**
   * Semantic search over the corpus. Never throws — callers are on the audio
   * hot path.
   */
  async search(query: string, topK = 4, timeoutMs = 2500): Promise<RagChunk[]> {
    if (!this.configured || !query.trim()) return [];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const token = await this.accessToken();
      const url =
        `https://${this.location}-aiplatform.googleapis.com/v1/` +
        `projects/${this.project}/locations/${this.location}:retrieveContexts`;

      const response = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          vertexRagStore: {
            ragResources: [{ ragCorpus: this.corpusPath }],
          },
          query: { text: query, ragRetrievalConfig: { topK } },
        }),
      });

      if (!response.ok) {
        throw new Error(`${response.status} ${await response.text()}`);
      }

      const body = (await response.json()) as RetrieveContextsResponse;
      return (body.contexts?.contexts ?? [])
        .filter((c) => c.text)
        .map((c) => ({
          source:
            c.sourceDisplayName ??
            c.sourceUri?.split('/').pop() ??
            'knowledge base',
          text: c.text as string,
          distance: c.distance,
        }));
    } catch (error) {
      // Aborts are expected under load; anything else is worth seeing in logs.
      if ((error as Error).name !== 'AbortError') {
        console.error('[rag] retrieval failed:', (error as Error).message);
      }
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}
