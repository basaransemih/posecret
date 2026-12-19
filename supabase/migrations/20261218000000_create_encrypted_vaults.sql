create table if not exists public.vaults (
	user_id uuid primary key references auth.users (id) on delete cascade,
	encrypted_vault jsonb not null,
	updated_at timestamptz not null default now()
);

alter table public.vaults enable row level security;

create policy "Users can read their own encrypted vault"
	on public.vaults for select
	to authenticated
	using ((select auth.uid()) = user_id);

create policy "Users can create their own encrypted vault"
	on public.vaults for insert
	to authenticated
	with check ((select auth.uid()) = user_id);

create policy "Users can update their own encrypted vault"
	on public.vaults for update
	to authenticated
	using ((select auth.uid()) = user_id)
	with check ((select auth.uid()) = user_id);

grant select, insert, update on public.vaults to authenticated;
