-- Habits-vaate päevamärkmed: üks vaba tekst päeva kohta. Tühi märkus kustutab rea.
-- Jooksuta TaskManager/FocusLoop Supabase projekti SQL editoris.

create table public.habit_day_notes (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  note text not null check (char_length(trim(note)) between 1 and 500),
  updated_at timestamptz not null default now(),
  -- Upsert onConflict "user_id,date" toetub sellele võtmele.
  primary key (user_id, date)
);

alter table public.habit_day_notes enable row level security;

create policy "Users manage own habit_day_notes"
  on public.habit_day_notes
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
