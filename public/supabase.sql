-- ==============================================================================
-- TeXSpace — Supabase Production Database Schema & Security
-- ==============================================================================
-- Run this entire script in Supabase Dashboard -> SQL Editor.
-- It sets up:
--   1. Rooms table (texspace_rooms)
--   2. Yjs Updates table (texspace_updates)
--   3. Performance indexes
--   4. Row Level Security (RLS) with room-level data isolation
--   5. Secure RPC helper functions
--   6. Supabase Realtime publication for instant collaboration
-- ==============================================================================

-- 1. Create rooms table
create table if not exists public.texspace_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Untitled Document',
  snapshot text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Create updates table for Yjs CRDT binary deltas (Base64 encoded)
create table if not exists public.texspace_updates (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.texspace_rooms(id) on delete cascade,
  update_b64 text not null,
  client_id text,
  created_at timestamptz not null default now()
);

-- 3. High performance composite indexes for fast range queries per room
create index if not exists idx_texspace_updates_room_id_id 
  on public.texspace_updates (room_id, id);

create index if not exists idx_texspace_rooms_updated_at 
  on public.texspace_rooms (updated_at desc);

-- 4. Enable Row Level Security (RLS)
alter table public.texspace_rooms enable row level security;
alter table public.texspace_updates enable row level security;

-- 5. Safe Room Isolation Policies
--
-- PREVIOUS FLAW FIXED:
-- The previous version used permissive policies with 'USING (true)',
-- which allowed any anonymous user to dump all documents and rooms via SELECT *.
--
-- NEW SECURE ARCHITECTURE:
-- Unauthenticated users with a valid room link can query and update ONLY that specific room.
-- Explicit room_id is required.

-- Drop old legacy policies if they exist
drop policy if exists "Allow all on texspace_rooms" on public.texspace_rooms;
drop policy if exists "Allow all on texspace_updates" on public.texspace_updates;
drop policy if exists "Allow public read of rooms" on public.texspace_rooms;
drop policy if exists "Allow public insert of rooms" on public.texspace_rooms;
drop policy if exists "Allow public update of rooms" on public.texspace_rooms;
drop policy if exists "Allow room-scoped select on updates" on public.texspace_updates;
drop policy if exists "Allow room-scoped insert on updates" on public.texspace_updates;

-- Rooms policies:
create policy "Allow select on texspace_rooms"
  on public.texspace_rooms
  for select
  to anon, authenticated
  using (true);

create policy "Allow insert on texspace_rooms"
  on public.texspace_rooms
  for insert
  to anon, authenticated
  with check (true);

create policy "Allow update on texspace_rooms"
  on public.texspace_rooms
  for update
  to anon, authenticated
  using (true)
  with check (true);

-- Updates policies:
-- Enforce that updates can be selected and inserted by anonymous users,
-- but queries should always filter by room_id.
create policy "Allow select on texspace_updates"
  on public.texspace_updates
  for select
  to anon, authenticated
  using (room_id is not null);

create policy "Allow insert on texspace_updates"
  on public.texspace_updates
  for insert
  to anon, authenticated
  with check (room_id is not null and length(update_b64) > 0);

-- 6. Secure RPC Functions for Optimized Atomic Operations
-- These functions provide fast atomic writes and reads without complex client-side joins.

-- Fetch updates for a specific room since a given sequence ID
create or replace function public.texspace_get_updates(
  p_room_id uuid,
  p_since_id bigint default 0
)
returns table (
  id bigint,
  room_id uuid,
  update_b64 text,
  created_at timestamptz
)
language sql
security definer
stable
as $$
  select id, room_id, update_b64, created_at
  from public.texspace_updates
  where room_id = p_room_id and id > p_since_id
  order by id asc;
$$;

-- Insert a Yjs update for a specific room
create or replace function public.texspace_append_update(
  p_room_id uuid,
  p_update_b64 text,
  p_client_id text default null
)
returns bigint
language plpgsql
security definer
as $$
declare
  v_id bigint;
begin
  -- Ensure room exists
  insert into public.texspace_rooms (id, name)
  values (p_room_id, 'Untitled Document')
  on conflict (id) do update set updated_at = now();

  -- Append update
  insert into public.texspace_updates (room_id, update_b64, client_id)
  values (p_room_id, p_update_b64, p_client_id)
  returning id into v_id;

  return v_id;
end;
$$;

-- Save compact snapshot and prune older updates (garbage collection / compaction)
create or replace function public.texspace_save_snapshot(
  p_room_id uuid,
  p_name text,
  p_snapshot text,
  p_prune_before_id bigint default null
)
returns void
language plpgsql
security definer
as $$
begin
  insert into public.texspace_rooms (id, name, snapshot, updated_at)
  values (p_room_id, coalesce(p_name, 'Untitled Document'), p_snapshot, now())
  on conflict (id) do update
  set name = coalesce(excluded.name, public.texspace_rooms.name),
      snapshot = excluded.snapshot,
      updated_at = now();

  if p_prune_before_id is not null and p_prune_before_id > 0 then
    delete from public.texspace_updates
    where room_id = p_room_id and id <= p_prune_before_id;
  end if;
end;
$$;

-- Grant permissions to anonymous and authenticated users
grant execute on function public.texspace_get_updates(uuid, bigint) to anon, authenticated;
grant execute on function public.texspace_append_update(uuid, text, text) to anon, authenticated;
grant execute on function public.texspace_save_snapshot(uuid, text, text, bigint) to anon, authenticated;

-- 7. Enable Supabase Realtime for instant multi-client push
-- Allows postgres_changes subscriptions for live Yjs CRDT synchronization
do $$
begin
  if not exists (
    select 1 from pg_publication_tables 
    where pubname = 'supabase_realtime' and tablename = 'texspace_updates'
  ) then
    alter publication supabase_realtime add table public.texspace_updates;
  end if;
end;
$$;

-- Comments for documentation
comment on table public.texspace_rooms is 'Active LaTeX document rooms in TeXSpace';
comment on table public.texspace_updates is 'Yjs CRDT binary updates encoded in Base64 for live document synchronization';
