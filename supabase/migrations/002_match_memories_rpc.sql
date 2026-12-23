-- pgvector cosine similarity search RPC for episodic memory recall.
create or replace function match_memories (
  query_embedding vector(1536),
  agent_id text,
  match_threshold double precision default 0.7,
  match_count int default 10,
  include_expired boolean default false
)
returns table (
  id uuid,
  agent_id text,
  type text,
  content text,
  similarity double precision,
  metadata jsonb,
  created_at timestamptz,
  last_accessed timestamptz
)
language sql stable as $$
  select
    e.id,
    e.agent_id,
    e.type,
    e.content,
    1 - (e.embedding <=> query_embedding) as similarity,
    e.metadata,
    e.created_at,
    e.last_accessed
  from episodic_memories e
  where e.agent_id = match_memories.agent_id
    and e.deleted_at is null
    and (include_expired or e.expires_at is null or e.expires_at > now())
    and e.embedding is not null
    and 1 - (e.embedding <=> query_embedding) > match_memories.match_threshold
  order by e.embedding <=> query_embedding
  limit match_memories.match_count;
$$;

comment on function match_memories is 'Cosine-similarity recall over episodic_memories via pgvector.';
