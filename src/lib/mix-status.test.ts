import { describe, expect, it } from "vitest";
import { combineMixStatus, mixPartQuantities } from "./mix-status";

describe("combineMixStatus", () => {
  it("stays in progress while one part is still running", () => {
    expect(combineMixStatus([{ status: "done", quantity: 500 }, { status: "processing", quantity: 500 }]).status).toBe("processing");
  });
  it("is done only when every part is completed", () => {
    expect(combineMixStatus([{ status: "done", quantity: 500 }, { status: "done", quantity: 500 }])).toEqual({ status: "done", rejectedShare: 0 });
  });
  it("refunds the share of a canceled part", () => {
    expect(combineMixStatus([{ status: "done", quantity: 500 }, { status: "rejected", quantity: 500 }])).toEqual({ status: "done", rejectedShare: 0.5 });
  });
  it("is rejected when all parts are canceled", () => {
    expect(combineMixStatus([{ status: "rejected", quantity: 1 }, { status: "rejected", quantity: 1 }]).status).toBe("rejected");
  });
  it("splits quantities like the sender", () => {
    expect(mixPartQuantities(1000, 2)).toEqual([500, 500]);
    expect(mixPartQuantities(215, 3)).toEqual([73, 71, 71]);
  });
});
