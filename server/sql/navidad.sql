-- Minijuego de Navidad · GuugulUNAM
-- Pega este script en el SQL Editor de Supabase (o en cualquier Postgres).
--
-- Después, en el servidor (nunca en el frontend), define:
--   SUPABASE_URL=https://TU_PROYECTO.supabase.co
--   SUPABASE_SERVICE_ROLE_KEY=la clave service_role
--
-- RLS queda activo y sin políticas para anon/authenticated.
-- Solo el service role (que omite RLS) puede leer y escribir.
-- Así la columna contact no sale por la API pública de Supabase.

create extension if not exists pgcrypto;

create table if not exists public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  used boolean not null default false
);

create index if not exists game_sessions_started_at_idx
  on public.game_sessions (started_at);

create table if not exists public.leaderboard (
  id uuid primary key default gen_random_uuid(),
  player_name text not null,
  contact text not null,
  score integer not null,
  created_at timestamptz not null default now(),
  constraint leaderboard_player_name_len check (char_length(player_name) between 1 and 20),
  constraint leaderboard_contact_len check (char_length(contact) between 2 and 80),
  constraint leaderboard_score_positive check (score > 0),
  constraint leaderboard_contact_key unique (contact)
);

create index if not exists leaderboard_score_idx
  on public.leaderboard (score desc, created_at asc);

alter table public.game_sessions enable row level security;
alter table public.leaderboard enable row level security;

-- Las tablas nuevas no entran solas a la Data API. Solo service_role,
-- que es la clave secreta del servidor y omite RLS.
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.game_sessions to service_role;
grant select, insert, update, delete on table public.leaderboard to service_role;
