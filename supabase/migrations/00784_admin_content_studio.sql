-- Configurable admin-managed pages and reusable UI blocks for global and event scopes.
create table if not exists public.admin_content_pages (
  id uuid primary key default gen_random_uuid(),
  scope_type text not null check (scope_type in ('global','event')),
  scope_id text not null default 'global',
  slug text not null,
  title text not null,
  description text not null default '',
  status text not null default 'draft' check (status in ('draft','published','archived')),
  access_level text not null default 'authenticated' check (access_level in ('public','authenticated','admin')),
  sort_order integer not null default 0,
  blocks jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(scope_type,scope_id,slug),
  check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  check (jsonb_typeof(blocks) = 'array' and jsonb_array_length(blocks) <= 100)
);
create index if not exists admin_content_pages_scope_idx on public.admin_content_pages(scope_type,scope_id,status,sort_order);
alter table public.admin_content_pages enable row level security;
drop policy if exists admin_content_pages_read on public.admin_content_pages;
create policy admin_content_pages_read on public.admin_content_pages for select to authenticated
using (
  status='published' and access_level='authenticated'
  or status='published' and access_level='public'
  or exists(select 1 from public.user_roles ur where ur.user_id=(select auth.uid()) and ur.role in ('ADMIN','MAIN_ADMIN'))
);
grant select on public.admin_content_pages to authenticated;
revoke insert,update,delete on public.admin_content_pages from anon,authenticated;

create or replace function public.admin_content_save_page(
 p_id uuid, p_scope_type text, p_scope_id text, p_slug text, p_title text,
 p_description text, p_status text, p_access_level text, p_sort_order integer, p_blocks jsonb
) returns uuid
language plpgsql security definer set search_path=public,auth as $$
declare v_id uuid; v_user uuid:=auth.uid();
begin
 if v_user is null or not exists(select 1 from public.user_roles where user_id=v_user and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień'; end if;
 if p_scope_type not in ('global','event') or (p_scope_type='global' and p_scope_id<>'global') then raise exception 'Nieprawidłowy zakres strony'; end if;
 if p_scope_type='event' and not exists(select 1 from public.winter_fest_events where id=p_scope_id) then raise exception 'Nie znaleziono eventu'; end if;
 if p_slug !~ '^[a-z0-9][a-z0-9-]{0,79}$' or length(trim(p_title)) not between 1 and 120 then raise exception 'Nieprawidłowy adres lub tytuł'; end if;
 if p_status not in ('draft','published','archived') or p_access_level not in ('public','authenticated','admin') then raise exception 'Nieprawidłowe ustawienia publikacji'; end if;
 if jsonb_typeof(p_blocks)<>'array' or jsonb_array_length(p_blocks)>100 then raise exception 'Nieprawidłowa zawartość strony'; end if;
 if exists(select 1 from jsonb_array_elements(p_blocks) b where
   coalesce(b->>'type','') not in ('heading','text','notice','button','divider','stat')
   or length(coalesce(b->>'text',''))>5000
   or length(coalesce(b->>'label',''))>120
   or length(coalesce(b->>'value',''))>120
   or length(coalesce(b->>'href',''))>500
 ) then raise exception 'Blok zawiera nieobsługiwane lub zbyt długie dane'; end if;
 if p_id is null then
   insert into public.admin_content_pages(scope_type,scope_id,slug,title,description,status,access_level,sort_order,blocks,created_by,updated_by)
   values(p_scope_type,p_scope_id,p_slug,trim(p_title),coalesce(p_description,''),p_status,p_access_level,coalesce(p_sort_order,0),p_blocks,v_user,v_user)
   returning id into v_id;
 else
   update public.admin_content_pages set scope_type=p_scope_type,scope_id=p_scope_id,slug=p_slug,title=trim(p_title),
    description=coalesce(p_description,''),status=p_status,access_level=p_access_level,sort_order=coalesce(p_sort_order,0),
    blocks=p_blocks,updated_by=v_user,updated_at=now() where id=p_id returning id into v_id;
   if v_id is null then raise exception 'Nie znaleziono strony'; end if;
 end if;
 return v_id;
end $$;
create or replace function public.admin_content_delete_page(p_id uuid) returns void
language plpgsql security definer set search_path=public,auth as $$
begin
 if auth.uid() is null or not exists(select 1 from public.user_roles where user_id=auth.uid() and role in ('ADMIN','MAIN_ADMIN')) then raise exception 'Brak uprawnień'; end if;
 delete from public.admin_content_pages where id=p_id;
 if not found then raise exception 'Nie znaleziono strony'; end if;
end $$;
revoke all on function public.admin_content_save_page(uuid,text,text,text,text,text,text,text,integer,jsonb) from public,anon;
revoke all on function public.admin_content_delete_page(uuid) from public,anon;
grant execute on function public.admin_content_save_page(uuid,text,text,text,text,text,text,text,integer,jsonb) to authenticated;
grant execute on function public.admin_content_delete_page(uuid) to authenticated;
