-- Hisaab Kitaab: chhe tables. Har user sirf apna data dekh aur badal sakta hai.

create table if not exists public.months (
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id       text not null check (id ~ '^\d{4}-\d{2}$'),   -- jaise 2026-12
  salary   numeric(14,2) not null default 0 check (salary >= 0),
  currency text not null default 'Rs',
  saving_plan numeric(14,2) not null default 0 check (saving_plan >= 0),
  saved numeric(14,2) not null default 0 check (saved >= 0),
  weekend_days integer not null default 0 check (weekend_days between 0 and 10),
  bonus_received numeric(14,2) not null default 0 check (bonus_received >= 0),
  primary key (user_id, id)
);

create table if not exists public.boxes (
  id      uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month   text not null,
  name    text not null,
  amount  numeric(14,2) not null default 0 check (amount >= 0),
  sort    integer not null default 0,
  deleted boolean not null default false
);

create table if not exists public.expenses (
  id       uuid primary key,
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  box_id   uuid references public.boxes (id) on delete set null,
  amount   numeric(14,2) not null check (amount > 0),
  note     text not null default '',
  spent_on date not null,
  created  bigint not null default 0,
  deleted  boolean not null default false
);

-- Weekend ki shifts: din, start aur end time (24 ghante, jaise 09:30)
create table if not exists public.shifts (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  start_time text not null check (start_time ~ '^\d{2}:\d{2}$'),
  end_time   text check (end_time ~ '^\d{2}:\d{2}$'),
  deleted    boolean not null default false
);

create index if not exists shifts_user on public.shifts (user_id, day);
create index if not exists boxes_user on public.boxes (user_id);
create index if not exists expenses_user on public.expenses (user_id, spent_on);

alter table public.months   enable row level security;
alter table public.boxes    enable row level security;
alter table public.expenses enable row level security;
alter table public.shifts   enable row level security;

create policy "apna data" on public.months for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "apna data" on public.boxes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "apna data" on public.expenses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "apna data" on public.shifts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.months, public.boxes, public.expenses, public.shifts from anon;
grant select, insert, update, delete on public.months, public.boxes, public.expenses, public.shifts to authenticated;

-- Dues: logon ke khaate. gave = maine diya, got = mujhe mila.
create table if not exists public.people (
  id      uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name    text not null,
  due_on  date,
  deleted boolean not null default false
);

create table if not exists public.dues (
  id        uuid primary key,
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  kind      text not null check (kind in ('gave', 'got')),
  amount    numeric(14,2) not null check (amount > 0),
  note      text not null default '',
  day       date not null,
  created   bigint not null default 0,
  deleted   boolean not null default false
);

create index if not exists people_user on public.people (user_id);
create index if not exists dues_user on public.dues (user_id, person_id);

alter table public.people enable row level security;
alter table public.dues enable row level security;

create policy "apna data" on public.people for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "apna data" on public.dues for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.people, public.dues from anon;
grant select, insert, update, delete on public.people, public.dues to authenticated;
