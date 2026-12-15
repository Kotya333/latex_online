-- ==============================================================================
-- TeXSpace — Supabase (PostgreSQL) schema, v2
-- ==============================================================================
-- Run this ENTIRE script in Supabase Dashboard -> SQL Editor -> New query -> Run.
--
-- Что изменилось по сравнению с v1:
--   + texspace_users      — аккаунты (логин + bcrypt-хеш пароля)
--   + texspace_sessions   — серверные сессии (в БД хранится только SHA-256 токена)
--   + texspace_members    — кто имеет доступ к какой комнате
--   + texspace_rooms.owner_id — владелец проекта
--   Безопасность: RLS включён и закрыт для anon/authenticated (deny by default).
--   Доступ к данным идёт ТОЛЬКО через Next.js API (роль postgres, service-уровень),
--   который проверяет сессию и членство в комнате.
--   Supabase Realtime используется только как транспорт (Broadcast) — данные
--   курсора/обновлений не хранятся в Supabase Realtime-таблицах.
-- ==============================================================================

-- 1. Accounts ------------------------------------------------------------------
create table if not exists public.texspace_users (
  id varchar(64) primary key,
  username varchar(32) not null,
  password_hash text not null,
  color varchar(16) not null default '#3b82f6',
  created_at timestamptz not null default now()
);

create unique index if not exists texspace_users_username_lower_idx
  on public.texspace_users (lower(username));

-- 2. Sessions ------------------------------------------------------------------
create table if not exists public.texspace_sessions (
  token_hash varchar(128) primary key,
  user_id varchar(64) not null references public.texspace_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists texspace_sessions_user_id_idx
  on public.texspace_sessions (user_id);

-- 3. Rooms ---------------------------------------------------------------------
-- NOTE: id теперь короткий код комнаты (например 'k7m2p9qx'), поэтому varchar(64),
-- а не uuid. Если таблица texspace_rooms уже существовала со старой схемой —
-- скрипт ниже аккуратно приведёт её к новому виду.
create table if not exists public.texspace_rooms (
  id varchar(64) primary key,
  name text,
  snapshot text not null default '',
  owner_id varchar(64) references public.texspace_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3a. PRE-MIGRATION CLEANUP (важно для баз со старой схемой v1) -----------------
-- Проблема: старые RLS-политики v1 (например "Allow select on texspace_updates",
-- у которых условие USING (room_id is not null)) зависят от колонок, тип которых
-- меняется ниже. PostgreSQL запрещает ALTER COLUMN TYPE, пока от колонки зависит
-- политика: ERROR 0A000 "cannot alter type of a column used in a policy definition".
-- Решение: СНАЧАЛА снимаем ВСЕ политики со старых таблиц (любые имена),
-- затем меняем типы, а RLS включаем заново в разделе 6 (deny-by-default).

do $$
declare
  p record;
  f record;
begin
  -- 1) drop every policy on TeXSpace tables, whatever its name
  for p in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'texspace_rooms', 'texspace_updates', 'texspace_users',
        'texspace_sessions', 'texspace_members'
      )
  loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;

  -- 2) drop legacy v1 RPC helpers (security definer + anon grants) if any remain
  for f in
    select proname, pg_get_function_identity_arguments(oid) as args
    from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname like 'texspace_%'
  loop
    execute format('drop function if exists public.%I(%s)', f.proname, f.args);
  end loop;
end
$$;

-- Миграция со старой схемы v1 (uuid id, FK с texspace_updates, name NOT NULL, без owner_id).
-- ВАЖНО: тип rooms.id нельзя менять, пока на него ссылается FK из texspace_updates,
-- поэтому сначала снимаем FK, конвертируем оба столбца, затем возвращаем FK.
do $$
declare
  r record;
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'texspace_rooms'
      and column_name = 'id' and data_type = 'uuid'
  ) then
    -- 1) drop FK constraints on texspace_updates (they reference texspace_rooms)
    if to_regclass('public.texspace_updates') is not null then
      for r in
        select conname from pg_constraint
        where conrelid = 'public.texspace_updates'::regclass and contype = 'f'
      loop
        execute format('alter table public.texspace_updates drop constraint %I', r.conname);
      end loop;
    end if;

    -- 2) convert rooms.id uuid -> varchar(64)
    alter table public.texspace_rooms alter column id drop default;
    alter table public.texspace_rooms alter column id type varchar(64) using id::text;

    -- 3) convert updates.room_id uuid -> varchar(64) and restore FK
    if to_regclass('public.texspace_updates') is not null then
      alter table public.texspace_updates
        alter column room_id type varchar(64) using room_id::text;
      begin
        alter table public.texspace_updates
          add constraint texspace_updates_room_id_fkey
          foreign key (room_id) references public.texspace_rooms(id) on delete cascade;
      exception when duplicate_object then
        null;
      end;
    end if;
  end if;

  -- name: drop NOT NULL (дефолтное имя даёт приложение)
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'texspace_rooms'
      and column_name = 'name' and is_nullable = 'NO'
  ) then
    alter table public.texspace_rooms alter column name drop not null;
  end if;
