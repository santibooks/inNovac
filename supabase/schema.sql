-- ==========================================================
-- Quickster · esquema de asistencia laboral
-- Pega este archivo completo en Supabase → SQL Editor → Run
-- Si ya tenías el esquema escolar anterior, corre primero:
--   drop table if exists public.attendance cascade;
--   drop table if exists public.group_students cascade;
--   drop table if exists public.sessions cascade;
--   drop table if exists public.groups cascade;
--   drop table if exists public.profiles cascade;
--   drop function if exists public.handle_new_user() cascade;
-- ==========================================================

create extension if not exists pgcrypto;

-- Roles posibles: 'administrador' o 'empleado'
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('administrador', 'empleado')),
  employee_code text unique,
  created_at timestamptz not null default now()
);

-- Un área = una sucursal, departamento o turno, con su propio supervisor
create table if not exists public.areas (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  join_code text not null unique,
  created_at timestamptz not null default now()
);

-- Inscripción del empleado a un área
create table if not exists public.area_employees (
  area_id uuid not null references public.areas(id) on delete cascade,
  employee_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (area_id, employee_id)
);

-- Un registro = un empleado que pasó su QR (entrada del día)
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  area_id uuid not null references public.areas(id) on delete cascade,
  employee_id uuid not null references public.profiles(id) on delete cascade,
  scanned_by uuid not null references public.profiles(id) on delete cascade,
  scanned_at timestamptz not null default now(),
  scanned_date date not null default (current_date)
);

-- Un empleado no puede tener dos entradas el mismo día en la misma área
create unique index if not exists attendance_unique_per_day
  on public.attendance (area_id, employee_id, scanned_date);

-- ---------- Seguridad a nivel de fila (RLS) ----------
alter table public.profiles enable row level security;
alter table public.areas enable row level security;
alter table public.area_employees enable row level security;
alter table public.attendance enable row level security;

create policy "Perfiles visibles para autenticados"
  on public.profiles for select to authenticated using (true);

create policy "Usuarios crean su propio perfil"
  on public.profiles for insert to authenticated with check (auth.uid() = id);

create policy "Usuarios editan su propio perfil"
  on public.profiles for update to authenticated using (auth.uid() = id);

-- Áreas: el administrador dueño ve/crea las suyas; empleados ven las suyas inscritas
create policy "Administrador ve sus áreas"
  on public.areas for select to authenticated
  using (
    admin_id = auth.uid()
    or exists (select 1 from public.area_employees ae where ae.area_id = id and ae.employee_id = auth.uid())
  );

create policy "Administrador crea áreas"
  on public.areas for insert to authenticated
  with check (
    admin_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'administrador')
  );

-- Inscripciones
create policy "Ver inscripciones propias o de mis áreas"
  on public.area_employees for select to authenticated
  using (
    employee_id = auth.uid()
    or exists (select 1 from public.areas a where a.id = area_id and a.admin_id = auth.uid())
  );

create policy "Empleado se inscribe a un área"
  on public.area_employees for insert to authenticated
  with check (employee_id = auth.uid());

-- Asistencia: empleado ve la suya, administrador ve la de sus áreas
create policy "Ver asistencia propia o de mis áreas"
  on public.attendance for select to authenticated
  using (
    employee_id = auth.uid()
    or exists (select 1 from public.areas a where a.id = area_id and a.admin_id = auth.uid())
  );

-- Nota: los inserts de asistencia los hace el servidor con la service_role key
-- (endpoint /api/attendance/scan) — el QR firmado es la única puerta de entrada.

-- Función que crea automáticamente el perfil cuando alguien se registra
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, role, employee_code)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', 'Sin nombre'),
    coalesce(new.raw_user_meta_data->>'role', 'empleado'),
    new.raw_user_meta_data->>'employee_code'
  );
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
