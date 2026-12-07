-- =====================================================================
-- إسعافك: مخطط قاعدة البيانات (Supabase / PostgreSQL + PostGIS)
-- يُشغَّل مرة واحدة: Supabase → SQL Editor → الصق الملف كاملاً → Run
-- أو عبر Supabase CLI: supabase db push
--
-- المبدأ: الجداول الحساسة (السيارات والطلبات) لا تُعدَّل مباشرة من المتصفح.
-- كل تغيير يمر عبر دوال (RPC) تقفل الصف (FOR UPDATE) وتتحقق من الحالة
-- والصلاحية داخل معاملة واحدة، فيستحيل الحجز المزدوج أو القبول المزدوج.
-- =====================================================================

create extension if not exists postgis with schema extensions;

-- ---------- الأنواع ----------
create type public.user_role as enum ('citizen', 'center_staff', 'crew', 'admin');

create type public.ambulance_status as enum (
  'AVAILABLE', 'RESERVED', 'ASSIGNED', 'BUSY', 'OUT_OF_SERVICE', 'MAINTENANCE'
);

create type public.request_status as enum (
  'PENDING', 'ACCEPTED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ARRIVED',
  'TRANSPORTING', 'AT_HOSPITAL', 'COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED'
);

-- ---------- الجداول ----------
create table public.centers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 120),
  phone text,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  location extensions.geography(Point, 4326)
    generated always as (extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography) stored,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.hospitals (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 120),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  location extensions.geography(Point, 4326)
    generated always as (extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography) stored,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.ambulances (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (length(code) between 1 and 20),
  plate text,
  kind text not null default 'إسعاف أساسي',
  center_id uuid not null references public.centers(id) on delete restrict,
  status public.ambulance_status not null default 'AVAILABLE',
  awaiting_ready boolean not null default false,
  medic_name text,
  driver_name text,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  location extensions.geography(Point, 4326)
    generated always as (extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography) stored,
  location_updated_at timestamptz,
  current_request_id uuid,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index ambulances_center_idx on public.ambulances(center_id);
create index ambulances_location_idx on public.ambulances using gist(location);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (full_name is null or length(full_name) <= 80),
  phone text check (phone is null or length(phone) <= 20),
  email text,
  role public.user_role not null default 'citizen',
  center_id uuid references public.centers(id) on delete set null,
  ambulance_id uuid references public.ambulances(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create sequence public.request_no_seq start 1001;

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  no text not null unique default ('ESF-' || lpad(nextval('public.request_no_seq')::text, 6, '0')),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  contact_name text not null check (length(contact_name) between 1 and 80),
  phone text not null check (length(phone) between 5 and 20),
  for_other boolean not null default false,
  patient_name text check (patient_name is null or length(patient_name) <= 80),
  note text check (note is null or length(note) <= 300),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  location extensions.geography(Point, 4326)
    generated always as (extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography) stored,
  address text check (address is null or length(address) <= 300),
  ambulance_id uuid not null references public.ambulances(id) on delete restrict,
  center_id uuid not null references public.centers(id) on delete restrict,
  choice text not null default 'center' check (choice in ('center', 'nearest')),
  status public.request_status not null default 'PENDING',
  status_times jsonb not null default '{}'::jsonb,
  accepted_by uuid references public.profiles(id) on delete set null,
  accepted_by_label text,
  reject_reason text check (reject_reason is null or length(reject_reason) <= 200),
  hospital_id uuid references public.hospitals(id) on delete set null,
  seen_center_at timestamptz,
  seen_crew_at timestamptz,
  feedback text check (feedback is null or length(feedback) <= 500),
  feedback_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index requests_center_idx on public.requests(center_id, created_at desc);
create index requests_ambulance_idx on public.requests(ambulance_id, created_at desc);
create index requests_requester_idx on public.requests(requester_id, created_at desc);
create index requests_pending_idx on public.requests(created_at) where status = 'PENDING';

-- حماية إضافية: طلب نشط واحد لكل مواطن، وطلب نشط واحد لكل سيارة
create unique index requests_one_active_per_requester on public.requests(requester_id)
  where status in ('PENDING','ACCEPTED','ACKNOWLEDGED','EN_ROUTE','ARRIVED','TRANSPORTING','AT_HOSPITAL');
create unique index requests_one_active_per_ambulance on public.requests(ambulance_id)
  where status in ('PENDING','ACCEPTED','ACKNOWLEDGED','EN_ROUTE','ARRIVED','TRANSPORTING','AT_HOSPITAL');

alter table public.ambulances
  add constraint ambulances_current_request_fk
  foreign key (current_request_id) references public.requests(id) on delete set null;

create table public.request_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.requests(id) on delete cascade,
  status public.request_status not null,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_label text,
  note text,
  created_at timestamptz not null default now()
);
create index request_events_request_idx on public.request_events(request_id, created_at);

create table public.settings (
  id smallint primary key default 1 check (id = 1),
  request_timeout_sec integer not null default 90 check (request_timeout_sec between 30 and 900),
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1);

-- ---------- دوال مساعدة للصلاحيات ----------
create or replace function public.my_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.my_center_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select center_id from public.profiles where id = auth.uid() and role = 'center_staff'
$$;

create or replace function public.my_ambulance_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select ambulance_id from public.profiles where id = auth.uid() and role = 'crew'
$$;

-- ---------- المحفزات ----------
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger ambulances_touch before update on public.ambulances for each row execute function public.touch_updated_at();
create trigger requests_touch before update on public.requests for each row execute function public.touch_updated_at();

-- إنشاء ملف المستخدم تلقائيًا عند التسجيل (الدور الافتراضي: مواطن)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, phone, full_name)
  values (new.id, new.email, new.phone, nullif(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- يمنع المستخدم العادي من ترقية دوره أو ربط نفسه بمركز أو سيارة.
-- (من SQL Editor تكون auth.uid() فارغة، فيُسمح بتعيين أول مدير من هناك.)
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role
       or new.center_id is distinct from old.center_id
       or new.ambulance_id is distinct from old.ambulance_id
       or new.email is distinct from old.email
       or new.id is distinct from old.id then
      raise exception 'FORBIDDEN';
    end if;
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ---------- أمان مستوى الصف (RLS) ----------
alter table public.centers enable row level security;
alter table public.hospitals enable row level security;
alter table public.ambulances enable row level security;
alter table public.profiles enable row level security;
alter table public.requests enable row level security;
alter table public.request_events enable row level security;
alter table public.settings enable row level security;

-- المراكز والمستشفيات والسيارات: قراءة لكل مستخدم مسجّل، والكتابة للإدارة فقط
create policy centers_read on public.centers for select to authenticated using (true);
create policy centers_admin on public.centers for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy hospitals_read on public.hospitals for select to authenticated using (true);
create policy hospitals_admin on public.hospitals for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy ambulances_read on public.ambulances for select to authenticated using (true);
create policy ambulances_admin on public.ambulances for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- الملف الشخصي: يرى المستخدم ملفه ويعدّل اسمه وهاتفه، والمدير يرى ويعدّل الجميع
create policy profiles_self_read on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- الطلبات: صاحب الطلب، موظفو المركز المعني، طاقم السيارة المعنية، والإدارة. لا إدخال ولا تعديل مباشر.
create policy requests_read on public.requests for select to authenticated using (
  requester_id = auth.uid()
  or public.is_admin()
  or center_id = public.my_center_id()
  or ambulance_id = public.my_ambulance_id()
);

create policy request_events_read on public.request_events for select to authenticated using (
  exists (select 1 from public.requests r where r.id = request_id and (
    r.requester_id = auth.uid() or public.is_admin()
    or r.center_id = public.my_center_id() or r.ambulance_id = public.my_ambulance_id()))
);

create policy settings_read on public.settings for select to authenticated using (true);
create policy settings_admin on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- منطق العمل (RPC) ----------

-- تسمية الجهة المنفّذة لتظهر للمواطن والمركز ("أول قبول من ...")
create or replace function public._actor_label() returns text
language sql stable security definer set search_path = '' as $$
  select case p.role
    when 'admin' then 'الإدارة المركزية'
    when 'center_staff' then 'المركز: ' || coalesce(c.name, '')
    when 'crew' then 'طاقم السيارة ' || coalesce(a.code, '')
    else 'المواطن' end
  from public.profiles p
  left join public.centers c on c.id = p.center_id
  left join public.ambulances a on a.id = p.ambulance_id
  where p.id = auth.uid()
$$;

-- 1) حجز سيارة: يقفل صف السيارة ويتحقق أنها متاحة ثم ينشئ الطلب ويحجزها، كله في معاملة واحدة.
create or replace function public.book_ambulance(
  p_ambulance_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_phone text,
  p_contact_name text default null,
  p_address text default null,
  p_for_other boolean default false,
  p_patient_name text default null,
  p_note text default null,
  p_choice text default 'center'
) returns public.requests
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_amb public.ambulances;
  v_req public.requests;
  v_name text;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if coalesce(length(trim(p_phone)), 0) < 5 then raise exception 'PHONE_REQUIRED'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'INVALID_LOCATION';
  end if;

  if exists (select 1 from public.requests where requester_id = v_uid
             and status in ('PENDING','ACCEPTED','ACKNOWLEDGED','EN_ROUTE','ARRIVED','TRANSPORTING','AT_HOSPITAL')) then
    raise exception 'ACTIVE_REQUEST_EXISTS';
  end if;

  -- حد لمنع الإساءة: 6 طلبات كحد أقصى خلال ساعة لنفس الحساب
  if (select count(*) from public.requests where requester_id = v_uid and created_at > now() - interval '1 hour') >= 6 then
    raise exception 'RATE_LIMITED';
  end if;

  select * into v_amb from public.ambulances where id = p_ambulance_id for update;
  if not found then raise exception 'AMBULANCE_NOT_FOUND'; end if;
  if v_amb.status <> 'AVAILABLE' or v_amb.awaiting_ready then raise exception 'AMBULANCE_NOT_AVAILABLE'; end if;

  select coalesce(nullif(trim(p_contact_name), ''), full_name, 'مواطن') into v_name from public.profiles where id = v_uid;

  insert into public.requests (requester_id, contact_name, phone, for_other, patient_name, note,
    lat, lng, address, ambulance_id, center_id, choice, status, status_times)
  values (v_uid, left(v_name, 80), left(trim(p_phone), 20), coalesce(p_for_other, false),
    nullif(left(trim(coalesce(p_patient_name, '')), 80), ''), nullif(left(trim(coalesce(p_note, '')), 300), ''),
    p_lat, p_lng, left(p_address, 300), v_amb.id, v_amb.center_id,
    case when p_choice = 'nearest' then 'nearest' else 'center' end,
    'PENDING', jsonb_build_object('PENDING', now()))
  returning * into v_req;

  update public.ambulances set status = 'RESERVED', current_request_id = v_req.id where id = v_amb.id;

  insert into public.request_events (request_id, status, actor_id, actor_label)
  values (v_req.id, 'PENDING', v_uid, 'المواطن');

  return v_req;
end $$;

-- هل يحق للمستخدم الحالي التعامل مع هذا الطلب كجهة إسعاف؟
create or replace function public._can_handle(p_req public.requests) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_admin()
      or p_req.center_id = public.my_center_id()
      or p_req.ambulance_id = public.my_ambulance_id(), false)