end
$$;

-- Владелец (если таблица уже была)
alter table public.texspace_rooms
  add column if not exists owner_id varchar(64);

-- FK владельца добавляем после конвертации типов (id уже varchar(64))
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.texspace_rooms'::regclass and conname = 'texspace_rooms_owner_id_fkey'
  ) then
    alter table public.texspace_rooms
      add constraint texspace_rooms_owner_id_fkey
      foreign key (owner_id) references public.texspace_users(id) on delete set null;
  end if;
end
$$;

-- 4. Membership ----------------------------------------------------------------
create table if not exists public.texspace_members (
  room_id varchar(64) not null references public.texspace_rooms(id) on delete cascade,
  user_id varchar(64) not null references public.texspace_users(id) on delete cascade,
  role varchar(16) not null default 'editor',
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create index if not exists texspace_members_user_id_idx
  on public.texspace_members (user_id);

-- 5. Yjs updates log -----------------------------------------------------------
create table if not exists public.texspace_updates (
  id bigint generated always as identity primary key,
  room_id varchar(64) not null references public.texspace_rooms(id) on delete cascade,
  update_b64 text not null,
  client_id varchar(64),
  created_at timestamptz not null default now()
);

create index if not exists texspace_updates_room_id_id_idx
  on public.texspace_updates (room_id, id);

create index if not exists idx_texspace_rooms_updated_at
  on public.texspace_rooms (updated_at desc);


-- 5b. Файлы комнаты (картинки, .bib, дополнительные .tex и т.п.) --------------
create table if not exists public.texspace_files (
  id varchar(32) primary key,
  room_id varchar(64) not null references public.texspace_rooms(id) on delete cascade,
  name varchar(255) not null,
  mime_type varchar(128) not null default 'application/octet-stream',
  size bigint not null default 0,
  data_b64 text not null,
  uploaded_by varchar(64) references public.texspace_users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists texspace_files_room_id_idx
  on public.texspace_files (room_id);

create unique index if not exists texspace_files_room_name_idx
  on public.texspace_files (room_id, name);

-- 6. Security: RLS deny-by-default ----------------------------------------------
-- Приложение обращается к БД из Next.js API под ролью postgres (DATABASE_URL),
-- поэтому anon/authenticated ключи НЕ должны иметь прямого доступа к таблицам.
alter table public.texspace_users enable row level security;
alter table public.texspace_sessions enable row level security;
alter table public.texspace_rooms enable row level security;
alter table public.texspace_members enable row level security;
alter table public.texspace_updates enable row level security;
alter table public.texspace_files enable row level security;

-- Старые политики v1 уже сняты в разделе 3a (до смены типов колонок).
-- Политик намеренно нет = доступ только через DB-роль (Next.js API).

-- (Политик нет = доступ только через service/DB-роль. Это и требуется.)

-- 7. Старые RPC-функции v1 (texspace_get_updates / texspace_append_update /
--    texspace_save_snapshot) уже удалены динамически в разделе 3a — они были
--    security definer с грантами для anon (дыра) и не нужны в v2.

-- 8. Realtime -------------------------------------------------------------------
-- Broadcast-каналы (yjs-update / awareness) НЕ требуют добавления таблиц
-- в публикацию supabase_realtime — они работают "из коробки".
-- Postgres Changes для этих таблиц не используются.

-- ==============================================================================
-- Готово. Не забудьте прописать в Vercel (Project -> Settings -> Environment
-- Variables) переменные окружения:
--   DATABASE_URL                    — строка подключения Postgres из Supabase
--   NEXT_PUBLIC_SUPABASE_URL        — https://<project-ref>.supabase.co
--   NEXT_PUBLIC_SUPABASE_ANON_KEY   — anon / publishable key
-- ==============================================================================
