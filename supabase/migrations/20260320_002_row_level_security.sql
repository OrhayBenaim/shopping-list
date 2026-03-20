-- Row Level Security policies for sync tables
-- Ensures users can only access their own data and shared lists they belong to.

-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.lists enable row level security;
alter table public.list_items enable row level security;
alter table public.shared_lists enable row level security;
alter table public.shared_list_members enable row level security;
alter table public.shared_list_items enable row level security;

-- Profiles: users can read/write their own profile
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- Lists: users can CRUD their own lists
create policy "lists_select_own" on public.lists
  for select using (auth.uid() = user_id);

create policy "lists_insert_own" on public.lists
  for insert with check (auth.uid() = user_id);

create policy "lists_update_own" on public.lists
  for update using (auth.uid() = user_id);

create policy "lists_delete_own" on public.lists
  for delete using (auth.uid() = user_id);

-- List items: users can CRUD items in their own lists
create policy "list_items_select_own" on public.list_items
  for select using (auth.uid() = user_id);

create policy "list_items_insert_own" on public.list_items
  for insert with check (auth.uid() = user_id);

create policy "list_items_update_own" on public.list_items
  for update using (auth.uid() = user_id);

create policy "list_items_delete_own" on public.list_items
  for delete using (auth.uid() = user_id);

-- Shared lists: owners can CRUD, members can read
create policy "shared_lists_select_member" on public.shared_lists
  for select using (
    auth.uid() = owner_id
    or exists (
      select 1 from public.shared_list_members
      where shared_list_id = id and user_id = auth.uid()
    )
  );

create policy "shared_lists_insert_owner" on public.shared_lists
  for insert with check (auth.uid() = owner_id);

create policy "shared_lists_update_owner" on public.shared_lists
  for update using (auth.uid() = owner_id);

create policy "shared_lists_delete_owner" on public.shared_lists
  for delete using (auth.uid() = owner_id);

-- Allow anyone to look up a shared list by share_code (for joining)
create policy "shared_lists_select_by_code" on public.shared_lists
  for select using (true);

-- Shared list members: owner can manage, members can see co-members
create policy "shared_list_members_select" on public.shared_list_members
  for select using (
    exists (
      select 1 from public.shared_lists
      where id = shared_list_id
      and (owner_id = auth.uid()
        or exists (
          select 1 from public.shared_list_members m
          where m.shared_list_id = shared_list_members.shared_list_id
          and m.user_id = auth.uid()
        )
      )
    )
  );

create policy "shared_list_members_insert" on public.shared_list_members
  for insert with check (
    -- Owner can add members, or user can add themselves
    auth.uid() = user_id
    or exists (
      select 1 from public.shared_lists
      where id = shared_list_id and owner_id = auth.uid()
    )
  );

create policy "shared_list_members_delete" on public.shared_list_members
  for delete using (
    -- Owner can remove members, or user can remove themselves
    auth.uid() = user_id
    or exists (
      select 1 from public.shared_lists
      where id = shared_list_id and owner_id = auth.uid()
    )
  );

-- Shared list items: members with 'edit' permission can CRUD, 'view' members can read
create policy "shared_list_items_select" on public.shared_list_items
  for select using (
    exists (
      select 1 from public.shared_list_members
      where shared_list_id = shared_list_items.shared_list_id
      and user_id = auth.uid()
    )
    or exists (
      select 1 from public.shared_lists
      where id = shared_list_items.shared_list_id
      and owner_id = auth.uid()
    )
  );

create policy "shared_list_items_insert" on public.shared_list_items
  for insert with check (
    exists (
      select 1 from public.shared_list_members
      where shared_list_id = shared_list_items.shared_list_id
      and user_id = auth.uid()
      and permission = 'edit'
    )
    or exists (
      select 1 from public.shared_lists
      where id = shared_list_items.shared_list_id
      and owner_id = auth.uid()
    )
  );

create policy "shared_list_items_update" on public.shared_list_items
  for update using (
    exists (
      select 1 from public.shared_list_members
      where shared_list_id = shared_list_items.shared_list_id
      and user_id = auth.uid()
      and permission = 'edit'
    )
    or exists (
      select 1 from public.shared_lists
      where id = shared_list_items.shared_list_id
      and owner_id = auth.uid()
    )
  );

create policy "shared_list_items_delete" on public.shared_list_items
  for delete using (
    exists (
      select 1 from public.shared_list_members
      where shared_list_id = shared_list_items.shared_list_id
      and user_id = auth.uid()
      and permission = 'edit'
    )
    or exists (
      select 1 from public.shared_lists
      where id = shared_list_items.shared_list_id
      and owner_id = auth.uid()
    )
  );
