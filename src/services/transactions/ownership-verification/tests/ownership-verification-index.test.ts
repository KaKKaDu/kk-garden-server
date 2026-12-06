import { describe, expect, it } from "@jest/globals";
import { getOwnershipVerificationService } from "../index.ts";
import { OwnershipVerificationService } from "../ownership-verification.service.ts";

describe("getOwnershipVerificationService", () => {
  it("returns an OwnershipVerificationService", () => {
    expect(getOwnershipVerificationService()).toBeInstanceOf(
      OwnershipVerificationService,
    );
  });

  it("returns the same instance every time", () => {
    expect(getOwnershipVerificationService()).toBe(
      getOwnershipVerificationService(),
    );
  });
});
