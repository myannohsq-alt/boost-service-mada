import { describe, expect, it } from "vitest";
import { isNoRefill, lossSafePrice } from "./provider-catalogue";

describe("owner's NO REFILL requirement", () => {
  it("rejects Unicode REFILL products even when the flag contradicts the name", () => {
    expect(isNoRefill({ name: "Hidden ~ 𝗥𝗘𝗙𝗜𝗟𝗟 90D", refill: false })).toBe(false);
    expect(isNoRefill({ name: "Hidden ~ 𝐍𝐎 𝗥𝗘𝗙𝗜𝗟𝗟", refill: false })).toBe(true);
    expect(isNoRefill({ name: "Hidden ~ NO REFILL", refill: true })).toBe(false);
    expect(isNoRefill({ name: "YouTube Madagascar | Refill Button: 365 Days", refill: true })).toBe(false);
  });
});

describe("owner's no-loss pricing requirement", () => {
  it("raises a loss-making 210 Ar / 100 Spotify price modestly above cost", () => {
    expect(lossSafePrice(210, 100, 0.5741, 4500, 20)).toBe(320);
  });
  it("preserves already profitable 250 Ar / 100 hidden reaction prices", () => {
    expect(lossSafePrice(250, 100, 0.2364, 4500, 20)).toBe(250);
  });
  it("uses the pack unit as a divisor, not as an order minimum", () => {
    expect(lossSafePrice(2500, 1000, 0.2364, 4500, 20)).toBe(2500);
  });
});