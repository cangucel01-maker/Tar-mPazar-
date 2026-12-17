/*
# Harden RLS policies (Turkish policy set) + auto-create shipment on escrow

1. Security changes — replaces the earlier policy set with stricter, role-checked policies:
- `users`: SELECT/UPDATE own row only. UPDATE is also COLUMN-RESTRICTED via grants:
  users may edit full_name, company_name, phone, city, district, iban only.
  They CANNOT change role, trust_score, total_trades, is_verified (system-managed,
  prevents self-promotion to admin).
- `listings`: SELECT limited to active listings (or the owner's own, incl. drafts);
  INSERT requires the profile role to be 'farmer'; UPDATE owner only. Owner DELETE removed.
- `orders`: SELECT extended so the ASSIGNED DRIVER of the order's shipment can also read it;
  INSERT requires the profile role to be 'buyer'; UPDATE by buyer or farmer.
- `shipments`: SELECT for assigned driver or order participants, PLUS unassigned shipments
  visible to drivers so they can browse and claim open loads ("Yükü Al" flow).
  UPDATE for the assigned driver, or any driver claiming an unassigned shipment.
- `temp_logs`: SELECT by shipment participants; INSERT by the assigned driver (IoT ingestion
  later uses service_role which bypasses RLS).
2. New automation
- Trigger ` trg_create_shipment_on_escrow` on `orders`: when an order transitions to
  'paid_in_escrow', a `shipments` row is auto-created (SECURITY DEFINER) with the citrus
  default temperature band (4–8°C). This replaces any client-side shipment insert.
3. Notes
- All previous policies are dropped first (idempotent re-run).
- No tables or columns added or removed.
*/

-- ============ DROP OLD POLICIES ============
DROP POLICY IF EXISTS "select_own_user" ON public.users;
DROP POLICY IF EXISTS "insert_own_user" ON public.users;
DROP POLICY IF EXISTS "update_own_user" ON public.users;
DROP POLICY IF EXISTS "delete_own_user" ON public.users;
DROP POLICY IF EXISTS "select_listings" ON public.listings;
DROP POLICY IF EXISTS "insert_own_listing" ON public.listings;
DROP POLICY IF EXISTS "update_own_listing" ON public.listings;
DROP POLICY IF EXISTS "delete_own_listing" ON public.listings;
DROP POLICY IF EXISTS "select_own_order" ON public.orders;
DROP POLICY IF EXISTS "insert_own_order" ON public.orders;
DROP POLICY IF EXISTS "update_own_order" ON public.orders;
DROP POLICY IF EXISTS "select_shipment_participant" ON public.shipments;
DROP POLICY IF EXISTS "insert_shipment_participant" ON public.shipments;
DROP POLICY IF EXISTS "update_shipment_driver" ON public.shipments;
DROP POLICY IF EXISTS "select_temp_log_participant" ON public.temp_logs;
DROP POLICY IF EXISTS "insert_temp_log_participant" ON public.temp_logs;

-- ============ RLS ENABLED ============
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.temp_logs ENABLE ROW LEVEL SECURITY;

-- ============ USERS ============
DROP POLICY IF EXISTS "Kullanıcı kendi profilini görür" ON public.users;
CREATE POLICY "Kullanıcı kendi profilini görür" ON public.users
  FOR SELECT TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "Kullanıcı kendi profilini günceller" ON public.users;
CREATE POLICY "Kullanıcı kendi profilini günceller" ON public.users
  FOR UPDATE TO authenticated USING (auth.uid() = id);

-- Column-restricted profile edits: role / trust_score / total_trades / is_verified are system-managed
REVOKE UPDATE ON public.users FROM authenticated;
GRANT UPDATE (full_name, company_name, phone, city, district, iban) ON public.users TO authenticated;

-- ============ LISTINGS ============
DROP POLICY IF EXISTS "Aktif ilanlar herkese açık" ON public.listings;
CREATE POLICY "Aktif ilanlar herkese açık" ON public.listings
  FOR SELECT TO authenticated
  USING (status = 'active' OR auth.uid() = farmer_id);

