ALTER TABLE public.chat_settings ADD COLUMN IF NOT EXISTS locked boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.get_chat_locked() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT coalesce((SELECT locked FROM public.chat_settings WHERE id = 1), false) $$;
GRANT EXECUTE ON FUNCTION public.get_chat_locked() TO authenticated;

CREATE OR REPLACE FUNCTION public.send_chat_message(_content text, _type text DEFAULT 'text'::text, _media_path text DEFAULT NULL::text, _duration integer DEFAULT NULL::integer, _reply_to uuid DEFAULT NULL::uuid)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE nm text; bal numeric; c text := btrim(coalesce(_content,'')); mid uuid; fee boolean; until timestamptz; is_adm boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non connecté'; END IF;
  is_adm := public.has_role(auth.uid(), 'admin'::app_role);
  IF NOT is_adm AND coalesce((SELECT locked FROM public.chat_settings WHERE id = 1), false) THEN
    RAISE EXCEPTION 'LOCKED: groupe fermé';
  END IF;
  SELECT banned_until INTO until FROM public.chat_bans WHERE user_id = auth.uid() AND banned_until > now();
  IF until IS NOT NULL THEN RAISE EXCEPTION 'BANNED:%', until; END IF;
  IF _type NOT IN ('text','image','vocal') THEN RAISE EXCEPTION 'Type invalide'; END IF;
  IF _type = 'text' AND char_length(c) < 1 THEN RAISE EXCEPTION 'Message invalide'; END IF;
  IF char_length(c) > 4000 THEN RAISE EXCEPTION 'Message trop long (max 4000)'; END IF;
  IF _type <> 'text' AND (_media_path IS NULL OR _media_path NOT LIKE auth.uid()::text || '/%') THEN RAISE EXCEPTION 'Fichier invalide'; END IF;
  SELECT coalesce(nullif(name,''),'Membre'), balance INTO nm, bal FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  SELECT coalesce((SELECT fee_enabled FROM public.chat_settings WHERE id = 1), true) INTO fee;
  IF _type = 'text' AND fee AND NOT is_adm THEN
    IF coalesce(bal,0) < 1 THEN RAISE EXCEPTION 'Solde insuffisant, rechargez'; END IF;
    UPDATE public.profiles SET balance = balance - 1 WHERE id = auth.uid();
  END IF;
  INSERT INTO public.chat_messages(user_id, author_name, content, type, media_path, duration, reply_to)
  VALUES (auth.uid(), coalesce(nm,'Membre'), c, _type, _media_path, _duration, _reply_to) RETURNING id INTO mid;
  RETURN mid;
END $function$;