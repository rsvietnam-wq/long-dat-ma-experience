-- Initial Long Dat Ma schema. Safe to apply once via Supabase SQL Editor.
-- No DROP/TRUNCATE statements; existing rows are never overwritten by seeds.

create table if not exists public.admin_users (
  email text primary key check (email = lower(email)),
  role text not null default 'owner' check (role = 'owner'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.admin_users (email, role, is_active)
values ('rsvietnam@gmail.com', 'owner', true)
on conflict (email) do nothing;

create table if not exists public.categories (
  id text primary key,
  name text not null,
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id text primary key,
  category_id text references public.categories(id) on update cascade on delete restrict,
  name text not null,
  name_confirmed boolean not null default false,
  description text,
  ingredients text,
  preparation text,
  image_path text,
  price_vnd bigint check (price_vnd is null or price_vnd > 0),
  unit text,
  price_confirmed boolean not null default false,
  availability text not null default 'pending'
    check (availability in ('pending', 'available', 'sold_out', 'paused')),
  is_published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (price_confirmed = false or (price_vnd is not null and unit is not null and length(trim(unit)) > 0))
);

create table if not exists public.service_categories (
  id text primary key,
  name text not null,
  tag text not null,
  icon text not null default '✦',
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.services (
  id text primary key,
  category_id text references public.service_categories(id) on update cascade on delete restrict,
  name text not null,
  description text,
  icon text not null default '✦',
  image_path text,
  price_vnd bigint check (price_vnd is null or price_vnd > 0),
  unit text,
  price_confirmed boolean not null default false,
  status text not null default 'pending'
    check (status in ('pending', 'available', 'paused')),
  is_published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (price_confirmed = false or (price_vnd is not null and unit is not null and length(trim(unit)) > 0))
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_type text not null default 'food' check (order_type in ('food', 'service')),
  customer_name text not null,
  guest_stay text not null,
  requested_for timestamptz not null,
  note text,
  service_id text,
  service_name_snapshot text,
  party_size integer check (party_size is null or party_size between 1 and 50),
  service_price_snapshot_vnd bigint check (service_price_snapshot_vnd is null or service_price_snapshot_vnd > 0),
  service_unit_snapshot text,
  status text not null default 'new'
    check (status in ('new', 'contacted', 'confirmed', 'completed', 'cancelled')),
  total_vnd bigint check (total_vnd is null or total_vnd >= 0),
  price_pending boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete restrict,
  menu_item_id text not null references public.menu_items(id) on update cascade on delete restrict,
  item_name_snapshot text,
  unit_snapshot text,
  quantity integer not null check (quantity between 1 and 99),
  unit_price_vnd bigint check (unit_price_vnd is null or unit_price_vnd > 0),
  line_total_vnd bigint check (line_total_vnd is null or line_total_vnd >= 0),
  availability_snapshot text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  entity_type text not null,
  entity_id text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  actor_id uuid,
  changes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists menu_items_public_order_idx
  on public.menu_items (is_published, category_id, sort_order);
create index if not exists services_public_order_idx
  on public.services (is_published, category_id, sort_order);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status, created_at desc);
create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists audit_log_created_at_idx on public.audit_log (created_at desc);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users as u
    join public.admin_users as a on lower(a.email) = lower(u.email)
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
      and a.is_active = true
      and a.role = 'owner'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := '{}'::jsonb;
  v_new jsonb := '{}'::jsonb;
  v_id text;
begin
  if tg_op <> 'INSERT' then
    v_old := to_jsonb(old);
    v_id := coalesce(v_old ->> 'id', v_old ->> 'email');
  end if;
  if tg_op <> 'DELETE' then
    v_new := to_jsonb(new);
    v_id := coalesce(v_new ->> 'id', v_new ->> 'email');
  end if;

  -- Order audit entries contain status only, never customer details.
  if tg_table_name = 'orders' then
    v_old := case when tg_op = 'INSERT' then '{}'::jsonb else jsonb_build_object('status', v_old -> 'status') end;
    v_new := case when tg_op = 'DELETE' then '{}'::jsonb else jsonb_build_object('status', v_new -> 'status') end;
  end if;

  insert into public.audit_log (entity_type, entity_id, action, actor_id, changes)
  values (
    tg_table_name,
    coalesce(v_id, 'unknown'),
    lower(tg_op),
    auth.uid(),
    jsonb_build_object('old', v_old, 'new', v_new)
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- Keep trigger creation repeatable without removing any existing trigger or data.
do $$
declare
  t text;
  v_table text;
begin
  foreach v_table in array array['categories', 'menu_items', 'service_categories', 'services', 'orders'] loop
    t := v_table || '_touch_updated_at';
    if not exists (select 1 from pg_trigger where tgname = t and not tgisinternal) then
      execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t, v_table);
    end if;
    t := v_table || '_audit';
    if not exists (select 1 from pg_trigger where tgname = t and not tgisinternal) then
      execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()', t, v_table);
    end if;
  end loop;
end;
$$;

alter table public.admin_users enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.service_categories enable row level security;
alter table public.services enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.audit_log enable row level security;

-- Public can read only published catalog data. All writes require the owner.
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='admin_users' and policyname='admin_users_owner_read') then
    create policy admin_users_owner_read on public.admin_users for select to authenticated using (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='categories' and policyname='categories_public_read') then
    create policy categories_public_read on public.categories for select to anon, authenticated using (is_published or public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='categories' and policyname='categories_owner_write') then
    create policy categories_owner_write on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='menu_items' and policyname='menu_items_public_read') then
    create policy menu_items_public_read on public.menu_items for select to anon, authenticated using (
      (is_published and exists (
        select 1 from public.categories c where c.id = menu_items.category_id and c.is_published
      )) or public.is_admin()
    );
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='menu_items' and policyname='menu_items_owner_write') then
    create policy menu_items_owner_write on public.menu_items for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='service_categories' and policyname='service_categories_public_read') then
    create policy service_categories_public_read on public.service_categories for select to anon, authenticated using (is_published or public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='service_categories' and policyname='service_categories_owner_write') then
    create policy service_categories_owner_write on public.service_categories for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='services' and policyname='services_public_read') then
    create policy services_public_read on public.services for select to anon, authenticated using (
      (is_published and exists (
        select 1 from public.service_categories c where c.id = services.category_id and c.is_published
      )) or public.is_admin()
    );
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='services' and policyname='services_owner_write') then
    create policy services_owner_write on public.services for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='orders' and policyname='orders_owner_read') then
    create policy orders_owner_read on public.orders for select to authenticated using (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='orders' and policyname='orders_owner_update') then
    create policy orders_owner_update on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='order_items' and policyname='order_items_owner_read') then
    create policy order_items_owner_read on public.order_items for select to authenticated using (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='audit_log' and policyname='audit_log_owner_read') then
    create policy audit_log_owner_read on public.audit_log for select to authenticated using (public.is_admin());
  end if;
