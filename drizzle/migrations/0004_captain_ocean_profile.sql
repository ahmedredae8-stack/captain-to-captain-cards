ALTER TABLE public.players
  ADD COLUMN sea_world TEXT,
  ADD COLUMN active_fleet INTEGER[];

GRANT UPDATE (sea_world, active_fleet) ON public.players TO authenticated;

CREATE OR REPLACE VIEW public.player_public_profiles
  WITH (security_barrier = true)
AS
  SELECT id, name, theme_id, avatar_index, score, last_seen, created_at, avatar_url, sea_world, active_fleet
  FROM public.players;

REVOKE ALL ON public.player_public_profiles FROM PUBLIC, anon;
GRANT SELECT ON public.player_public_profiles TO authenticated;