export type MemoryType = 'episodic' | 'semantic' | 'working';

export interface MemoryRecord {
  id?: string;
  agentId: string;
  type: MemoryType;
  content: string;
  embedding?: number[];
  metadata?: Record<string, unknown>;
  importance: number;
  ttlSeconds?: number;
  expiresAt?: Date;
  createdAt?: Date;
  lastAccessed?: Date;
}

export interface MemoryQuery {
  agentId: string;
  type?: MemoryType;
  limit?: number;
  threshold?: number;
  includeExpired?: boolean;
}

export interface MemoryWriteResult {
  id: string;
  agentId: string;
  type: MemoryType;
  content: string;
  skipped: boolean;
  reason?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface MemorySearchResult {
  id: string;
  agentId: string;
  type: MemoryType;
  content: string;
  similarity: number;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  lastAccessed?: Date;
}

export interface MemoryStore {
  insert(input: Omit<MemoryRecord, 'id'>): Promise<{ id: string; createdAt: Date }>;
  selectAgent(agentId: string, opts: { type?: MemoryType; limit?: number; includeExpired?: boolean }): Promise<MemorySearchResult[]>;
  searchByEmbedding(agentId: string, embedding: number[], opts: { threshold?: number; limit?: number; includeExpired?: boolean }): Promise<MemorySearchResult[]>;
  softDeleteExpired(): Promise<number>;
}