$$;

-- 2) تغيير حالة الطلب (قبول، رفض، إلغاء، مراحل المهمة).
-- القبول ذري: الصف مقفول، وأول قبول فقط ينجح. القبول الثاني يرجع ALREADY_HANDLED مع اسم من سبقه.
create or replace function public.advance_request(
  p_request_id uuid,
  p_to public.request_status,
  p_reason text default null,
  p_hospital_id uuid default null
) returns public.requests
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_req public.requests;
  v_allowed public.request_status[];
  v_label text;
  v_hospital uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_to in ('PENDING', 'EXPIRED') then raise exception 'INVALID_TRANSITION'; end if;

  select * into v_req from public.requests where id = p_request_id for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;

  -- الصلاحية
  if p_to = 'CANCELLED' then
    if not (v_req.requester_id = v_uid or public._can_handle(v_req)) then raise exception 'FORBIDDEN'; end if;
    if v_req.requester_id = v_uid and not public._can_handle(v_req) and v_req.status not in ('PENDING','ACCEPTED','ACKNOWLEDGED') then
      raise exception 'INVALID_TRANSITION';
    end if;
  elsif not public._can_handle(v_req) then
    raise exception 'FORBIDDEN';
  end if;

  v_allowed := case v_req.status
    when 'PENDING' then array['ACCEPTED','REJECTED','CANCELLED']::public.request_status[]
    when 'ACCEPTED' then array['ACKNOWLEDGED','CANCELLED']::public.request_status[]
    when 'ACKNOWLEDGED' then array['EN_ROUTE','CANCELLED']::public.request_status[]
    when 'EN_ROUTE' then array['ARRIVED']::public.request_status[]
    when 'ARRIVED' then array['TRANSPORTING','COMPLETED']::public.request_status[]
    when 'TRANSPORTING' then array['AT_HOSPITAL']::public.request_status[]
    when 'AT_HOSPITAL' then array['COMPLETED']::public.request_status[]
    else array[]::public.request_status[] end;

  if not (p_to = any(v_allowed)) then
    if p_to = 'ACCEPTED' then
      raise exception 'ALREADY_HANDLED' using detail = v_req.status::text || '|' || coalesce(v_req.accepted_by_label, '');
    end if;
    raise exception 'INVALID_TRANSITION' using detail = v_req.status::text;
  end if;

  -- المواطن لا يلغي بعد انطلاق السيارة (مضمون أعلاه)، والرفض يتطلب سببًا
  if p_to = 'REJECTED' and coalesce(length(trim(p_reason)), 0) = 0 then raise exception 'REASON_REQUIRED'; end if;

  v_label := case when v_req.requester_id = v_uid and p_to = 'CANCELLED' then 'المواطن' else public._actor_label() end;

  if p_to = 'TRANSPORTING' then
    v_hospital := p_hospital_id;
    if v_hospital is null then
      select h.id into v_hospital from public.hospitals h where h.active
      order by h.location operator(extensions.<->) v_req.location limit 1;
    end if;
  end if;

  update public.requests set
    status = p_to,
    status_times = status_times || jsonb_build_object(p_to::text, now()),
    accepted_by = case when p_to = 'ACCEPTED' then v_uid else accepted_by end,
    accepted_by_label = case when p_to = 'ACCEPTED' then v_label else accepted_by_label end,
    reject_reason = case when p_to in ('REJECTED','CANCELLED') then nullif(left(trim(coalesce(p_reason, '')), 200), '') else reject_reason end,
    hospital_id = coalesce(v_hospital, hospital_id)
  where id = v_req.id
  returning * into v_req;

  -- أثر التغيير على السيارة
  if p_to = 'ACCEPTED' then
    update public.ambulances set status = 'ASSIGNED' where id = v_req.ambulance_id and current_request_id = v_req.id;
  elsif p_to in ('REJECTED', 'CANCELLED') then
    update public.ambulances set status = 'AVAILABLE', current_request_id = null
      where id = v_req.ambulance_id and current_request_id = v_req.id;
  elsif p_to = 'EN_ROUTE' then
    update public.ambulances set status = 'BUSY' where id = v_req.ambulance_id and current_request_id = v_req.id;
  elsif p_to = 'COMPLETED' then
    -- بعد انتهاء المهمة تبقى السيارة مشغولة حتى يؤكد الطاقم جاهزيتها (تعقيم/تزود)
    update public.ambulances set status = 'BUSY', current_request_id = null, awaiting_ready = true
      where id = v_req.ambulance_id and current_request_id = v_req.id;
  end if;

  insert into public.request_events (request_id, status, actor_id, actor_label, note)
  values (v_req.id, p_to, v_uid, v_label, case when p_to in ('REJECTED','CANCELLED') then v_req.reject_reason end);

  return v_req;