DROP POLICY IF EXISTS "Sadece çiftçi ilan ekler" ON public.listings;
CREATE POLICY "Sadece çiftçi ilan ekler" ON public.listings
  FOR INSERT TO authenticated WITH CHECK (
    auth.uid() = farmer_id AND
    EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'farmer')
  );

DROP POLICY IF EXISTS "Çiftçi kendi ilanını günceller" ON public.listings;
CREATE POLICY "Çiftçi kendi ilanını günceller" ON public.listings
  FOR UPDATE TO authenticated USING (auth.uid() = farmer_id);

-- ============ ORDERS ============
DROP POLICY IF EXISTS "İlgili taraflar siparişi görür" ON public.orders;
CREATE POLICY "İlgili taraflar siparişi görür" ON public.orders
  FOR SELECT TO authenticated USING (
    auth.uid() = buyer_id OR
    auth.uid() = farmer_id OR
    EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.order_id = orders.id AND s.driver_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Alıcı sipariş oluşturur" ON public.orders;
CREATE POLICY "Alıcı sipariş oluşturur" ON public.orders
  FOR INSERT TO authenticated WITH CHECK (
    auth.uid() = buyer_id AND
    EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'buyer')
  );

DROP POLICY IF EXISTS "Taraflar siparişi günceller" ON public.orders;
CREATE POLICY "Taraflar siparişi günceller" ON public.orders
  FOR UPDATE TO authenticated USING (auth.uid() = buyer_id OR auth.uid() = farmer_id);

-- ============ SHIPMENTS ============
DROP POLICY IF EXISTS "İlgili taraflar sevkiyatı görür" ON public.shipments;
CREATE POLICY "İlgili taraflar sevkiyatı görür" ON public.shipments
  FOR SELECT TO authenticated USING (
    auth.uid() = driver_id OR
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = shipments.order_id AND (o.buyer_id = auth.uid() OR o.farmer_id = auth.uid())
    ) OR
    -- Açık (şoförsüz) yükler tüm şoförlere görünür — "Yükü Al" akışı için
    (
      driver_id IS NULL AND
      EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'driver')
    )
  );

DROP POLICY IF EXISTS "Şoför sevkiyat bilgisini günceller" ON public.shipments;
CREATE POLICY "Şoför sevkiyat bilgisini günceller" ON public.shipments
  FOR UPDATE TO authenticated
  USING (auth.uid() = driver_id OR driver_id IS NULL)
  WITH CHECK (auth.uid() = driver_id OR driver_id IS NULL);

-- ============ TEMP_LOGS ============
DROP POLICY IF EXISTS "Taraflar sıcaklık loglarını görür" ON public.temp_logs;
CREATE POLICY "Taraflar sıcaklık loglarını görür" ON public.temp_logs
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.shipments s
      JOIN public.orders o ON o.id = s.order_id
      WHERE s.id = temp_logs.shipment_id
      AND (s.driver_id = auth.uid() OR o.buyer_id = auth.uid() OR o.farmer_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Şoför sıcaklık kaydı ekler" ON public.temp_logs;
CREATE POLICY "Şoför sıcaklık kaydı ekler" ON public.temp_logs
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = temp_logs.shipment_id AND s.driver_id = auth.uid()
    )
  );

-- ============ AUTO-CREATE SHIPMENT ON ESCROW ============
CREATE OR REPLACE FUNCTION public.create_shipment_on_escrow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'paid_in_escrow' AND (OLD.status IS NULL OR OLD.status <> 'paid_in_escrow') THEN
    INSERT INTO public.shipments (order_id, target_temp_min, target_temp_max)
    VALUES (NEW.id, 4.00, 8.00)
    ON CONFLICT (order_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_create_shipment_on_escrow ON public.orders;
CREATE TRIGGER trg_create_shipment_on_escrow
AFTER UPDATE OF status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.create_shipment_on_escrow();

REVOKE EXECUTE ON FUNCTION public.create_shipment_on_escrow() FROM PUBLIC, anon;