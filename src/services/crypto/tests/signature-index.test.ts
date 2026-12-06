import { describe, expect, it } from "@jest/globals";

const { getSignatureService } =
  await import("@/services/crud/signature/index.ts");
const { SignatureService } =
  await import("@/services/crud/signature/signature.service.ts");

describe("getSignatureService", () => {
  it("returns a SignatureService", () => {
    expect(getSignatureService()).toBeInstanceOf(SignatureService);
  });

  it("returns the same instance every time", () => {
    expect(getSignatureService()).toBe(getSignatureService());
  });
});
