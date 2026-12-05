CREATE OR REPLACE FUNCTION public.protect_profile_balance()
 RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO 'public'
AS $function$
BEGIN
  IF (NEW.balance IS DISTINCT FROM OLD.balance OR NEW.referral_earnings IS DISTINCT FROM OLD.referral_earnings
      OR NEW.points IS DISTINCT FROM OLD.points OR NEW.tours_restants IS DISTINCT FROM OLD.tours_restants
      OR NEW.last_spin_date IS DISTINCT FROM OLD.last_spin_date)
     AND current_user IN ('authenticated','anon') THEN
    RAISE EXCEPTION 'Modification du solde interdite';
  END IF;
  RETURN NEW;
END; $function$;

DROP POLICY IF EXISTS recharges_insert_own ON public.recharges;
CREATE POLICY recharges_insert_own ON public.recharges FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'pending');

REVOKE EXECUTE ON FUNCTION public.escalate_gasy_orders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.escalate_gasy_orders() TO service_role;

CREATE OR REPLACE FUNCTION public.game_week_board(_limit integer DEFAULT 20)
  RETURNS TABLE(user_id uuid, author_name text, avatar_url text, plays integer, trophies integer, stars integer, ar integer, score integer, is_me boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN s.user_id = auth.uid() THEN s.user_id ELSE md5(s.user_id::text || game_week_end()::text)::uuid END,
    CASE WHEN s.user_id = auth.uid() THEN max(s.author_name) ELSE left(coalesce(max(s.author_name),'?'),1) || '***' END,
    CASE WHEN s.user_id = auth.uid() THEN max(s.avatar_url) ELSE NULL END,
    count(*)::int,
    coalesce(sum(value) FILTER (WHERE prize_type='trophy'),0)::int,
    coalesce(sum(value) FILTER (WHERE prize_type='star'),0)::int,
    coalesce(sum(value) FILTER (WHERE prize_type='ar'),0)::int,
    sum(value)::int, s.user_id = auth.uid()
  FROM game_spins s WHERE s.week_end = game_week_end() AND auth.uid() IS NOT NULL
  GROUP BY s.user_id ORDER BY sum(value) DESC LIMIT least(greatest(_limit,1),100)
$function$;

CREATE OR REPLACE FUNCTION public.queue_chat_push()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  -- Chat text is never broadcast as push alerts.
  RETURN NEW;
END $function$;

CREATE POLICY "Owners delete own avatar files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'uploads' AND (storage.foldername(name))[1] = (auth.uid())::text AND name LIKE '%/avatar-%');