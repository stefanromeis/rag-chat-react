-- Live demo backend: passages with gte-small embeddings, a cache of finished answers, and usage quotas.
create extension if not exists vector with schema extensions;

create table public.passages (
  id text primary key,
  document_id text not null,
  title text not null,
  page int not null,
  url text,
  content text not null,
  embedding extensions.vector(384) not null
);

create table public.answer_cache (
  key text primary key,
  events jsonb not null,
  created_at timestamptz not null default now()
);

create table public.quota (
  key text not null,
  window_start timestamptz not null,
  count int not null,
  primary key (key, window_start)
);

-- Only the service role (inside the Edge Function) reads or writes these tables.
alter table public.passages enable row level security;
alter table public.answer_cache enable row level security;
alter table public.quota enable row level security;

create function public.match_passages(query_embedding extensions.vector(384), match_count int)
returns table (id text, document_id text, title text, page int, url text, content text, similarity float)
language sql stable
set search_path = public, extensions
as $$
  select p.id, p.document_id, p.title, p.page, p.url, p.content,
         1 - (p.embedding <=> query_embedding) as similarity
  from public.passages p
  order by p.embedding <=> query_embedding
  limit match_count;
$$;

-- Counts one use of `p_key` in the current window. Returns false (and counts nothing) when the limit is reached.
create function public.take_quota(p_key text, p_limit int, p_window interval)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / extract(epoch from p_window)) * extract(epoch from p_window));
  v_count int;
begin
  insert into public.quota as q (key, window_start, count)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set count = q.count + 1
    where q.count < p_limit
  returning q.count into v_count;
  return v_count is not null;
end;
$$;

revoke execute on function public.match_passages(extensions.vector, int) from public, anon, authenticated;
revoke execute on function public.take_quota(text, int, interval) from public, anon, authenticated;

grant select, insert, update, delete on public.passages, public.answer_cache, public.quota to service_role;
grant execute on function public.match_passages(extensions.vector, int) to service_role;
grant execute on function public.take_quota(text, int, interval) to service_role;
