-- Pranešimų (Web Push) prenumeratos
create table if not exists pranesimu_prenumeratos (
  id          bigserial primary key,
  darbuotojas text references darbuotojai(id),
  naudotojas  uuid references auth.users(id) on delete cascade,
  endpoint    text unique not null,
  p256dh      text not null,
  auth        text not null,
  sukurta     timestamptz default now()
);

alter table pranesimu_prenumeratos enable row level security;

drop policy if exists "savo prenumeratos" on pranesimu_prenumeratos;
create policy "savo prenumeratos" on pranesimu_prenumeratos
  for all using (naudotojas = auth.uid() or mano_role() = 'administratorius')
  with check (naudotojas = auth.uid());
