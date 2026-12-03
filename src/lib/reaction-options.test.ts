import { expect, it } from "vitest";
import { reactionProviderId } from "./reaction-options";

it("never substitutes another reaction for unavailable Hidden types", () => {
  expect(reactionProviderId("angry", "Réactions Vazaha", true)).toBeNull();
  expect(reactionProviderId("care", "Réactions Vazaha", true)).toBeNull();
  expect(reactionProviderId("love", "Réactions Vazaha", true)).toBe("18608");
});