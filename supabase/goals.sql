-- Goals-vaade: eesmärgid tähtaja ja edenemisega.
-- Jooksuta TaskManager/FocusLoop Supabase projekti SQL editoris.

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  area text not null default 'personal' check (area in ('health', 'money', 'work', 'personal')),
  -- manual: edenemine on veerus progress. Teised loevad selle allikast:
  -- habit = habit_logs ridu alates start_date, savings = pangasaldo (FinanceTracker),
  -- project = projekti tehtud ülesannete %, wish = kas soov on ostetud (FinanceTracker).
  kind text not null default 'manual' check (kind in ('manual', 'habit', 'savings', 'project', 'wish')),
  -- habits.id või projects.id siit projektist, wishlist_items.id FinanceTrackerist (seega ilma võõrvõtmeta).
  source_id uuid,
  target double precision not null check (target > 0),
  progress double precision not null default 0 check (progress >= 0),
  -- Seis loomise hetkel: graafik arvutatakse sellest sihini, mitte nullist.
  start_value double precision not null default 0,
  start_date date not null default current_date,
  deadline date check (deadline is null or deadline >= start_date),
  created_at timestamptz not null default now(),
  check ((kind in ('manual', 'savings')) = (source_id is null))
);

create index goals_user_id_idx on public.goals (user_id);

alter table public.goals enable row level security;

create policy "Users manage own goals"
  on public.goals
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