end $$;

-- 3) انتهاء مهلة الطلبات المعلقة وتحرير السيارات. تستدعيها لوحات المركز والإدارة دوريًا،
-- ويمكن جدولتها على الخادم بـ pg_cron (انظر supabase/optional/cron.sql).
create or replace function public.expire_stale_requests() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_timeout integer;
  v_count integer := 0;
  r record;
begin
  select request_timeout_sec into v_timeout from public.settings where id = 1;
  for r in
    select id, ambulance_id from public.requests
    where status = 'PENDING' and created_at < now() - make_interval(secs => coalesce(v_timeout, 90))
    for update skip locked
  loop
    update public.requests set status = 'EXPIRED',
      status_times = status_times || jsonb_build_object('EXPIRED', now())
    where id = r.id;
    update public.ambulances set status = 'AVAILABLE', current_request_id = null
      where id = r.ambulance_id and current_request_id = r.id;
    insert into public.request_events (request_id, status, actor_label) values (r.id, 'EXPIRED', 'النظام (انتهاء المهلة)');
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- 4) تسجيل استلام الإنذار في المركز أو في السيارة
create or replace function public.mark_request_seen(p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_req public.requests; v_role public.user_role := public.my_role();
begin
  select * into v_req from public.requests where id = p_request_id;
  if not found or not public._can_handle(v_req) then raise exception 'FORBIDDEN'; end if;
  if v_role = 'crew' then
    update public.requests set seen_crew_at = coalesce(seen_crew_at, now()) where id = p_request_id;
  elsif v_role = 'center_staff' then
    update public.requests set seen_center_at = coalesce(seen_center_at, now()) where id = p_request_id;
  end if;
end $$;

-- 5) تأكيد جاهزية السيارة بعد المهمة
create or replace function public.mark_ambulance_ready(p_ambulance_id uuid) returns public.ambulances
language plpgsql security definer set search_path = '' as $$
declare v_amb public.ambulances;
begin
  select * into v_amb from public.ambulances where id = p_ambulance_id for update;
  if not found then raise exception 'AMBULANCE_NOT_FOUND'; end if;
  if not coalesce(public.is_admin() or v_amb.id = public.my_ambulance_id() or v_amb.center_id = public.my_center_id(), false) then
    raise exception 'FORBIDDEN';
  end if;
  if v_amb.current_request_id is not null then raise exception 'AMBULANCE_ON_MISSION'; end if;
  update public.ambulances set status = 'AVAILABLE', awaiting_ready = false where id = v_amb.id returning * into v_amb;
  return v_amb;
