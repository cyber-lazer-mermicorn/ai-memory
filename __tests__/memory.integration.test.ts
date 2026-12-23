import { Pool } from 'pg';
import { MemoryWriter } from '../lib/memory/writer';
import { PostgresMemoryStore } from '../lib/memory/postgres-store';
import { stripPii, cosineSimilarity } from '../lib/memory/writer';
import { MemoryType, MemoryQuery } from '../lib/memory/types';
import { execSync } from 'child_process';
import * as path from "path";
import * as fs from "fs";
import { TEST_DB } from './setup';

const PROJECT_ROOT = path.resolve(__dirname, '..');

const pool = new Pool({
  host: TEST_DB.host,
  port: TEST_DB.port,
  user: TEST_DB.user,
  password: TEST_DB.password,
  database: TEST_DB.database,
});

const store = new PostgresMemoryStore(pool);

const deterministicEmbedding = (a: number, b: number, c: number): number[] => {
  const v = new Array(1536).fill(0);
  v[0] = a;
  v[1] = b;
  v[2] = c;
  return v;
};

const writer = new MemoryWriter(store, {
  createEmbedding: async (input: string) => deterministicEmbedding(input.charCodeAt(0) % 10, 0.5, 0.25),
});

beforeAll(async () => {
  // Start or reuse test Postgres container.
  try {
    execSync(
      `docker run --name ai-memory-test-db -d -p ${TEST_DB.port}:5432 -e POSTGRES_PASSWORD=${TEST_DB.password} -e POSTGRES_DB=${TEST_DB.database} pgvector/pgvector:pg15`,
      { stdio: 'pipe', timeout: 60000 }
    );
  } catch (e: any) {
    const msg = (e.message || '') + (e.stderr ? e.stderr.toString() : '');
    if (/Bind for 0.0.0.0:5433 failed: port is already allocated|port is already allocated/.test(msg)) {
      try { execSync('docker start ai-memory-test-db', { stdio: 'pipe', timeout: 30000 }); } catch {}
    } else {
      throw e;
    }
  }

  for (let i = 0; i < 30; i++) {
    try {
      execSync(
        `pg_isready -h ${TEST_DB.host} -p ${TEST_DB.port} -U ${TEST_DB.user}`,
        { stdio: 'ignore', timeout: 5000 }
      );
      break;
    } catch {}
    execSync(`sleep 1`);
  }

  const migrationFiles = [
    'supabase/migrations/001_init_episodic_memory.sql',
    'supabase/migrations/002_match_memories_rpc.sql',
  ];
  for (const file of migrationFiles) {
    const sql = fs.readFileSync(path.resolve(PROJECT_ROOT, file), 'utf8');
    await pool.query(sql);
  }
});

afterAll(async () => {
  try {
    await pool.end();
  } catch {}
  try {
    execSync('docker stop ai-memory-test-db', { stdio: 'ignore', timeout: 30000 });
    execSync('docker rm ai-memory-test-db', { stdio: 'ignore', timeout: 30000 });
  } catch {}
});

beforeEach(async () => {
  await pool.query('delete from episodic_memories');
});

describe('PII stripping', () => {
  it('strips emails, phones, SSNs, and card numbers', () => {
    const input = 'Contact jane.doe@example.com at 555-123-4567, SSN 123-45-6789, card 4111-1111-1111-1111';
    const out = stripPii(input);
    expect(out).not.toContain('jane.doe@example.com');
    expect(out).not.toContain('555-123-4567');
    expect(out).not.toContain('123-45-6789');
    expect(out).not.toContain('4111-1111-1111-1111');
    expect(out).toContain('[REDACTED_EMAIL]');
    expect(out).toContain('[REDACTED_PHONE]');
    expect(out).toContain('[REDACTED_SSN]');
    expect(out).toContain('[REDACTED_CARD]');
  });
});

describe('Cosine similarity', () => {
  it('returns 1 for identical vectors and 0 for orthogonal', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
  });
});

