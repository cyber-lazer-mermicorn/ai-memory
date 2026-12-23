import { MemoryRecord, MemoryQuery, MemoryWriteResult, MemorySearchResult, MemoryStore, MemoryType } from './types';

const COSINE_DEDUP_THRESHOLD = 0.95;

const PII_PATTERNS: [RegExp, string][] = [
  // Email addresses
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]'],
  // US phone numbers
  [/\b\d{3}[-. ]?\d{3}[-. ]?\d{4}\b/g, '[REDACTED_PHONE]'],
  // US SSN
  [/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_SSN]'],
  // Credit card numbers (13-19 digits, space/dash separated)
  [/\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b/g, '[REDACTED_CARD]'],
];

export function stripPii(content: string): string {
  let stripped = content;
  for (const [pattern, replacement] of PII_PATTERNS) {
    stripped = stripped.replace(pattern, replacement);
  }
  return stripped;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface EmbeddingProvider {
  createEmbedding(input: string): Promise<number[]>;
}

export class MemoryWriter {
  private store: MemoryStore;
  private embeddings: EmbeddingProvider;

  constructor(store: MemoryStore, embeddings: EmbeddingProvider) {
    this.store = store;
    this.embeddings = embeddings;
  }

  async write(input: MemoryRecord): Promise<MemoryWriteResult> {
    const strippedContent = stripPii(input.content);

    const embedding = await this.embeddings.createEmbedding(strippedContent);

    // Deduplication: skip write if a near-identical memory already exists (> 0.95 cosine).
    const near = await this.store.searchByEmbedding(input.agentId, embedding, {
      threshold: COSINE_DEDUP_THRESHOLD,
      limit: 1,
      includeExpired: true,
    });

    if (near.length > 0) {
      const best = near[0];
      return {
        id: best.id,
        agentId: input.agentId,
        type: input.type,
        content: strippedContent,
        skipped: true,
        reason: `cosine similarity ${best.similarity.toFixed(4)} exceeds dedup threshold ${COSINE_DEDUP_THRESHOLD}`,
        metadata: input.metadata,
        createdAt: new Date(best.createdAt),
      };
    }

    const expiresAt =
      input.type === 'episodic' && input.ttlSeconds
        ? new Date(Date.now() + input.ttlSeconds * 1000)
        : input.expiresAt ?? undefined;

    const { id, createdAt } = await this.store.insert({
      agentId: input.agentId,
      type: input.type,
      content: strippedContent,
      embedding,
      metadata: input.metadata,
      importance: input.importance,
      ttlSeconds: input.ttlSeconds,
      expiresAt,
    });

    return {
      id,
      agentId: input.agentId,
      type: input.type,
      content: strippedContent,
      skipped: false,
      metadata: input.metadata,
      createdAt,
    };
  }

  async read(query: MemoryQuery): Promise<MemorySearchResult[]> {
    return this.store.selectAgent(query.agentId, {
      type: query.type,
      limit: query.limit,
      includeExpired: query.includeExpired ?? false,
    });
  }

  async search(query: MemoryQuery, queryEmbedding: number[]): Promise<MemorySearchResult[]> {
    return this.store.searchByEmbedding(query.agentId, queryEmbedding, {
      threshold: query.threshold ?? 0.7,
      limit: query.limit ?? 10,
      includeExpired: query.includeExpired ?? false,
    });
  }

  async expire(): Promise<number> {
    return this.store.softDeleteExpired();
  }
}

export { COSINE_DEDUP_THRESHOLD };
