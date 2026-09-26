/**
 * Ask the corpus a question, the same way the agent's tool does.
 *
 *   pnpm build && node dist/scripts/kb-query.js "how did he cut call setup latency"
 *
 * Prints what the model would receive, plus the round-trip time — which is the
 * number that decides whether this tool is usable on a live audio turn at all.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RagClient } from '../rag/rag.client';

function loadEnv(): void {
  let raw: string;
  try {
    raw = readFileSync(join(process.cwd(), '.env'), 'utf8');
  } catch {
    return;
  }
  for (const line of raw.split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, '');
    }
  }
}

async function main(): Promise<void> {
  loadEnv();
  const query = process.argv.slice(2).join(' ');
  if (!query) {
    console.error('Usage: node dist/scripts/kb-query.js "<question>"');
    process.exit(1);
  }

  const rag = new RagClient();
  if (!rag.configured) {
    console.error(
      '❌ GCP_PROJECT_ID or RAG_CORPUS_ID is not set in backend/.env',
    );
    process.exit(1);
  }

  const started = Date.now();
  const chunks = await rag.search(query);
  const elapsed = Date.now() - started;

  console.log(`\n"${query}"`);
  console.log(`${chunks.length} chunks in ${elapsed}ms\n`);
  for (const chunk of chunks) {
    console.log(
      `── ${chunk.source}${chunk.distance !== undefined ? `  (distance ${chunk.distance.toFixed(3)})` : ''}`,
    );
    console.log(`${chunk.text.slice(0, 400).replace(/\n+/g, ' ')}…\n`);
  }
}

main().catch((error) => {
  console.error('❌', error instanceof Error ? error.message : error);
  process.exit(1);
});