describe('Episodic memory write/recall', () => {
  it('writes and recalls a memory for an agent', async () => {
    const res = await writer.write({
      agentId: 'agent-a',
      type: 'episodic',
      content: 'User asked for coffee',
      importance: 0.8,
    });
    expect(res.skipped).toBe(false);
    expect(res.id).toBeDefined();

    const results = await writer.read({ agentId: 'agent-a', type: 'episodic' });
    expect(results.length).toBe(1);
    expect(results[0].content).toBe('User asked for coffee');
    expect(results[0].agentId).toBe('agent-a');
  });

  it('isolates memories by agent', async () => {
    await writer.write({ agentId: 'agent-a', type: 'episodic', content: 'secret a', importance: 0.5 });
    await writer.write({ agentId: 'agent-b', type: 'episodic', content: 'secret b', importance: 0.5 });

    const a = await writer.read({ agentId: 'agent-a', type: 'episodic' });
    const b = await writer.read({ agentId: 'agent-b', type: 'episodic' });
    expect(a.length).toBe(1);
    expect(b.length).toBe(1);
    expect(a[0].content).toBe('secret a');
    expect(b[0].content).toBe('secret b');
  });

  it('skips near-duplicate writes above 0.95 cosine threshold', async () => {
    await writer.write({ agentId: 'agent-a', type: 'episodic', content: 'hello world', importance: 0.5 });

    const res = await writer.write({
      agentId: 'agent-a',
      type: 'episodic',
      content: 'hello world',
      importance: 0.5,
    });
    expect(res.skipped).toBe(true);
    expect(res.reason).toContain('exceeds dedup threshold');

    const all = await writer.read({ agentId: 'agent-a', type: 'episodic' });
    expect(all.length).toBe(1);
  });

  it('does not skip writes below the dedup threshold', async () => {
    const alphaWriter = new MemoryWriter(store, {
      createEmbedding: async () => deterministicEmbedding(1, 0, 0),
    });
    await alphaWriter.write({ agentId: 'agent-a', type: 'episodic', content: 'alpha', importance: 0.5 });

    const betaWriter = new MemoryWriter(store, {
      createEmbedding: async () => deterministicEmbedding(0, 1, 0),
    });
    await betaWriter.write({ agentId: 'agent-a', type: 'episodic', content: 'beta', importance: 0.5 });

    const all = await alphaWriter.read({ agentId: 'agent-a', type: 'episodic' });
    expect(all.length).toBe(2);
  });

  it('sets expiresAt for episodic memories with ttlSeconds', async () => {
    const res = await writer.write({
      agentId: 'agent-a',
      type: 'episodic',
      content: 'temporary',
      importance: 0.5,
      ttlSeconds: 60,
    });
    expect(res.skipped).toBe(false);

    const { rows } = await pool.query('select expires_at from episodic_memories where id = $1', [res.id]);
    expect(rows[0].expires_at).toBeDefined();
    expect(new Date(rows[0].expires_at).getTime()).toBeGreaterThan(Date.now());
  });

  it('soft-deletes expired episodic memories', async () => {
    const expiredWriter = new MemoryWriter(store, {
      createEmbedding: async () => deterministicEmbedding(1, 0.5, 0.25),
    });
    await expiredWriter.write({
      agentId: 'agent-a',
      type: 'episodic',
      content: 'expired soon',
      importance: 0.5,
      expiresAt: new Date(Date.now() - 1000),
    });

    const deleted = await writer.expire();
    expect(deleted).toBeGreaterThanOrEqual(0);

    const remaining = await writer.read({ agentId: 'agent-a', type: 'episodic', includeExpired: false });
    expect(remaining.length).toBe(0);
  });

  it('search by embedding returns most similar first', async () => {
    const nearWriter = new MemoryWriter(store, {
      createEmbedding: async () => deterministicEmbedding(1, 0, 0),
    });
    await nearWriter.write({ agentId: 'agent-a', type: 'episodic', content: 'near match', importance: 0.5 });
    const farWriter = new MemoryWriter(store, {
      createEmbedding: async () => deterministicEmbedding(0, 1, 0),
    });
    await farWriter.write({ agentId: 'agent-a', type: 'episodic', content: 'far match', importance: 0.5 });

    const results = await writer.search(
      { agentId: 'agent-a', type: 'episodic' },
      deterministicEmbedding(1, 0, 0)
    );
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results[0].content).toBe('near match');
  });
});
