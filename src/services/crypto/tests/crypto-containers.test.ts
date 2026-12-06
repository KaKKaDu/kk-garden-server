import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { keyEnv, ownership, signature, testKeys } from "./crypto-keys.ts";

jest.unstable_mockModule("@/services/env/index.ts", () => ({
  getEnvService: () =>
    keyEnv({
      SIGNATURE_PRIVATE_KEY: testKeys.privateKey,
      SIGNATURE_PUBLIC_KEY: testKeys.publicKey,
    }),
}));

const { getOwnershipCryptoService, getSignatureCryptoService } =
  await import("../index.ts");
const { cryptoRepositorySingleton } =
  await import("../containers/crypto.container.ts");
const { CryptoRepository } = await import("../crypto.repository.ts");

describe("crypto containers", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("share one crypto repository", () => {
    expect(cryptoRepositorySingleton).toBeInstanceOf(CryptoRepository);
    expect(getSignatureCryptoService()).toBe(getSignatureCryptoService());
    expect(getOwnershipCryptoService()).toBe(getOwnershipCryptoService());
  });

  it("sign a signature over its value, garden and time, not its id or proof", () => {
    const service = getSignatureCryptoService();
    const proof = service.createProofSignature(signature).data!;

    expect(
      service.verifyProofSignature(
        { ...signature, _id: "other", signatureProof: proof },
        proof,
      ).success,
    ).toBe(true);
    expect(
      service.verifyProofSignature(
        { ...signature, visualisationId: "visualisation-2" },
        proof,
      ).success,
    ).toBe(false);
  });

  it("treat the same moment written as a Date or a string alike", () => {
    const service = getSignatureCryptoService();
    const proof = service.createProofSignature(signature).data!;

    expect(
      service.verifyProofSignature(
        { ...signature, createdAt: new Date(signature.createdAt) },
        proof,
      ).success,
    ).toBe(true);
  });

  it("sign an ownership over its user, signature and time", () => {
    const service = getOwnershipCryptoService();
    const proof = service.createProofSignature(ownership).data!;

    expect(service.verifyProofSignature(ownership, proof).success).toBe(true);
    expect(
      service.verifyProofSignature({ ...ownership, userId: "user-2" }, proof)
        .success,
    ).toBe(false);
  });

  it("refuse payloads that do not match their schema", () => {
    expect(
      getOwnershipCryptoService().createProofSignature({
        ...ownership,
        userId: "",
      }).success,
    ).toBe(false);
    expect(
      getSignatureCryptoService().createProofSignature({
        ...signature,
        createdAt: 5 as never,
      }).success,
    ).toBe(false);
  });
});
