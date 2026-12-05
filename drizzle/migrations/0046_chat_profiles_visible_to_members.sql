CREATE OR REPLACE FUNCTION public.chat_member_profiles(_ids uuid[])
RETURNS TABLE(id uuid, name text, avatar_url text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p.id, p.name, p.avatar_url FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND p.id = ANY(_ids[1:200])
    AND EXISTS (SELECT 1 FROM public.chat_messages c WHERE c.user_id = p.id)
$$;
REVOKE EXECUTE ON FUNCTION public.chat_member_profiles(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_member_profiles(uuid[]) TO authenticated;