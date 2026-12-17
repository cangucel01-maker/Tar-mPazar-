/*
# Revoke all anon access (sign-in-only app)

1. Security changes
- The app requires sign-in for every flow, so the anon role (unauthenticated visitors with
  the anon key) must not reach any application data.
- Revoke ALL privileges from `anon` on the five tables, the public_profiles view, and the
  temp_logs_id_seq sequence.
- RLS and authenticated-role policies are unchanged.
*/

REVOKE ALL ON public.users FROM anon;
REVOKE ALL ON public.listings FROM anon;
REVOKE ALL ON public.orders FROM anon;
REVOKE ALL ON public.shipments FROM anon;
REVOKE ALL ON public.temp_logs FROM anon;
REVOKE ALL ON public.temp_logs_id_seq FROM anon;
REVOKE ALL ON public.public_profiles FROM anon;