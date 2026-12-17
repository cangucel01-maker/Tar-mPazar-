/*
# Temperature alert trigger on temp_logs

1. New Objects
- Function `check_temp_alert` (BEFORE INSERT trigger on `temp_logs`): reads the shipment's
  target temperature band and computes `is_alert` server-side.
- Trigger `trg_check_temp_alert`.
2. Security notes
- `is_alert` is ALWAYS recomputed from the band, not trusted from the client: a driver or
  device cannot mark an in-range reading as alert (false alarm abuse) or hide an out-of-range
  one. Function stays SECURITY INVOKER (runs with the inserting role's privileges; RLS on
  temp_logs still applies).
- search_path pinned; EXECUTE revoked from PUBLIC/anon so it is not callable as an RPC
  (trigger functions are invoked internally).
3. Notes
- No table changes. Safe to re-run (DROP TRIGGER IF EXISTS first).
*/

CREATE OR REPLACE FUNCTION public.check_temp_alert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  min_t NUMERIC;
  max_t NUMERIC;
BEGIN
  SELECT target_temp_min, target_temp_max INTO min_t, max_t
  FROM public.shipments WHERE id = NEW.shipment_id;

  -- Always recomputed server-side; client-supplied value is ignored
  NEW.is_alert := (NEW.temperature < min_t OR NEW.temperature > max_t);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_temp_alert ON public.temp_logs;
CREATE TRIGGER trg_check_temp_alert
  BEFORE INSERT ON public.temp_logs
  FOR EACH ROW EXECUTE FUNCTION public.check_temp_alert();

REVOKE EXECUTE ON FUNCTION public.check_temp_alert() FROM PUBLIC, anon;