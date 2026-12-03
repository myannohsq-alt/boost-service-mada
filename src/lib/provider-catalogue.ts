/** Provider names use mathematical Unicode letters; normalize before classifying. */
export function normalizedProviderName(name: string): string {
  return name.normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
}

export function isNoRefill(service: { name: string; refill?: unknown }): boolean {
  const name = normalizedProviderName(service.name);
  if (/\brefill\b/.test(name) && !/\bno refill\b/.test(name)) return false;
  return service.refill === false || (/\bno refill\b/.test(name) && service.refill !== true);
}

/** Keep profitable prices; only a loss triggers a rounded safety margin. */
export function lossSafePrice(price: number, unit: number, rateUsd: number, arPerUsd: number, markupPercent: number): number {
  if (![price, unit, rateUsd, arPerUsd, markupPercent].every(Number.isFinite) || price < 0 || unit <= 0 || rateUsd < 0 || arPerUsd <= 0 || markupPercent < 0) {
    throw new Error("Invalid catalogue pricing inputs");
  }
  const cost = rateUsd * arPerUsd * unit / 1000;
  return price >= cost ? price : Math.ceil(cost * (1 + markupPercent / 100) / 10) * 10;
}