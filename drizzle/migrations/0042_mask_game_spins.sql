CREATE OR REPLACE FUNCTION public.game_recent_spins(_limit integer DEFAULT 30)
 RETURNS TABLE(id uuid, author_name text, avatar_url text, prize_type text, value integer, created_at timestamp with time zone, is_me boolean)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT id,
    CASE WHEN user_id = auth.uid() THEN author_name ELSE left(coalesce(nullif(author_name,''),'M'),1) || '***' END,
    CASE WHEN user_id = auth.uid() THEN avatar_url ELSE '' END,
    prize_type, value, date_trunc('minute', created_at), user_id = auth.uid()
  FROM game_spins WHERE week_end = game_week_end() AND auth.uid() IS NOT NULL
  ORDER BY created_at DESC LIMIT least(greatest(_limit,1),100)
$function$;