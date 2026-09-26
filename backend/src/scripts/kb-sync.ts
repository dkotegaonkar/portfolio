/**
 * Publish the knowledge base to GCS and load it into a Vertex AI RAG corpus.
 *
 *   pnpm build && node dist/scripts/kb-sync.js            # upload + import
 *   pnpm build && node dist/scripts/kb-sync.js --upload   # upload only
 *   pnpm build && node dist/scripts/kb-sync.js --import    # import only
 *
 * Idempotent. Re-running re-uploads changed files and re-imports them; Vertex
 * replaces files with the same display name rather than duplicating them, so
 * regenerating the knowledge base and running this again is the normal update
 * path.
 *
 * Reads credentials from GOOGLE_APPLICATION_CREDENTIALS (backend/google.json).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Storage } from '@google-cloud/storage';
import { GoogleAuth } from 'google-auth-library';

function loadEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  let raw: string;
  try {
    raw = readFileSync(join(process.cwd(), '.env'), 'utf8');
  } catch {
    return env;
  }
  for (const line of raw.split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    env[match[1]] = match[2].trim().replace(/^["']|["']$/g, '');
  }
  return env;
}

const env = { ...loadEnv(), ...process.env };

// GoogleAuth reads process.env directly, so anything that came from .env has
// to be put back before the client is constructed.
for (const key of ['GOOGLE_APPLICATION_CREDENTIALS', 'GCP_PROJECT_ID']) {
  if (env[key] && !process.env[key]) process.env[key] = env[key];
}

const PROJECT = env.GCP_PROJECT_ID;
const LOCATION = env.VERTEX_LOCATION ?? 'us-central1';
const BUCKET = env.KB_BUCKET ?? 'dhruv-portfolio-kb';
const PREFIX = env.KB_PREFIX ?? 'knowledge-base';
const KB_DIR = resolve(process.cwd(), '..', 'knowledge-base');
const CORPUS_NAME = env.RAG_CORPUS_DISPLAY_NAME ?? 'dhruv-work-history';
/**
 * text-embedding-005 is the current Vertex text embedding model and is what
 * RAG Engine defaults to. Pinned explicitly so a default change upstream does
 * not silently re-embed the corpus differently.
 */
const EMBEDDING_MODEL = env.RAG_EMBEDDING_MODEL ?? 'text-embedding-005';

const auth = new GoogleAuth({
  scopes: ['https://www.googleapis.com/auth/cloud-platform'],
});

const api = `https://${LOCATION}-aiplatform.googleapis.com/v1`;
const parent = () => `projects/${PROJECT}/locations/${LOCATION}`;

async function call<T>(
  url: string,
  method: 'GET' | 'POST',
  body?: unknown,
): Promise<T> {
  const client = await auth.getClient();
  const { token } = await client.getAccessToken();
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  if (!response.ok)
    throw new Error(`${method} ${url}\n${response.status} ${text}`);
  return (text ? JSON.parse(text) : {}) as T;
}

async function upload(): Promise<void> {
  const storage = new Storage({ projectId: PROJECT });
  const bucket = storage.bucket(BUCKET);

  const [exists] = await bucket.exists();
  if (!exists) {
    console.log(`Creating gs://${BUCKET} in ${LOCATION}…`);
    // Uniform access: the corpus reads via IAM, so per-object ACLs would only
    // be a way to get the permissions subtly wrong.
    await storage.createBucket(BUCKET, {
      location: LOCATION,
      uniformBucketLevelAccess: true,
    });
  } else {
    console.log(`Bucket gs://${BUCKET} already exists.`);
  }

  // README.md documents the corpus rather than being part of it; indexing it
  // would put "here is how to regenerate the knowledge base" into answers.
  const files = readdirSync(KB_DIR).filter(
    (f) => f.endsWith('.md') && f !== 'README.md',
  );
  if (files.length === 0) throw new Error(`No .md files in ${KB_DIR}`);

  for (const file of files) {
    await bucket.upload(join(KB_DIR, file), {
      destination: `${PREFIX}/${file}`,
      contentType: 'text/markdown',
    });
    console.log(`  ✓ ${PREFIX}/${file}`);
  }
  console.log(`Uploaded ${files.length} files to gs://${BUCKET}/${PREFIX}/`);
}

