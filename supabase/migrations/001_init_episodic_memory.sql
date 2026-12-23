-- Enable pgvector extension for cosine similarity search.
create extension if not exists vector;

-- Episodic memory store: events and interactions with TTL-based soft expiry.
create table if not exists episodic_memories (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null,
  type text not null default 'episodic',
  content text not null,
  embedding vector(1536),
  metadata jsonb,
  importance double precision not null default 0.5,
  ttl_seconds bigint,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  last_accessed timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_episodic_memories_agent_id on episodic_memories (agent_id);
create index if not exists idx_episodic_memories_type on episodic_memories (type);
create index if not exists idx_episodic_memories_expires_at on episodic_memories (expires_at);
create index if not exists idx_episodic_memories_deleted_at on episodic_memories (deleted_at);

-- Vector similarity index (cosine) for recall search.
create index if not exists idx_episodic_memories_embedding on episodic_memories
using ivfflat (embedding vector_cosine_ops)
with (lists = 100);

comment on table episodic_memories is 'Episodic memories with PII-stripped content, cosine dedupe, and TTL soft expiry.';