end $$;

grant select on public.categories, public.menu_items, public.service_categories, public.services to anon, authenticated;
grant insert, update, delete on public.categories, public.menu_items, public.service_categories, public.services to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items, public.audit_log, public.admin_users to authenticated;
revoke all on public.orders, public.order_items, public.audit_log, public.admin_users from anon;

-- Guest order creation is limited to this function; clients cannot submit prices.
create or replace function public.submit_food_order(
  p_customer_name text,
  p_guest_stay text,
  p_requested_for timestamptz,
  p_note text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_line jsonb;
  v_item_id text;
  v_quantity integer;
  v_name text;
  v_name_confirmed boolean;
  v_price bigint;
  v_price_confirmed boolean;
  v_unit text;
  v_availability text;
  v_snapshot_price bigint;
  v_total bigint := 0;
  v_all_prices_confirmed boolean := true;
begin
  if p_customer_name is null or length(trim(p_customer_name)) not between 1 and 120 then
    raise exception 'Tên khách không hợp lệ' using errcode = '22023';
  end if;
  if p_guest_stay is null or length(trim(p_guest_stay)) not between 1 and 180 then
    raise exception 'Thông tin nơi lưu trú không hợp lệ' using errcode = '22023';
  end if;
  if p_requested_for is null then
    raise exception 'Thiếu thời gian phục vụ' using errcode = '22023';
  end if;
  if p_note is not null and length(p_note) > 2000 then
    raise exception 'Ghi chú quá dài' using errcode = '22023';
  end if;
  if p_items is null or coalesce(jsonb_typeof(p_items), 'null') <> 'array' then
    raise exception 'Danh sách món không hợp lệ' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Danh sách món không hợp lệ' using errcode = '22023';
  end if;

  insert into public.orders (customer_name, guest_stay, requested_for, note, status, total_vnd, price_pending)
  values (trim(p_customer_name), trim(p_guest_stay), p_requested_for, nullif(trim(coalesce(p_note, '')), ''), 'new', null, true)
  returning id into v_order_id;

  for v_line in select value from jsonb_array_elements(p_items) as lines(value) loop
    if coalesce(v_line ->> 'id', '') = '' or coalesce(v_line ->> 'quantity', '') !~ '^[1-9][0-9]{0,1}$' then
      raise exception 'Dòng món không hợp lệ' using errcode = '22023';
    end if;
    v_item_id := v_line ->> 'id';
    v_quantity := (v_line ->> 'quantity')::integer;
    if v_quantity > 99 then
      raise exception 'Số lượng vượt giới hạn' using errcode = '22023';
    end if;

    select m.name, m.name_confirmed, m.price_vnd, m.price_confirmed, m.unit, m.availability
      into v_name, v_name_confirmed, v_price, v_price_confirmed, v_unit, v_availability
      from public.menu_items as m
      where m.id = v_item_id
        and m.is_published = true
        and m.availability not in ('sold_out', 'paused')
      for share;
    if not found then
      raise exception 'Món không tồn tại hoặc không nhận yêu cầu' using errcode = '22023';
    end if;

    v_snapshot_price := case when v_price_confirmed and v_price is not null and v_unit is not null then v_price else null end;
    if v_snapshot_price is null then v_all_prices_confirmed := false;
    else v_total := v_total + (v_snapshot_price * v_quantity);
    end if;

    insert into public.order_items (
      order_id, menu_item_id, item_name_snapshot, unit_snapshot, quantity,
      unit_price_vnd, line_total_vnd, availability_snapshot
    ) values (
      v_order_id,
      v_item_id,
      case when v_name_confirmed then v_name else null end,
      case when v_snapshot_price is not null then v_unit else null end,
      v_quantity,
      v_snapshot_price,
      case when v_snapshot_price is not null then v_snapshot_price * v_quantity else null end,
      v_availability
    );
  end loop;

  update public.orders
    set total_vnd = case when v_all_prices_confirmed then v_total else null end,
        price_pending = not v_all_prices_confirmed
    where id = v_order_id;

  return v_order_id;
end;
$$;

revoke all on function public.submit_food_order(text, text, timestamptz, text, jsonb) from public;
grant execute on function public.submit_food_order(text, text, timestamptz, text, jsonb) to anon, authenticated;

-- Service requests share the private order history and snapshot current service details.
create or replace function public.submit_service_request(
  p_customer_name text,
  p_guest_stay text,
  p_requested_for timestamptz,
  p_note text,
  p_service_id text,
  p_party_size integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_service_name text;
  v_price bigint;
  v_price_confirmed boolean;
  v_unit text;
  v_status text;
begin
  if p_customer_name is null or length(trim(p_customer_name)) not between 1 and 120 then
    raise exception 'Tên khách không hợp lệ' using errcode = '22023';
  end if;
  if p_guest_stay is null or length(trim(p_guest_stay)) not between 1 and 180 then
    raise exception 'Thông tin nơi lưu trú không hợp lệ' using errcode = '22023';
  end if;
  if p_requested_for is null or p_party_size is null or p_party_size not between 1 and 50 then
    raise exception 'Thông tin yêu cầu không hợp lệ' using errcode = '22023';
  end if;
  if p_note is not null and length(p_note) > 2000 then
    raise exception 'Ghi chú quá dài' using errcode = '22023';
  end if;

  select s.name, s.price_vnd, s.price_confirmed, s.unit, s.status
    into v_service_name, v_price, v_price_confirmed, v_unit, v_status
    from public.services as s
    where s.id = p_service_id and s.is_published = true and s.status <> 'paused'
    for share;
  if not found then
    raise exception 'Dịch vụ không nhận yêu cầu' using errcode = '22023';
  end if;

  insert into public.orders (
    order_type, customer_name, guest_stay, requested_for, note, service_id,
    service_name_snapshot, party_size, service_price_snapshot_vnd,
    service_unit_snapshot, status, total_vnd, price_pending
  ) values (
    'service', trim(p_customer_name), trim(p_guest_stay), p_requested_for,
    nullif(trim(coalesce(p_note, '')), ''), p_service_id, v_service_name,
    p_party_size,
    case when v_price_confirmed and v_price is not null and v_unit is not null then v_price else null end,
    case when v_price_confirmed and v_price is not null and v_unit is not null then v_unit else null end,
    'new', null, not (v_price_confirmed and v_price is not null and v_unit is not null)
  ) returning id into v_order_id;

  return v_order_id;
end;
$$;

revoke all on function public.submit_service_request(text, text, timestamptz, text, text, integer) from public;
grant execute on function public.submit_service_request(text, text, timestamptz, text, text, integer) to anon, authenticated;

-- Publicly readable images; uploads and deletion are owner-only. Existing bucket settings are not overwritten.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ldm-public-media', 'ldm-public-media', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='ldm_media_public_read') then
    create policy ldm_media_public_read on storage.objects for select to anon, authenticated using (bucket_id = 'ldm-public-media');
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='ldm_media_owner_insert') then
    create policy ldm_media_owner_insert on storage.objects for insert to authenticated with check (bucket_id = 'ldm-public-media' and public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='ldm_media_owner_update') then
    create policy ldm_media_owner_update on storage.objects for update to authenticated using (bucket_id = 'ldm-public-media' and public.is_admin()) with check (bucket_id = 'ldm-public-media' and public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='ldm_media_owner_delete') then
    create policy ldm_media_owner_delete on storage.objects for delete to authenticated using (bucket_id = 'ldm-public-media' and public.is_admin());
  end if;
end $$;

-- Seed only existing IDs and existing labels. Commercial facts remain unconfirmed.
insert into public.categories (id, name, sort_order) values
  ('kho', 'Món kho', 10),
  ('canh', 'Món canh', 20),
  ('rau', 'Rau vườn', 30),
  ('chien-xao', 'Món chiên/xào', 40),
  ('combo', 'Combo bữa cơm', 50)
on conflict (id) do nothing;

insert into public.menu_items (
  id, category_id, name, name_confirmed, description, ingredients, preparation,
  image_path, price_vnd, unit, price_confirmed, availability, is_published, sort_order
) values
  ('ca-kho', 'kho', 'Cá kho tộ', false, null, null, null, null, null, null, false, 'pending', true, 10),
  ('thit-kho', 'kho', 'Thịt kho trứng', false, null, null, null, null, null, null, false, 'pending', true, 20),
  ('ca-bong-kho', 'kho', 'Cá bống kho tiêu', false, null, null, null, null, null, null, false, 'pending', true, 30),
  ('canh-chua', 'canh', 'Canh chua rau vườn', false, null, null, null, null, null, null, false, 'pending', true, 40),
  ('canh-bi', 'canh', 'Canh bí xanh', false, null, null, null, null, null, null, false, 'pending', true, 50),
  ('canh-rau-ngot', 'canh', 'Canh rau ngót', false, null, null, null, null, null, null, false, 'pending', true, 60),
  ('rau-luoc', 'rau', 'Rau vườn luộc', false, null, null, null, null, null, null, false, 'pending', true, 70),
  ('rau-xao', 'rau', 'Rau theo mùa xào tỏi', false, null, null, null, null, null, null, false, 'pending', true, 80),
  ('dua-chua', 'rau', 'Dưa leo & cà chua vườn', false, null, null, null, null, null, null, false, 'pending', true, 90),
  ('trung-chien', 'chien-xao', 'Trứng chiên hành', false, null, null, null, null, null, null, false, 'pending', true, 100),
  ('dau-xao', 'chien-xao', 'Đậu hũ xào sả', false, null, null, null, null, null, null, false, 'pending', true, 110),
  ('tom-rang', 'chien-xao', 'Tôm rang', false, null, null, null, null, null, null, false, 'pending', true, 120),
  ('combo-2', 'combo', 'Combo cơm nhà 2 người', false, null, null, null, null, null, null, false, 'pending', true, 130),
  ('combo-4', 'combo', 'Combo cơm nhà 4 người', false, null, null, null, null, null, null, false, 'pending', true, 140),
  ('combo-chay', 'combo', 'Combo rau vườn', false, null, null, null, null, null, null, false, 'pending', true, 150)
on conflict (id) do nothing;

insert into public.service_categories (id, name, tag, icon, sort_order) values
  ('food', 'Ẩm thực', 'ẨM THỰC', '🍲', 10),
  ('transport', 'Di chuyển', 'DI CHUYỂN', '🛵', 20),
  ('nature', 'Thiên nhiên', 'THIÊN NHIÊN', '⛺', 30),
  ('beach', 'Biển', 'BIỂN & THỂ THAO', '🌊', 40),
  ('sport', 'Thể thao', 'THỂ THAO', '🛼', 50),
  ('craft', 'Thủ công', 'THỦ CÔNG', '🧵', 60),
  ('wellness', 'Thư giãn', 'THƯ GIÃN', '🧘', 70)
on conflict (id) do nothing;

insert into public.services (id, category_id, name, description, icon, price_vnd, unit, price_confirmed, status, is_published, sort_order) values
  ('food', 'food', 'Bữa cơm nhà & món vườn', 'Thưởng thức rau trái theo mùa và món ăn địa phương tại không gian Long Đạt Ma.', '🍲', null, null, false, 'pending', true, 10),
  ('bbq', 'food', 'BBQ & hải sản', 'Bữa tiệc nướng thân mật, phù hợp nhóm bạn và gia đình.', '🔥', null, null, false, 'pending', true, 20),
  ('motorbike', 'transport', 'Thuê xe máy', 'Chủ động khám phá Hồ Tràm và các điểm đến lân cận.', '🛵', null, null, false, 'pending', true, 30),
  ('bicycle', 'transport', 'Thuê xe đạp', 'Đạp xe qua đường làng, cánh đồng và cung đường ven biển.', '🚲', null, null, false, 'pending', true, 40),
  ('camping', 'nature', 'Camping sân vườn', 'Cắm trại giữa khu vườn xanh, tận hưởng buổi tối ngoài trời.', '⛺', null, null, false, 'pending', true, 50),
  ('fishing', 'nature', 'Câu cá & trải nghiệm vườn', 'Tham quan vườn, thu hoạch rau trái và trải nghiệm câu cá.', '🎣', null, null, false, 'pending', true, 60),
  ('sup', 'beach', 'SUP & hoạt động biển', 'Trải nghiệm mặt nước và khám phá bờ biển cùng đơn vị địa phương.', '🏄', null, null, false, 'pending', true, 70),
  ('surf', 'beach', 'Surfing & skimboard', 'Kết nối lớp trải nghiệm hoặc thuê dụng cụ theo điều kiện biển.', '🌊', null, null, false, 'pending', true, 80),
  ('skate', 'sport', 'Skate & roller experience', 'Làm quen patin, longboard và các hoạt động trên bánh xe.', '🛼', null, null, false, 'pending', true, 90),
  ('tailor', 'craft', 'May đo & chỉnh sửa', 'Kết nối thợ may địa phương, sửa đồ và đặt sản phẩm theo yêu cầu.', '🧵', null, null, false, 'pending', true, 100),
  ('craft', 'craft', 'Workshop thủ công', 'Tự tay làm vòng hạt, đồ lưu niệm và sản phẩm handmade.', '📿', null, null, false, 'pending', true, 110),
  ('wellness', 'wellness', 'Yoga & thiền', 'Khoảng thời gian thư giãn, vận động nhẹ và cân bằng tinh thần.', '🧘', null, null, false, 'pending', true, 120)
on conflict (id) do nothing;
