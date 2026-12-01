DROP POLICY IF EXISTS reviews_insert_own ON public.reviews;
CREATE POLICY reviews_insert_own ON public.reviews FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND approved = false);

CREATE OR REPLACE FUNCTION public.contest_board(_limit integer DEFAULT 10)
 RETURNS TABLE(author_name text, invites integer, eligible boolean, is_me boolean)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH c AS (SELECT * FROM referral_contests ORDER BY created_at DESC LIMIT 1)
  SELECT CASE WHEN r.id = auth.uid() THEN coalesce(nullif(r.name,''),'Membre')
              ELSE coalesce(nullif(left(r.name,1),''),'M') || '***' END,
         count(p.id)::int, count(p.id) >= (SELECT min_invites FROM c), r.id = auth.uid()
  FROM c JOIN profiles p ON p.created_at BETWEEN c.starts_at AND c.ends_at AND p.referred_by IS NOT NULL
  JOIN profiles r ON r.id = p.referred_by
  WHERE auth.uid() IS NOT NULL
  GROUP BY r.id, r.name ORDER BY count(p.id) DESC LIMIT least(greatest(_limit,1),50)
$function$;
REVOKE EXECUTE ON FUNCTION public.contest_board(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.contest_board(integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.available_missions()
 RETURNS TABLE(id uuid, reward integer, link text, kind text, order_id uuid, open_count bigint, created_at timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (array_agg(m.id ORDER BY m.created_at))[1], max(m.reward), max(m.link), max(m.kind), m.order_id, count(*), max(m.created_at)
  FROM public.missions m
  WHERE m.status = 'open' AND auth.uid() IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.mission_claims c JOIN public.missions x ON x.id = c.mission_id
                    WHERE c.user_id = auth.uid()
                      AND (x.order_id = m.order_id OR (lower(trim(x.link)) = lower(trim(m.link)) AND x.kind = m.kind)))
  GROUP BY m.order_id
  ORDER BY max(m.created_at) DESC
  LIMIT 200
$function$;