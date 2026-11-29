-- Run ONCE (SQL Editor -> New query -> Run) for the "Someday, With You" bucket list.
-- Needs supabase-setup.sql to have been run first (it uses public.is_us()).
create table public.bucket_items (
  item_id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users on delete set null,
  title text not null check (char_length(title) <= 80),
  description text not null default '',
  photo_url text,                       -- optional photo, stored in the private "memories" bucket
  is_done boolean not null default false,
  completed_on date,
  created_at timestamptz not null default now()
);
alter table public.bucket_items enable row level security;
grant select, insert, update, delete on public.bucket_items to authenticated;
create policy "us all" on public.bucket_items for all to authenticated
  using (public.is_us()) with check (public.is_us());
