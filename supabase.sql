-- Michelly Hair · base de dados no Supabase
-- Colar tudo no Supabase → SQL Editor → New query → Run. Só é preciso fazer uma vez.

-- Uma linha por conta, com todos os dados do salão (clientes, vales, definições).
create table if not exists public.salao (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

-- Regras de acesso: cada conta só vê e altera a sua própria linha.
-- Sem login (chave pública sozinha) não se lê nada.
alter table public.salao enable row level security;

drop policy if exists "dona lê"     on public.salao;
drop policy if exists "dona cria"   on public.salao;
drop policy if exists "dona altera" on public.salao;

create policy "dona lê"     on public.salao for select to authenticated using ((select auth.uid()) = user_id);
create policy "dona cria"   on public.salao for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "dona altera" on public.salao for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.salao from anon;
grant select, insert, update on public.salao to authenticated;
