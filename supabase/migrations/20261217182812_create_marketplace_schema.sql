/*
# Citrus marketplace schema (users, listings, orders, shipments, temp logs)

1. New Types
- `user_role`: farmer, buyer, driver, admin
- `listing_status`: active, reserved, sold, cancelled
- `order_status`: pending_approval, awaiting_payment, paid_in_escrow, in_transit, delivered, completed, disputed

2. New Tables
- `users`: public profiles linked 1-to-1 with Supabase auth users. Holds role, contact info, optional IBAN, trust score, trade count.
- `listings`: farmer/depo product offers (product type, variety, caliber, weight, price, location, video, AI quality fields).
- `orders`: escrow-backed purchase orders between buyer and farmer, with fees and grand total.
- `shipments`: 1-to-1 with an order; holds driver, vehicle, loading/delivery photo + seal evidence, seal-match flag, target temperature band, timestamps.
- `temp_logs`: temperature/humidity readings with alert flag and optional coordinates.

3. Modified Tables
- None (first migration for these objects).

4. Security
- RLS ENABLED on all five tables.
- `users`: each authenticated user can SELECT/UPDATE only their own row; INSERT only their own row.
- `listings`: readable by everyone signed in (public marketplace); creatable only by the owner farmer; editable/deletable only by the owner.
- `orders`: visible to buyer OR farmer on the order; insertable only by the buyer; updatable only by buyer or farmer.
- `shipments`: visible to the order's buyer/farmer or the assigned driver; driver can update shipment fields.
- `temp_logs`: readable via the shipment's participants; insertable by shipment participants (device/driver writes).
- All grants to `authenticated` only (the app has sign-in).

5. Notes
- Signup writes a row into `users` via the `handle_new_user` trigger on `auth.users`.
- Trigger function is SECURITY DEFINER with a pinned search_path; signup flow grants no extra privileges to callers.
- Indexes added for marketplace browse and per-role dashboards.
*/