end $$;

-- 6) تغيير حالة السيارة يدويًا (متاحة / خارج الخدمة / صيانة) من المركز أو الإدارة
create or replace function public.set_ambulance_status(p_ambulance_id uuid, p_status public.ambulance_status)
returns public.ambulances
language plpgsql security definer set search_path = '' as $$
declare v_amb public.ambulances;
begin
  if p_status not in ('AVAILABLE', 'OUT_OF_SERVICE', 'MAINTENANCE') then raise exception 'INVALID_STATUS'; end if;
  select * into v_amb from public.ambulances where id = p_ambulance_id for update;
  if not found then raise exception 'AMBULANCE_NOT_FOUND'; end if;
  if not coalesce(public.is_admin() or v_amb.center_id = public.my_center_id(), false) then raise exception 'FORBIDDEN'; end if;
  if v_amb.current_request_id is not null then raise exception 'AMBULANCE_ON_MISSION'; end if;
  update public.ambulances set status = p_status, awaiting_ready = false where id = v_amb.id returning * into v_amb;
  return v_amb;
end $$;

-- 7) تحديث موقع السيارة من GPS هاتف الطاقم
create or replace function public.update_ambulance_location(p_lat double precision, p_lng double precision)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_amb uuid := public.my_ambulance_id();
begin
  if v_amb is null then raise exception 'FORBIDDEN'; end if;
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'INVALID_LOCATION'; end if;
  update public.ambulances set lat = p_lat, lng = p_lng, location_updated_at = now() where id = v_amb;
