/** Operator-only maintenance: bun scripts/audit-catalogue.ts [--apply]. */
import { smmgen } from "../src/lib/smmgen.server";
import { isNoRefill, lossSafePrice, normalizedProviderName } from "../src/lib/provider-catalogue";
import { reactionProviderId } from "../src/lib/reaction-options";

async function main() {
  const { supabaseAdmin: db } = await import("../src/integrations/supabase/client.server");
  const settingsResult = await db.from("provider_settings").select("api_url,api_key,smmfollows_api_key,ar_per_usd,markup_percent").single();
  if (settingsResult.error || !settingsResult.data) throw new Error("Provider settings unavailable");
  const settings = settingsResult.data;
  const result = await db.from("services").select("*").order("platform");
  if (result.error || !result.data) throw new Error("Catalogue unavailable");
  const catalogue = await smmgen(settings.api_url, settings.api_key).services();
  const providers = new Map(catalogue.map(p => [String(p.service), p]));
  const usesSmmfollows = result.data.some(s => s.provider_name.toLowerCase() === "smmfollows");
  if (usesSmmfollows && !settings.smmfollows_api_key) throw new Error("Secondary provider settings unavailable");
  const secondaryCatalogue = usesSmmfollows ? await smmgen("https://smmfollows.com/api/v2", settings.smmfollows_api_key).services() : [];
  const secondaryProviders = new Map(secondaryCatalogue.map(p => [String(p.service), p]));
  const replacements: Record<string, string> = {
    "7310": "18801", "7616": "7974", "7683": "7684",
    "18721": "8283", "18723": "9326", "16848": "18357",
    "14426": "16175", "13577": "18868", "19583": "18820",
    "19603": "18767", "12971": "19748",
  };
  const planned = [];
  const referenced = new Set<string>();
  for (const s of result.data) {
    const vendor = s.provider_name.toLowerCase();
    if (vendor !== "smmgen" && vendor !== "smmfollows") continue;
    const oldId = s.provider_service_id ?? "";
    const newId = vendor === "smmfollows" ? oldId : /réactions sur commentaires/i.test(s.name_fr) ? "18690" : replacements[oldId] ?? oldId;
    const provider = (vendor === "smmgen" ? providers : secondaryProviders).get(newId);
    if (provider && vendor === "smmgen") referenced.add(newId);
    const normalized = normalizedProviderName(`${provider?.name ?? ""} ${provider?.category ?? ""}`);
    // IDs are vendor-specific; a generic product cannot fulfill a targeted offer.
    const unsupported = !normalized.includes(s.platform === "twitter" ? "twitter" : s.platform)
      || (/malagasy/i.test(s.name_fr) && !normalized.includes("madagascar"));
    const available = !!provider && isNoRefill(provider) && !unsupported;
    const price = s.active && available && provider
      ? lossSafePrice(Number(s.price), s.unit, Number(provider.rate), Number(settings.ar_per_usd), settings.markup_percent)
      : Number(s.price);
    const patch = {
      active: s.active && available,
      ...(available && provider ? {
        provider_service_id: newId,
        provider_rate_usd: Number(provider.rate),
        provider_min: Number(provider.min),
        provider_max: Math.min(s.provider_max ?? Number(provider.max), Number(provider.max)),
        price,
        ...(/garanti/i.test(s.note ?? "") || (/\brefill\b/.test(normalizedProviderName(s.note ?? "")) && !/\bno refill\b/.test(normalizedProviderName(s.note ?? "")))
          ? { note: "NO REFILL — sans garantie de remplacement en cas de baisse." } : {}),
        ...(newId === "7684" ? { name_fr: "Spotify Plays Ciblé (Europe)", name_mg: "Spotify Plays (Europe)" } : {}),
        ...(newId !== oldId ? { delivery_time: normalizedProviderName(provider.name).includes("instant") ? "Démarrage instantané annoncé par le fournisseur" : "Délai variable selon le fournisseur", badge: "NO REFILL" } : {}),
      } : { note: "Indisponible : aucun équivalent NO REFILL vérifié pour cette prestation." }),
    };
    planned.push({ id: s.id, name: s.name_fr, oldId, newId, oldPrice: Number(s.price), patch, providerName: provider?.name ?? "removed", wasActive: s.active });
  }
  // Validate every exposed reaction route, including the split Mix products.
  for (const comment of [false, true]) {
    for (const invisible of comment ? [false] : [false, true]) {
      for (const key of invisible ? ["like", "love", "haha", "mix"] : ["like", "love", "care", "haha", "wow", "sad", "angry", "mix"]) {
        const id = reactionProviderId(key, comment ? "Réactions sur Commentaires" : "Réactions Vazaha", invisible);
        const p = id ? providers.get(id) : undefined;
        if (!id || !p || !isNoRefill(p)) throw new Error(`Unsupported exposed reaction: ${key}, invisible=${invisible}, comment=${comment}`);
        referenced.add(id);
      }
    }
  }
  console.log(JSON.stringify({ fetched: catalogue.length, changes: planned.filter(p => p.wasActive && (p.oldId !== p.newId || p.oldPrice !== p.patch.price || !p.patch.active)).map(p => ({ name: p.name, from: p.oldId, to: p.newId, priceBefore: p.oldPrice, priceAfter: p.patch.price ?? p.oldPrice, active: p.patch.active, provider: p.providerName })) }, null, 2));
  if (!process.argv.includes("--apply")) return;
  // Cache only referenced provider products, preserving the admin's selection switches.
  for (const id of referenced) {
    const p = providers.get(id);
    if (!p) throw new Error("Missing validated provider");
    const current = await db.from("provider_services").select("selected").eq("provider_service_id", id).maybeSingle();
    if (current.error) throw new Error("Provider cache read failed");
    const cached = await db.from("provider_services").upsert({ provider_service_id: id, name: p.name, category: p.category ?? "", type: p.type ?? "Default", rate_usd: Number(p.rate), min_qty: Number(p.min), max_qty: Number(p.max), selected: current.data?.selected ?? false, raw: p as never, synced_at: new Date().toISOString() }, { onConflict: "provider_service_id" });
    if (cached.error) throw new Error("Provider cache update failed");
  }
  for (const p of planned) {
    const update = await db.from("services").update(p.patch).eq("id", p.id).eq("active", p.wasActive).eq("provider_service_id", p.oldId).select("id");
    if (update.error || update.data?.length !== 1) throw new Error(`Catalogue update failed: ${p.name}`);
  }
  const check = await db.from("services").select("name_fr,platform,provider_name,provider_service_id,price,unit").eq("active", true);
  if (check.error || !check.data) throw new Error("Verification unavailable");
  for (const s of check.data.filter(s => ["smmgen", "smmfollows"].includes(s.provider_name.toLowerCase()))) {
    const p = (s.provider_name.toLowerCase() === "smmfollows" ? secondaryProviders : providers).get(s.provider_service_id ?? "");
    if (!p || !isNoRefill(p)) throw new Error(`Verification failed: ${s.name_fr}`);
    if (Number(s.price) < Number(p.rate) * Number(settings.ar_per_usd) * s.unit / 1000) throw new Error(`Loss remains: ${s.name_fr}`);
    const name = normalizedProviderName(`${p.name} ${p.category ?? ""}`);
    if (!name.includes(s.platform === "twitter" ? "twitter" : s.platform)) throw new Error(`Provider platform mismatch: ${s.name_fr}`);
  }
  console.log("Verified: active SMMGen catalogue products exist, are NO REFILL, and cover provider cost. No balances or orders updated.");
}

main().catch(() => { console.error("Catalogue audit/apply failed; no credentials logged. Inspect catalogue before retrying."); process.exitCode = 1; });