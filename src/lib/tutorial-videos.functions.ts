import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Tutorial clips live in a private bucket with no client read policy; signed-in users get short-lived links here.
export const getTutorialVideoUrls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ name: z.enum(["depot", "suivi", "commande", "compte"]) }).parse(i))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: urls } = await supabaseAdmin.storage
      .from("tutorial-videos")
      .createSignedUrls([`${data.name}.mp4`, `${data.name}.webm`], 3600);
    return { mp4: urls?.[0]?.signedUrl ?? null, webm: urls?.[1]?.signedUrl ?? null };
  });
