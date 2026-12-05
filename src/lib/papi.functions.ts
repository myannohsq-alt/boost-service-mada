import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PAPI_BASE, PAPI_PROVIDERS, refFor } from "@/lib/papi-core";

export const createPapiPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    amount: z.number().int().min(1000).max(2_000_000).refine((n) => n % 100 === 0, "Montant par multiple de 100 Ar"),
    method: z.enum(["mvola", "orange", "airtel"]),
    origin: z.string().url().refine((u) => /^https:\/\/((www\.)?boostmada\.app|[a-z0-9-]+\.lovable\.app|boost-service-mada\.myannohsq\.workers\.dev)$/i.test(new URL(u).origin), "Origine non autorisée"),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const key = process.env["PAPI_API_KEY"];
    if (!key) throw new Error("Paiement automatique indisponible");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Limit open payment links per account; the credited amount is always re-verified with Papi at settlement.
    const since = new Date(Date.now() - 60 * 60_000).toISOString();
    const { count } = await supabaseAdmin.from("recharges").select("id", { count: "exact", head: true })
      .eq("user_id", context.userId).eq("sender_phone", "PAPI").eq("status", "pending").gte("created_at", since);
    if ((count ?? 0) >= 3) throw new Error("Trop de paiements en attente, réessayez plus tard");
    const { data: prof } = await supabaseAdmin.from("profiles").select("*").eq("id", context.userId).maybeSingle();
    const id = crypto.randomUUID();
    const reference = refFor(id);
    const { error } = await supabaseAdmin.from("recharges").insert({
      id, user_id: context.userId, amount: data.amount, method: data.method, reference, sender_phone: "PAPI", status: "pending",
    });
    if (error) throw new Error("Impossible de créer le dépôt");
    const origin = new URL(data.origin).origin;
    const res = await fetch(`${PAPI_BASE}/payment-links`, {
      method: "POST",
      headers: { Token: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: data.amount, reference,
        clientName: String((prof as any)?.full_name || (prof as any)?.username || "Client SMM B&S").slice(0, 80),
        description: `Dépôt SMM B&S ${data.amount} Ar`,
        successUrl: `${origin}/depot?papi=${reference}`, failureUrl: `${origin}/depot?papi=${reference}`,
        notificationUrl: `${origin}/api/public/papi-webhook`,
        validDuration: 1, provider: PAPI_PROVIDERS[data.method],
      }),
    });
    const j = (await res.json().catch(() => ({}))) as { data?: { paymentLink?: string }; error?: { message?: string } };
    if (!res.ok || !j.data?.paymentLink) {
      await supabaseAdmin.from("recharges").update({ status: "rejected" }).eq("id", id).eq("status", "pending");
      throw new Error(j.error?.message || "Papi indisponible, utilisez le dépôt manuel");
    }
    return { reference, paymentLink: j.data.paymentLink };
  });

export const checkPapiPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ reference: z.string().regex(/^BSM-[0-9a-f-]{36}$/i) }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r } = await supabaseAdmin.from("recharges").select("user_id").eq("reference", data.reference).maybeSingle();
    if (!r || r.user_id !== context.userId) return { state: "unknown" as const };
    const { settlePapiPayment } = await import("@/lib/papi.server");
    return settlePapiPayment(data.reference);
  });
