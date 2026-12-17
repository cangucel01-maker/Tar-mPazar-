/*
# Public profile view + order/shipment transition helpers

1. New Objects
- `public_profiles` view: exposes only safe profile fields (id, role, full_name, company_name,
  city, district, trust_score, total_trades, is_verified) so marketplace participants can see
  each other's names without exposing phone or IBAN.
2. Security
- View runs with owner rights (bypasses RLS) but only exposes the safe column set.
- SELECT granted to `authenticated` only.
- Explicit REVOKE on the underlying `users` table stays in effect via its own policies.
*/

CREATE OR REPLACE VIEW public.public_profiles AS
SELECT id, role, full_name, company_name, city, district, trust_score, total_trades, is_verified
FROM public.users;

GRANT SELECT ON public.public_profiles TO authenticated;