end $$;

-- 8) ملاحظة المواطن بعد انتهاء المهمة
create or replace function public.submit_feedback(p_request_id uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(length(trim(p_text)), 0) = 0 then raise exception 'EMPTY'; end if;
  update public.requests set feedback = left(trim(p_text), 500), feedback_at = now()
  where id = p_request_id and requester_id = auth.uid() and status = 'COMPLETED' and feedback is null;
  if not found then raise exception 'FORBIDDEN'; end if;
end $$;

-- 9) المركز المختص بموقع معيّن (الأقرب جغرافيًا) باستخدام PostGIS
create or replace function public.nearest_center(p_lat double precision, p_lng double precision)
returns public.centers
language sql stable security definer set search_path = '' as $$
  select c.* from public.centers c where c.active
  order by c.location operator(extensions.<->)
    extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
  limit 1
$$;

-- ---------- صلاحيات تنفيذ الدوال ----------
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.my_role(), public.is_admin(), public.my_center_id(), public.my_ambulance_id(),
  public.book_ambulance(uuid, double precision, double precision, text, text, text, boolean, text, text, text),
  public.advance_request(uuid, public.request_status, text, uuid),
  public.expire_stale_requests(),
  public.mark_request_seen(uuid),
  public.mark_ambulance_ready(uuid),
  public.set_ambulance_status(uuid, public.ambulance_status),
  public.update_ambulance_location(double precision, double precision),
  public.submit_feedback(uuid, text),
  public.nearest_center(double precision, double precision)
to authenticated;

-- ---------- التحديث اللحظي ----------
alter publication supabase_realtime add table public.ambulances, public.requests, public.settings;
