import { describe, expect, it } from "@jest/globals";
import { getOwnershipService } from "../index.ts";
import { OwnershipService } from "../ownership.service.ts";

describe("getOwnershipService", () => {
  it("returns an OwnershipService", () => {
    expect(getOwnershipService()).toBeInstanceOf(OwnershipService);
  });

  it("returns the same instance every time", () => {
    expect(getOwnershipService()).toBe(getOwnershipService());
  });
});
