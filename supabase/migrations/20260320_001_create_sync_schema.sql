-- Shopping List Sync Schema
-- Creates tables for syncing shopping lists, items, and shared lists across devices.

-- 1. User profiles (extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Lists (personal shopping lists)
create table if not exists public.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Shopping List',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_lists_user_id on public.lists(user_id);

-- 3. List items
create table if not exists public.list_items (
  id uuid primary key,
  list_id uuid not null references public.lists(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null default '',
  missing boolean not null default false,
  image text,
  blur_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_list_items_list_id on public.list_items(list_id);
create index if not exists idx_list_items_user_id on public.list_items(user_id);
create index if not exists idx_list_items_updated_at on public.list_items(updated_at);

-- 4. Shared lists
create table if not exists public.shared_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  share_code text not null unique,
  default_permission text not null default 'edit' check (default_permission in ('view', 'edit')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_shared_lists_share_code on public.shared_lists(share_code);
create index if not exists idx_shared_lists_owner_id on public.shared_lists(owner_id);

-- 5. Shared list members
create table if not exists public.shared_list_members (
  id uuid primary key default gen_random_uuid(),
  shared_list_id uuid not null references public.shared_lists(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  permission text not null default 'edit' check (permission in ('view', 'edit')),
  joined_at timestamptz not null default now(),
  unique(shared_list_id, user_id)
);

create index if not exists idx_shared_list_members_user_id on public.shared_list_members(user_id);
create index if not exists idx_shared_list_members_shared_list_id on public.shared_list_members(shared_list_id);

-- 6. Shared list items (items within a shared list)
create table if not exists public.shared_list_items (
  id uuid primary key,
  shared_list_id uuid not null references public.shared_lists(id) on delete cascade,
  added_by uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null default '',
  missing boolean not null default false,
  image text,
  blur_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_shared_list_items_shared_list_id on public.shared_list_items(shared_list_id);
create index if not exists idx_shared_list_items_updated_at on public.shared_list_items(updated_at);

-- 7. Updated-at triggers (auto-update updated_at on row change)
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger trg_lists_updated_at before update on public.lists
  for each row execute function public.set_updated_at();

create trigger trg_list_items_updated_at before update on public.list_items
  for each row execute function public.set_updated_at();

create trigger trg_shared_lists_updated_at before update on public.shared_lists
  for each row execute function public.set_updated_at();

create trigger trg_shared_list_items_updated_at before update on public.shared_list_items
  for each row execute function public.set_updated_at();

-- 8. Enable realtime for sync tables
alter publication supabase_realtime add table public.list_items;
alter publication supabase_realtime add table public.shared_list_items;
alter publication supabase_realtime add table public.shared_list_members;
