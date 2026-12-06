import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { EnvService } from "@/services/env/env.service.ts";
import { CryptoRepository } from "../crypto.repository.ts";
import { keyEnv, otherKeys, testKeys } from "./crypto-keys.ts";

const normaliser = (payload: { text: string }) => ({
  success: true as const,
  data: payload.text,
});
const failing = () => ({ success: false as const, errors: [] });
const repository = (keys: Record<string, string | null>) =>
  new CryptoRepository(keyEnv(keys) as unknown as EnvService);
const both = {
  SIGNATURE_PRIVATE_KEY: testKeys.privateKey,
  SIGNATURE_PUBLIC_KEY: testKeys.publicKey,
};
const messageOf = (result: { success: boolean; errors?: Error[] }) =>
  result.success ? null : result.errors?.[0].message;

describe("CryptoRepository", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("signs a payload and verifies the signature with keys stored with \\n", () => {
    const repo = repository(both);

    const signed = repo.createProofSignature({ text: "garden" }, normaliser);
    const verified = repo.verifyProofSignature(
      { text: "garden" },
      normaliser,
      signed.data!,
    );

    expect(signed.success).toBe(true);
    expect(signed.data).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(verified).toEqual({ success: true });
  });

  it("refuses a signature for a changed payload", () => {
    const repo = repository(both);
    const signed = repo.createProofSignature({ text: "garden" }, normaliser);

    const result = repo.verifyProofSignature(
      { text: "garden2" },
      normaliser,
      signed.data!,
    );

    expect(messageOf(result)).toBe("Failed to verify signature");
  });

  it("refuses a signature made with another key", () => {
    const other = repository({
      SIGNATURE_PRIVATE_KEY: otherKeys.privateKey,
    }).createProofSignature({ text: "garden" }, normaliser);

    const result = repository(both).verifyProofSignature(
      { text: "garden" },
      normaliser,
      other.data!,
    );

    expect(result.success).toBe(false);
  });

  it("fails when the payload cannot be normalised", () => {
    const repo = repository(both);

    expect(messageOf(repo.createProofSignature({}, failing))).toBe(
      "Failed to normalise payload",
    );
    expect(messageOf(repo.verifyProofSignature({}, failing, "x"))).toBe(
      "Failed to normalise payload",
    );
  });

  it("fails without keys in the environment", () => {
    const repo = repository({});

    expect(
      messageOf(repo.createProofSignature({ text: "a" }, normaliser)),
    ).toBe("Failed to acquire private key");
    expect(
      messageOf(repo.verifyProofSignature({ text: "a" }, normaliser, "x")),
    ).toBe("Failed to acquire public key");
  });

  it("returns a failure for a broken key instead of throwing", () => {
    const repo = repository({ SIGNATURE_PRIVATE_KEY: "not a key" });

    expect(repo.createProofSignature({ text: "a" }, normaliser).success).toBe(
      false,
    );
  });

  it("reads each key from the environment only once", () => {
    const env = keyEnv(both);
    const read = jest.spyOn(env, "getFormattedEnvValue");
    const repo = new CryptoRepository(env as unknown as EnvService);

    repo.createProofSignature({ text: "a" }, normaliser);
    repo.createProofSignature({ text: "b" }, normaliser);

    expect(read).toHaveBeenCalledTimes(1);
  });

  it("refuses an empty normalised payload", () => {
    const empty = () => ({ success: true as const, data: "" });

    expect(messageOf(repository(both).createProofSignature({}, empty))).toBe(
      "Failed to normalise payload",
    );
  });
});
