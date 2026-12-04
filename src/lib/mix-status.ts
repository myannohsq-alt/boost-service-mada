/** Combined local status of a Réactions Mix order from its provider sub-orders' local statuses. */
export type MixOutcome = { status: "processing" | "done" | "rejected"; rejectedShare: number };

export function combineMixStatus(parts: { status: string; quantity: number }[]): MixOutcome {
  if (!parts.length) return { status: "processing", rejectedShare: 0 };
  if (parts.some((p) => p.status !== "done" && p.status !== "rejected")) return { status: "processing", rejectedShare: 0 };
  if (parts.every((p) => p.status === "rejected")) return { status: "rejected", rejectedShare: 1 };
  const total = parts.reduce((s, p) => s + p.quantity, 0) || 1;
  const rejected = parts.filter((p) => p.status === "rejected").reduce((s, p) => s + p.quantity, 0);
  return { status: "done", rejectedShare: rejected / total };
}

/** Split used when the Mix order was sent: first part takes the remainder. */
export function mixPartQuantities(total: number, count: number): number[] {
  const base = Math.floor(total / count);
  return Array.from({ length: count }, (_, i) => (i === 0 ? total - base * (count - 1) : base));
}
