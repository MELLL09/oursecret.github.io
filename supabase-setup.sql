-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Before running: Authentication -> Users -> Add user: us.littleplace@example.com, password = your passcode, Auto Confirm ON.

create table public.partners (user_id uuid primary key references auth.users on delete cascade, nickname text not null);
create table public.settings (key text primary key, value jsonb not null);
create table public.memories (
  memory_id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users on delete set null,
  title text not null check (char_length(title) <= 80),
  memory_date date not null,
  category text not null check (category in ('dates','occasions','random','travel')),
  description text not null default '',
  is_favorite boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.memory_photos (
  photo_id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories on delete cascade,
  photo_url text not null,            -- original file (never resized)
  thumb_url text,                     -- small WebP preview
  original_name text,
  sort_order int not null default 0,
  uploaded_at timestamptz not null default now()
);

-- The one shared account allowed in.
insert into public.partners (user_id, nickname)
select id, 'Us' from auth.users where email = 'us.littleplace@example.com';

create function public.is_us() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.partners where user_id = auth.uid())
$$;

alter table public.partners enable row level security;
alter table public.settings enable row level security;
alter table public.memories enable row level security;
alter table public.memory_photos enable row level security;
grant select on public.partners to authenticated;
grant select, insert, update, delete on public.settings, public.memories, public.memory_photos to authenticated;

create policy "us read" on public.partners for select to authenticated using (public.is_us());
create policy "us all" on public.settings for all to authenticated using (public.is_us()) with check (public.is_us());
create policy "us all" on public.memories for all to authenticated using (public.is_us()) with check (public.is_us());
create policy "us all" on public.memory_photos for all to authenticated using (public.is_us()) with check (public.is_us());

insert into storage.buckets (id, name, public) values ('memories', 'memories', false) on conflict do nothing;
create policy "us files" on storage.objects for all to authenticated
  using (bucket_id = 'memories' and public.is_us()) with check (bucket_id = 'memories' and public.is_us());
