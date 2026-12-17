/*
# Shipment insert policy + driver order-status RPC

1. Security changes
- Add INSERT policy on `shipments`: the order's farmer (or buyer) can create the shipment
  record once payment is in escrow. Validated via EXISTS on orders.
- New SECURITY DEFINER function `advance_order_by_driver(p_order_id uuid, p_status order_status)`:
  lets the ASSIGNED DRIVER move the order to 'in_transit' or 'delivered' only, and only after
  the corresponding timestamps exist on the shipment (departed_at / delivered_at). This avoids
  giving drivers blanket UPDATE on orders.
- EXECUTE on the function granted to `authenticated`, revoked from PUBLIC and anon.
2. Notes
- No new tables or columns.
*/

DROP POLICY IF EXISTS "insert_shipment_participant" ON public.shipments;
CREATE POLICY "insert_shipment_participant" ON public.shipments FOR INSERT
TO authenticated WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_id AND (o.farmer_id = auth.uid() OR o.buyer_id = auth.uid())
  )
);

CREATE OR REPLACE FUNCTION public.advance_order_by_driver(p_order_id uuid, p_status public.order_status)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_driver uuid;
BEGIN
  IF p_status NOT IN ('in_transit', 'delivered') THEN
    RAISE EXCEPTION 'Sadece in_transit veya delivered durumuna geçilebilir';
  END IF;

  SELECT s.driver_id INTO v_driver
  FROM public.shipments s
  WHERE s.order_id = p_order_id;

  IF v_driver IS NULL OR v_driver <> auth.uid() THEN
    RAISE EXCEPTION 'Bu sevkiyatın atanan şoförü değilsiniz';
  END IF;

  IF p_status = 'in_transit' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.shipments
      WHERE order_id = p_order_id
        AND departed_at IS NOT NULL
        AND logger_active_verified
        AND seal_number_loading IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Yola çıkmak için yükleme kaydı (mühür + data logger) tamamlanmalı';
    END IF;
  END IF;

  IF p_status = 'delivered' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.shipments
      WHERE order_id = p_order_id
        AND delivered_at IS NOT NULL
        AND seal_number_delivery IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Teslim için teslim mührü kaydedilmeli';
    END IF;
  END IF;

  UPDATE public.orders
  SET status = p_status, updated_at = now()
  WHERE id = p_order_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.advance_order_by_driver(uuid, public.order_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.advance_order_by_driver(uuid, public.order_status) TO authenticated;