-- Run ONCE if you already ran supabase-setup.sql before this update (SQL Editor -> New query -> Run).
alter table public.memory_photos
  add column if not exists thumb_url text,
  add column if not exists original_name text;
