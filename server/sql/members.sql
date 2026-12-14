-- Registros de /unete · GuugulUNAM
-- Pega este script en el SQL Editor de Supabase, en el mismo proyecto de la tabla de Navidad.
--
-- El servidor usa SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY, las mismas de Navidad.
-- RLS queda activo y sin políticas para anon/authenticated.
-- Solo el service role puede leer y escribir. Correos y teléfonos no salen por la API pública.

create extension if not exists pgcrypto;

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text not null default '',
  university text not null default '',
  plantel text not null default '',
  career text not null default '',
  semester text not null default '',
  consent boolean not null default true,
  created_at timestamptz not null default now(),
  email_sent boolean not null default false,
  whatsapp_sent boolean not null default false,
  constraint members_email_key unique (email)
);

create index if not exists members_created_at_idx
  on public.members (created_at desc);

alter table public.members enable row level security;

grant usage on schema public to service_role;
grant select, insert, update, delete on table public.members to service_role;
