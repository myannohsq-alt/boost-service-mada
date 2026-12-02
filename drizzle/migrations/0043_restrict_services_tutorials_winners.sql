DROP POLICY IF EXISTS services_public_read ON public.services;
CREATE POLICY services_member_read ON public.services FOR SELECT TO authenticated USING (true);
REVOKE SELECT ON public.services FROM anon;
DROP POLICY IF EXISTS tuto_public_read ON public.tutorials;
CREATE POLICY tuto_member_read ON public.tutorials FOR SELECT TO authenticated USING (true);
REVOKE SELECT ON public.tutorials FROM anon;
CREATE OR REPLACE FUNCTION public.game_recent_winners(_limit integer DEFAULT 3)
 RETURNS TABLE(id uuid, category text, author_name text, score integer, prize integer, week_end timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT w.id, w.category,
    CASE WHEN w.user_id = auth.uid() THEN w.author_name
         ELSE left(coalesce(w.author_name,'?'),1) || '***' END,
    w.score, w.prize, w.week_end
  FROM public.game_week_winners w
  WHERE auth.uid() IS NOT NULL ORDER BY w.week_end DESC LIMIT LEAST(GREATEST(_limit,1),20)
$$;
REVOKE EXECUTE ON FUNCTION public.game_recent_winners(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.game_recent_winners(integer) TO authenticated;