type Corpus = { name: string; displayName?: string };

async function findOrCreateCorpus(): Promise<string> {
  const list = await call<{ ragCorpora?: Corpus[] }>(
    `${api}/${parent()}/ragCorpora?pageSize=100`,
    'GET',
  );
  const existing = list.ragCorpora?.find((c) => c.displayName === CORPUS_NAME);
  if (existing) {
    console.log(`Reusing corpus ${existing.name}`);
    return existing.name;
  }

  console.log(`Creating corpus "${CORPUS_NAME}"…`);
  const operation = await call<{ name: string }>(
    `${api}/${parent()}/ragCorpora`,
    'POST',
    {
      displayName: CORPUS_NAME,
      description:
        'Engineering work history of Dhruv Kotegaonkar at Mple.AI, derived from ' +
        'commit history across mple-nestjs, mple-admin, mple-frontend and ' +
        'mple-result-processing (Sept 2025 – Sept 2026).',
      vectorDbConfig: {
        ragEmbeddingModelConfig: {
          vertexPredictionEndpoint: {
            endpoint: `${parent()}/publishers/google/models/${EMBEDDING_MODEL}`,
          },
        },
      },
    },
  );

  const done = await waitForOperation<{ name: string }>(operation.name);
  console.log(`Created corpus ${done.name}`);
  return done.name;
}

async function waitForOperation<T>(operationName: string): Promise<T> {
  for (let attempt = 0; attempt < 120; attempt++) {
    const op = await call<{ done?: boolean; response?: T; error?: unknown }>(
      `${api}/${operationName}`,
      'GET',
    );
    if (op.done) {
      if (op.error) throw new Error(JSON.stringify(op.error));
      return op.response as T;
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error(`Operation ${operationName} did not finish in 10 minutes`);
}

async function importFiles(corpus: string): Promise<void> {
  console.log(`Importing gs://${BUCKET}/${PREFIX}/ into ${corpus}…`);
  const operation = await call<{ name: string }>(
    `${api}/${corpus}/ragFiles:import`,
    'POST',
    {
      importRagFilesConfig: {
        gcsSource: { uris: [`gs://${BUCKET}/${PREFIX}`] },
        // These docs are prose with headed sections. 1024 tokens keeps a
        // section mostly intact; the overlap stops a chunk boundary from
        // cutting an explanation in half.
        ragFileTransformationConfig: {
          ragFileChunkingConfig: {
            fixedLengthChunking: { chunkSize: 1024, chunkOverlap: 200 },
          },
        },
      },
    },
  );

  await waitForOperation(operation.name);

  const files = await call<{ ragFiles?: { displayName?: string }[] }>(
    `${api}/${corpus}/ragFiles?pageSize=100`,
    'GET',
  );
  console.log(`Corpus now holds ${files.ragFiles?.length ?? 0} files.`);
  console.log('\nAdd this to backend/.env:');
  console.log(`  GCP_PROJECT_ID=${PROJECT}`);
  console.log(`  VERTEX_LOCATION=${LOCATION}`);
  console.log(`  RAG_CORPUS_ID=${corpus.split('/').pop()}`);
}

async function main(): Promise<void> {
  if (!PROJECT) {
    console.error('❌ GCP_PROJECT_ID is not set (backend/.env)');
    process.exit(1);
  }
  if (!env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.error(
      '❌ GOOGLE_APPLICATION_CREDENTIALS is not set — point it at backend/google.json',
    );
    process.exit(1);
  }

  const only = process.argv.find((a) => a.startsWith('--'));
  if (only !== '--import') await upload();
  if (only !== '--upload') {
    const corpus = await findOrCreateCorpus();
    await importFiles(corpus);
  }
  console.log('\nDone.');
}

main().catch((error) => {
  console.error('❌', error instanceof Error ? error.message : error);
  process.exit(1);
});
