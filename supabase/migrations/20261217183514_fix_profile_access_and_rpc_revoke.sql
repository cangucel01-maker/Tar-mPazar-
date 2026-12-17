/*
# Fix advisor findings: safe profile access without security-definer view

1. Changes
- Drop `public_profiles` SECURITY DEFINER view. Replace with a `security_invoker` view
  (same safe columns: id, role, full_name, company_name, city, district, trust_score,
  total_trades, is_verified) so RLS is enforced for the querying user.
- RLS on `users` gains an authenticated-wide SELECT policy; column-level GRANTS are the
  real protection: authenticated may SELECT only the safe columns. `phone` and `iban`
  are NOT select-able through the Data API at all (write-only: users may UPDATE them,
  never read others' or even their own via REST).
- Trigger functions `handle_new_user` and `create_shipment_on_escrow` are no longer
  executable via RPC: EXECUTE revoked from PUBLIC, anon AND authenticated.
- `advance_order_by_driver` stays executable by authenticated on purpose (drivers call
  it to advance their own shipments; it validates assignment and prerequisites inside).
2. Notes
- No table or column changes; grants and view definition only.
*/

-- View: invoker-rights, safe columns only
DROP VIEW IF EXISTS public.public_profiles;
CREATE VIEW public.public_profiles
WITH (security_invoker = true) AS
SELECT id, role, full_name, company_name, city, district, trust_score, total_trades, is_verified
FROM public.users;

-- Row-level: any signed-in user may match profile rows...
DROP POLICY IF EXISTS "Profiller giris yapmis kullanıcılara açık" ON public.users;
CREATE POLICY "Profiller giris yapmis kullanıcılara açık" ON public.users
  FOR SELECT TO authenticated USING (true);

-- ...but column grants expose ONLY safe fields (no phone, no iban)
REVOKE SELECT ON public.users FROM authenticated;
GRANT SELECT (id, role, full_name, company_name, city, district, trust_score, total_trades, is_verified)
  ON public.users TO authenticated;
GRANT UPDATE (full_name, company_name, phone, city, district, iban) ON public.users TO authenticated;

GRANT SELECT ON public.public_profiles TO authenticated;

-- Trigger functions: never callable as RPC
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_shipment_on_escrow() FROM PUBLIC, anon, authenticated;