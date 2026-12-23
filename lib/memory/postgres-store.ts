import { Pool, PoolClient } from 'pg';
import {
  MemoryRecord,
  MemorySearchResult,
  MemoryStore,
  MemoryType,
} from './types';

export class PostgresMemoryStore implements MemoryStore {
  private pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  async insert(input: Omit<MemoryRecord, 'id'>): Promise<{ id: string; createdAt: Date }> {
    const client: PoolClient = await this.pool.connect();
    try {
      const res = await client.query(
        `insert into episodic_memories
          (agent_id, type, content, embedding, metadata, importance, ttl_seconds, expires_at, created_at, last_accessed, deleted_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, null)
         returning id, created_at`,
        [
          input.agentId,
          input.type,
          input.content,
          input.embedding ? `[${input.embedding.join(',')}]` : null,
          input.metadata ?? null,
          input.importance,
          input.ttlSeconds ?? null,
          input.expiresAt ? input.expiresAt.toISOString() : null,
          new Date().toISOString(),
        ]
      );
      const row = res.rows[0];
      return { id: row.id, createdAt: new Date(row.created_at) };
    } finally {
      client.release();
    }
  }

  async selectAgent(
    agentId: string,
    opts: { type?: MemoryType; limit?: number; includeExpired?: boolean }
  ): Promise<MemorySearchResult[]> {
    let sql = `select id, agent_id, type, content, metadata, created_at, last_accessed, expires_at
               from episodic_memories
               where agent_id = $1 and deleted_at is null`;
    const params: any[] = [agentId];
    let p = 2;

    if (opts.type) {
      sql += ` and type = $${p++}`;
      params.push(opts.type);
    }
    if (!opts.includeExpired) {
      sql += ` and (expires_at is null or expires_at > $${p++})`;
      params.push(new Date().toISOString());
    }
    sql += ` order by created_at desc`;
    if (opts.limit) {
      sql += ` limit $${p++}`;
      params.push(opts.limit);
    }

    const res = await this.pool.query(sql, params);
    return res.rows.map((row) => this.mapRow(row));
  }

  async searchByEmbedding(
    agentId: string,
    embedding: number[],
    opts: { threshold?: number; limit?: number; includeExpired?: boolean }
  ): Promise<MemorySearchResult[]> {
    const vecLiteral = `[${embedding.join(',')}]`;
    let sql = `select id, agent_id, type, content, metadata, created_at, last_accessed,
                      (1 - (embedding <=> $2::vector)) as similarity
               from episodic_memories
               where agent_id = $1
                 and deleted_at is null
                 and embedding is not null
                 and (1 - (embedding <=> $2::vector)) > $${3}`;
    const params: any[] = [agentId, vecLiteral, opts.threshold ?? 0.7];
    let p = 4;

    if (!opts.includeExpired) {
      sql += ` and (expires_at is null or expires_at > $${p++})`;
      params.push(new Date().toISOString());
    }
    sql += ` order by embedding <=> $2::vector`;
    if (opts.limit) {
      sql += ` limit $${p++}`;
      params.push(opts.limit);
    }

    const res = await this.pool.query(sql, params);
    return res.rows.map((row) => ({ ...this.mapRow(row), similarity: Number(row.similarity) }));
  }

  async softDeleteExpired(): Promise<number> {
    const res = await this.pool.query(
      `update episodic_memories set deleted_at = now()
       where expires_at is not null and expires_at < now() and deleted_at is null
       returning id`
    );
    return (res.rowCount ?? 0) as number;
  }

  private mapRow(row: any): MemorySearchResult {
    return {
      id: row.id,
      agentId: row.agent_id,
      type: row.type as MemoryType,
      content: row.content,
      similarity: 1,
      metadata: row.metadata,
      createdAt: new Date(row.created_at),
      lastAccessed: row.last_accessed ? new Date(row.last_accessed) : undefined,
    };
  }
}
