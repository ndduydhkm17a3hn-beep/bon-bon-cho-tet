-- ============================================================================
-- Bon Bon Chở Tết — Recap Bính Ngọ 2026 -> Đinh Mùi 2027
-- Supabase SQL Schema (Tables, Triggers, RLS Policies & Storage Bucket)
-- Paste & Run directly in Supabase SQL Editor. Idempotent for safe re-runs.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABLE: public.recaps
-- ----------------------------------------------------------------------------
create table if not exists public.recaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text unique not null check (slug ~ '^[a-z0-9-]{3,40}$'),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '45 days')
);

-- Indexes for foreign key cascades, RLS policy lookups, and expiry cleanup
create index if not exists recaps_user_id_idx on public.recaps (user_id);
create index if not exists recaps_expires_at_idx on public.recaps (expires_at);

-- ----------------------------------------------------------------------------
-- 2. TRIGGER: enforce_max_two_recaps_per_user
--    Blocks INSERT when the same user_id already owns >= 2 recaps.
--    Uses a transaction-scoped advisory lock per user_id to prevent race inserts.
-- ----------------------------------------------------------------------------
create or replace function public.enforce_max_two_recaps_per_user()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  recap_count integer;
begin
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));

  select count(*)
  into recap_count
  from public.recaps
  where user_id = new.user_id;

  if recap_count >= 2 then
    raise exception 'Mỗi tài khoản chỉ tạo tối đa 2 bản Recap'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_max_two_recaps_per_user on public.recaps;
create trigger enforce_max_two_recaps_per_user
  before insert on public.recaps
  for each row
  execute function public.enforce_max_two_recaps_per_user();

-- ----------------------------------------------------------------------------
-- 3. TRIGGER: auto-update updated_at on public.recaps
-- ----------------------------------------------------------------------------
create or replace function public.set_recaps_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists recaps_set_updated_at on public.recaps;
create trigger recaps_set_updated_at
  before update on public.recaps
  for each row
  execute function public.set_recaps_updated_at();

-- ----------------------------------------------------------------------------
-- 4. RLS POLICIES: public.recaps
--    - SELECT: public read (shared links /r/[slug])
--    - INSERT / UPDATE / DELETE: authenticated owner only
--    Uses (select auth.uid()) per Supabase RLS performance guidelines.
-- ----------------------------------------------------------------------------
alter table public.recaps enable row level security;

drop policy if exists "recaps_select_public" on public.recaps;
create policy "recaps_select_public"
  on public.recaps
  for select
  using (true);

drop policy if exists "recaps_insert_own" on public.recaps;
create policy "recaps_insert_own"
  on public.recaps
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "recaps_update_own" on public.recaps;
create policy "recaps_update_own"
  on public.recaps
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "recaps_delete_own" on public.recaps;
create policy "recaps_delete_own"
  on public.recaps
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 5. TABLE: public.push_subscriptions
--    RLS enabled with NO anon/authenticated policies (Service Role only).
-- ----------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  recap_slug text not null default 'home',
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_recap_slug_idx
  on public.push_subscriptions (recap_slug);

alter table public.push_subscriptions enable row level security;

-- Defense in depth: revoke direct privileges from client roles (Service Role only)
revoke all on table public.push_subscriptions from anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. STORAGE BUCKET: recap-photos
--    Public read = true, max 2 MB (2097152 bytes), WebP/JPEG/PNG only.
--    Write policies restrict authenticated users to their own folder:
--    (storage.foldername(name))[1] = auth.uid()::text
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'recap-photos',
  'recap-photos',
  true,
  2097152,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "recap_photos_public_read" on storage.objects;
create policy "recap_photos_public_read"
  on storage.objects
  for select
  using (bucket_id = 'recap-photos');

drop policy if exists "recap_photos_auth_insert_own_folder" on storage.objects;
create policy "recap_photos_auth_insert_own_folder"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'recap-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "recap_photos_auth_update_own_folder" on storage.objects;
create policy "recap_photos_auth_update_own_folder"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'recap-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'recap-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "recap_photos_auth_delete_own_folder" on storage.objects;
create policy "recap_photos_auth_delete_own_folder"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'recap-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
