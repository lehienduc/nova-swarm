-- NOVA SWARM — Supabase Global Leaderboard Schema
-- Run this SQL in your Supabase project's SQL Editor.

create table if not exists public.leaderboard_entries (
  id uuid primary key default gen_random_uuid(),
  player_id text not null,
  callsign text not null check (char_length(callsign) between 1 and 20),
  hero_id text not null check (hero_id in ('nova', 'valkyrie', 'titan')),
  stage_id int not null check (stage_id between 1 and 10),
  score int not null check (score >= 0),
  kills int not null default 0,
  survival_sec int not null default 0,
  power_score int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_leaderboard_score_desc
  on public.leaderboard_entries (score desc, created_at desc);

alter table public.leaderboard_entries enable row level security;

-- Public read access for leaderboard display
create policy "Public leaderboard read"
  on public.leaderboard_entries
  for select
  using (true);

-- Public insert access for anonymous web players
create policy "Public leaderboard insert"
  on public.leaderboard_entries
  for insert
  with check (score >= 0 and score <= 5000000);
