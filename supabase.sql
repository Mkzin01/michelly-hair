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

-- ---------------------------------------------------------------------------
-- Cartão da cliente (link curto, ex.: .../c#Ab3xK9q)
-- Devolve só o que aparece no cartão daquela cliente: nome, carimbos, visitas,
-- código de indicação, próxima marcação e os contactos do salão.
-- Nunca devolve o telemóvel da cliente, a ficha técnica nem as outras clientes.
create or replace function public.cartao(k text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with hit as (
    select x.cli, s.data -> 'settings' as st
    from public.salao s, jsonb_array_elements(s.data -> 'clients') as x(cli)
    where length(k) between 7 and 12 and x.cli ->> 'key' = k
    limit 1
  )
  select jsonb_build_object(
    'n',     cli ->> 'name',
    'st',    coalesce((cli ->> 'stamps')::int, 0),
    'pz',    coalesce((cli ->> 'prize')::int, 0),
    'since', (select min(v ->> 'date') from jsonb_array_elements(coalesce(cli -> 'visits', '[]')) v),
    'vis',   (select count(*) from jsonb_array_elements(coalesce(cli -> 'visits', '[]')) v
              where coalesce(v ->> 'reward', 'false') <> 'true'),
    'code',  coalesce(cli ->> 'code', ''),
    'need',  coalesce((st ->> 'need')::int, 5),
    'min',   coalesce((st ->> 'minValue')::numeric, 30),
    'vipAt', coalesce((st ->> 'vipAt')::int, 10),
    'nx',    case when cli -> 'next' ->> 'date' >= to_char(now() at time zone 'Europe/Lisbon', 'YYYY-MM-DD')
             then jsonb_build_object('d', cli -> 'next' ->> 'date', 'h', coalesce(cli -> 'next' ->> 'time', ''),
                                     'desc', cli -> 'next' ->> 'desc', 'cat', cli -> 'next' ->> 'cat') end,
    'h',     coalesce((
               select jsonb_agg(jsonb_build_object(
                        'd', z.v ->> 'date',
                        'desc', nullif(regexp_replace(coalesce(z.v ->> 'desc', ''), '\s*\(oferta do cartão\)', '', 'i'), ''),
                        'cat', z.v ->> 'cat',
                        'r', case when z.v ->> 'reward' = 'true' then 1 else 0 end) order by z.o desc)
               from (select v, o from jsonb_array_elements(coalesce(cli -> 'visits', '[]')) with ordinality as t(v, o)
                     order by o desc limit 6) z), '[]'::jsonb),
    'u',     to_char(now() at time zone 'Europe/Lisbon', 'YYYY-MM-DD'),
    'sl',    jsonb_build_object('n', st ->> 'salon', 'o', st ->> 'owner', 'ph', st ->> 'phone',
                                'ig', st ->> 'instagram', 'rv', st ->> 'review')
  )
  from hit;
$$;

revoke all on function public.cartao(text) from public;
grant execute on function public.cartao(text) to anon, authenticated;

notify pgrst, 'reload schema';
