import { describe, expect, it } from "@jest/globals";
import { getOwnershipCreationService } from "@/services/transactions/ownership-creation/index.ts";
import { OwnershipCreationService } from "@/services/transactions/ownership-creation/ownership-creation.service.ts";

describe("getOwnershipCreationService", () => {
  it("returns an OwnershipCreationService", () => {
    expect(getOwnershipCreationService()).toBeInstanceOf(
      OwnershipCreationService,
    );
  });

  it("returns the same instance every time", () => {
    expect(getOwnershipCreationService()).toBe(getOwnershipCreationService());
  });
});
