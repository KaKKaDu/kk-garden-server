import { describe, expect, it, jest } from "@jest/globals";
import type { CryptoRepository } from "../crypto.repository.ts";
import { CryptoService } from "../crypto.service.ts";

const normaliser = () => ({ success: true as const, data: "text" });
const createRepository = () => ({
  createProofSignature: jest.fn((...args: unknown[]) => ({
    success: true,
    data: `proof:${args.length}`,
  })),
  verifyProofSignature: jest.fn((...args: unknown[]) => ({
    success: args.length === 3,
  })),
});

describe("CryptoService", () => {
  it("signs with its own normaliser", () => {
    const repo = createRepository();
    const service = new CryptoService(
      repo as unknown as CryptoRepository,
      normaliser,
    );

    const result = service.createProofSignature({ id: 1 });

    expect(repo.createProofSignature).toHaveBeenCalledWith(
      { id: 1 },
      normaliser,
    );
    expect(result).toEqual({ success: true, data: "proof:2" });
  });

  it("verifies with its own normaliser and the signature", () => {
    const repo = createRepository();
    const service = new CryptoService(
      repo as unknown as CryptoRepository,
      normaliser,
    );

    const result = service.verifyProofSignature({ id: 1 }, "proof");

    expect(repo.verifyProofSignature).toHaveBeenCalledWith(
      { id: 1 },
      normaliser,
      "proof",
    );
    expect(result).toEqual({ success: true });
  });

  it("passes a failed result on unchanged", () => {
    const repo = createRepository();
    const failure = { success: false, errors: [new Error("bad")] };
    repo.verifyProofSignature.mockReturnValue(failure as never);
    const service = new CryptoService(
      repo as unknown as CryptoRepository,
      normaliser,
    );

    expect(service.verifyProofSignature({ id: 1 }, "proof")).toBe(failure);
  });
});