-- 1. ENUM Types
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('farmer', 'buyer', 'driver', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.listing_status AS ENUM ('active', 'reserved', 'sold', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.order_status AS ENUM (
    'pending_approval', 'awaiting_payment', 'paid_in_escrow', 'in_transit',
    'delivered', 'completed', 'disputed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Tables
CREATE TABLE IF NOT EXISTS public.users (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  role user_role NOT NULL,
  full_name TEXT NOT NULL,
  company_name TEXT,
  phone TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT,
  iban TEXT,
  trust_score NUMERIC(3,2) DEFAULT 5.00 CHECK (trust_score >= 1.00 AND trust_score <= 5.00),
  total_trades INT DEFAULT 0,
  is_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.listings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  farmer_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  product_type TEXT NOT NULL,
  variety TEXT,
  caliber TEXT,
  total_kg NUMERIC(10,2) NOT NULL CHECK (total_kg > 0),
  min_order_kg NUMERIC(10,2) DEFAULT 1000,
  price_per_kg NUMERIC(10,2) NOT NULL CHECK (price_per_kg > 0),
  location_city TEXT NOT NULL,
  location_district TEXT NOT NULL,
  video_url TEXT NOT NULL,
  ai_quality_verified BOOLEAN DEFAULT FALSE,
  ai_quality_notes TEXT,
  status listing_status DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  listing_id UUID REFERENCES public.listings(id) NOT NULL,
  buyer_id UUID REFERENCES public.users(id) NOT NULL,
  farmer_id UUID REFERENCES public.users(id) NOT NULL,
  quantity_kg NUMERIC(10,2) NOT NULL CHECK (quantity_kg > 0),
  unit_price NUMERIC(10,2) NOT NULL,
  product_total NUMERIC(12,2) NOT NULL,
  freight_fee NUMERIC(12,2) DEFAULT 0,
  platform_fee NUMERIC(12,2) DEFAULT 0,
  grand_total NUMERIC(12,2) NOT NULL,
  delivery_address TEXT NOT NULL,
  delivery_city TEXT NOT NULL,
  status order_status DEFAULT 'pending_approval',
  payment_ref_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shipments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE UNIQUE NOT NULL,
  driver_id UUID REFERENCES public.users(id),
  vehicle_plate TEXT,
  loading_photo_url TEXT,
  logger_photo_url TEXT,
  logger_active_verified BOOLEAN DEFAULT FALSE,
  seal_photo_loading_url TEXT,
  seal_number_loading TEXT,
  seal_photo_delivery_url TEXT,
  seal_number_delivery TEXT,
  seal_match_verified BOOLEAN,
  target_temp_min NUMERIC(4,2) DEFAULT 4.00,
  target_temp_max NUMERIC(4,2) DEFAULT 8.00,
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  departed_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.temp_logs (
  id BIGSERIAL PRIMARY KEY,
  shipment_id UUID REFERENCES public.shipments(id) ON DELETE CASCADE NOT NULL,
  temperature NUMERIC(4,2) NOT NULL,
  humidity NUMERIC(4,2),
  is_alert BOOLEAN DEFAULT FALSE,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  recorded_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Indexes
CREATE INDEX IF NOT EXISTS idx_listings_status_city ON public.listings(status, location_city);
CREATE INDEX IF NOT EXISTS idx_orders_buyer ON public.orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_orders_farmer ON public.orders(farmer_id);
CREATE INDEX IF NOT EXISTS idx_shipments_driver ON public.shipments(driver_id);
CREATE INDEX IF NOT EXISTS idx_temp_logs_shipment_time ON public.temp_logs(shipment_id, recorded_at DESC);

-- 4. RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.temp_logs ENABLE ROW LEVEL SECURITY;

-- users: self access only
DROP POLICY IF EXISTS "select_own_user" ON public.users;
CREATE POLICY "select_own_user" ON public.users FOR SELECT
TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "insert_own_user" ON public.users;
CREATE POLICY "insert_own_user" ON public.users FOR INSERT
TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "update_own_user" ON public.users;
CREATE POLICY "update_own_user" ON public.users FOR UPDATE
TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "delete_own_user" ON public.users;
CREATE POLICY "delete_own_user" ON public.users FOR DELETE
TO authenticated USING (auth.uid() = id);

-- listings: public marketplace, owner-managed
DROP POLICY IF EXISTS "select_listings" ON public.listings;
CREATE POLICY "select_listings" ON public.listings FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_own_listing" ON public.listings;
CREATE POLICY "insert_own_listing" ON public.listings FOR INSERT
TO authenticated WITH CHECK (auth.uid() = farmer_id);

DROP POLICY IF EXISTS "update_own_listing" ON public.listings;
CREATE POLICY "update_own_listing" ON public.listings FOR UPDATE
TO authenticated USING (auth.uid() = farmer_id) WITH CHECK (auth.uid() = farmer_id);

DROP POLICY IF EXISTS "delete_own_listing" ON public.listings;
CREATE POLICY "delete_own_listing" ON public.listings FOR DELETE
TO authenticated USING (auth.uid() = farmer_id);

-- orders: participants only; buyer creates
DROP POLICY IF EXISTS "select_own_order" ON public.orders;
CREATE POLICY "select_own_order" ON public.orders FOR SELECT
TO authenticated USING (auth.uid() = buyer_id OR auth.uid() = farmer_id);

DROP POLICY IF EXISTS "insert_own_order" ON public.orders;
CREATE POLICY "insert_own_order" ON public.orders FOR INSERT
TO authenticated WITH CHECK (auth.uid() = buyer_id);

DROP POLICY IF EXISTS "update_own_order" ON public.orders;
CREATE POLICY "update_own_order" ON public.orders FOR UPDATE
TO authenticated USING (auth.uid() = buyer_id OR auth.uid() = farmer_id)
WITH CHECK (auth.uid() = buyer_id OR auth.uid() = farmer_id);

-- shipments: participants (buyer/farmer via order, driver via driver_id)
DROP POLICY IF EXISTS "select_shipment_participant" ON public.shipments;
CREATE POLICY "select_shipment_participant" ON public.shipments FOR SELECT
TO authenticated USING (
  EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (o.buyer_id = auth.uid() OR o.farmer_id = auth.uid()))
  OR driver_id = auth.uid()
);

DROP POLICY IF EXISTS "update_shipment_driver" ON public.shipments;
CREATE POLICY "update_shipment_driver" ON public.shipments FOR UPDATE
TO authenticated USING (
  driver_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.farmer_id = auth.uid())
)
WITH CHECK (
  driver_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.farmer_id = auth.uid())
);

-- temp_logs: participants via shipment
DROP POLICY IF EXISTS "select_temp_log_participant" ON public.temp_logs;
CREATE POLICY "select_temp_log_participant" ON public.temp_logs FOR SELECT
TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.shipments s
    JOIN public.orders o ON o.id = s.order_id
    WHERE s.id = shipment_id
      AND (o.buyer_id = auth.uid() OR o.farmer_id = auth.uid() OR s.driver_id = auth.uid())
  )
);

DROP POLICY IF EXISTS "insert_temp_log_participant" ON public.temp_logs;
CREATE POLICY "insert_temp_log_participant" ON public.temp_logs FOR INSERT
TO authenticated WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.shipments s
    JOIN public.orders o ON o.id = s.order_id
    WHERE s.id = shipment_id
      AND (o.buyer_id = auth.uid() OR o.farmer_id = auth.uid() OR s.driver_id = auth.uid())
  )
);

-- 5. Grants (Data API)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.listings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shipments TO authenticated;
GRANT SELECT, INSERT ON public.temp_logs TO authenticated;
GRANT USAGE ON SEQUENCE public.temp_logs_id_seq TO authenticated;

-- 6. Signup trigger -> profile row
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, role, full_name, company_name, phone, city, district)
  VALUES (
    NEW.id,
    COALESCE((NEW.raw_user_meta_data->>'role')::public.user_role, 'buyer'::public.user_role),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'company_name',
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    COALESCE(NEW.raw_user_meta_data->>'city', ''),
    NEW.raw_user_meta_data->>'district'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon;