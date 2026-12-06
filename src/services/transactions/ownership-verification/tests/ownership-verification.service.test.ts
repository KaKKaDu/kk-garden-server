import { describe, expect, it, jest } from "@jest/globals";
import { OwnershipVerificationService } from "../ownership-verification.service.ts";
import { allVerified } from "./verification-fixtures.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const ok = (data?: unknown) => ({ success: true, data });
const fail = { success: false, errors: [new Error("failed")] };
const session = {
  withTransaction: async (callback: () => Promise<unknown>) => callback(),
  endSession: async () => undefined,
};
const ownership = {
  _id: "ownership-1",
  userId: "user-1",
  signatureId: "signature-1",
  ownershipProof: "ownership-proof",
};
const signature = {
  _id: "signature-1",
  visualisationId: "v-1",
  signatureProof: "signature-proof",
};
const visualisation = { _id: "v-1", data: { garden: true } };

const createService = () => {
  const mongo = {
    execute: async (callback: (db: unknown) => Promise<object>) => ({
      success: true,
      data: await callback({ startSession: async () => session }),
    }),
  };
  const deps = {
    ownerships: { getByUserId: jest.fn<AnyFn>(async () => ok(ownership)) },
    signatures: { getById: jest.fn<AnyFn>(async () => ok(signature)) },
    visualisations: {
      getById: jest.fn<AnyFn>(async () => ok(visualisation)),
      verify: jest.fn<(...args: unknown[]) => object>(() => ok()),
    },
    users: { getById: jest.fn<AnyFn>(async () => ok({ _id: "user-1" })) },
    ownershipCrypto: {
      verifyProofSignature: jest.fn<(...args: unknown[]) => object>(() => ok()),
    },
    signatureCrypto: {
      verifyProofSignature: jest.fn<(...args: unknown[]) => object>(() => ok()),
    },
  };
  const service = new OwnershipVerificationService(
    mongo as never,
    deps.ownerships as never,
    deps.signatures as never,
    deps.visualisations as never,
    deps.users as never,
    deps.ownershipCrypto as never,
    deps.signatureCrypto as never,
  );
  return { service, ...deps };
};

describe("OwnershipVerificationService", () => {
  it("passes all seven points for a sound garden", async () => {
    const { service, ownershipCrypto, signatureCrypto, visualisations } =
      createService();

    const result = await service.verifyOwnership("user-1");

    expect(result.data).toEqual(allVerified());
    expect(ownershipCrypto.verifyProofSignature).toHaveBeenCalledWith(
      ownership,
      "ownership-proof",
    );
    expect(signatureCrypto.verifyProofSignature).toHaveBeenCalledWith(
      signature,
      "signature-proof",
    );
    expect(visualisations.verify).toHaveBeenCalledWith("v-1", {
      garden: true,
    });
  });

  it("blocks every other point when the user is missing", async () => {
    const { service, users, ownerships } = createService();
    users.getById.mockResolvedValue(fail);

    const result = (await service.verifyOwnership("user-1")).data!;

    expect(result.userExists).toEqual({
      status: "failed",
      error: "User not found",
    });
    expect(result.visualisationVerified).toEqual({
      status: "blocked",
      error: "Blocked by userExists",
    });
    expect(ownerships.getByUserId).not.toHaveBeenCalled();
  });

  it("blocks the rest when the user has no ownership", async () => {
    const { service, ownerships } = createService();
    ownerships.getByUserId.mockResolvedValue(fail);

    const result = (await service.verifyOwnership("user-1")).data!;

    expect(result.userExists.status).toBe("success");
    expect(result.ownershipExists.status).toBe("failed");
    expect(result.ownershipProofVerified).toEqual({
      status: "blocked",
      error: "Blocked by ownershipExists",
    });
  });

  it("still checks the ownership proof when the signature is missing", async () => {
    const { service, signatures, ownershipCrypto, visualisations } =
      createService();
    signatures.getById.mockResolvedValue(fail);

    const result = (await service.verifyOwnership("user-1")).data!;

    expect(result.signatureExists.status).toBe("failed");
    expect(result.signatureProofVerified.error).toBe(
      "Blocked by signatureExists",
    );
    expect(result.visualisationVerified.error).toBe(
      "Blocked by visualisationExists",
    );
    expect(result.ownershipProofVerified.status).toBe("success");
    expect(ownershipCrypto.verifyProofSignature).toHaveBeenCalled();
    expect(visualisations.getById).not.toHaveBeenCalled();
  });

  it("marks failed proofs and a changed garden without stopping", async () => {
    const { service, ownershipCrypto, signatureCrypto, visualisations } =
      createService();
    ownershipCrypto.verifyProofSignature.mockReturnValue(fail);
    signatureCrypto.verifyProofSignature.mockReturnValue(fail);
    visualisations.verify.mockReturnValue(fail);

    const result = (await service.verifyOwnership("user-1")).data!;

    expect(result.ownershipProofVerified.status).toBe("failed");
    expect(result.signatureProofVerified.status).toBe("failed");
    expect(result.visualisationVerified.status).toBe("failed");
    expect(result.visualisationExists.status).toBe("success");
  });

  it("blocks the garden check when the garden is missing", async () => {
    const { service, visualisations } = createService();
    visualisations.getById.mockResolvedValue(fail);

    const result = (await service.verifyOwnership("user-1")).data!;

    expect(result.visualisationExists.status).toBe("failed");
    expect(result.visualisationVerified.status).toBe("blocked");
    expect(result.signatureProofVerified.status).toBe("success");
  });

  it("counts fully verified results and rounds the percentage", () => {
    const { service } = createService();
    const partial = allVerified();
    partial.userExists = { status: "failed", error: "x" };
    partial.ownershipExists = { status: "blocked", error: "y" };

    expect(service.isFullyVerified(allVerified())).toBe(true);
    expect(service.isFullyVerified(partial)).toBe(false);
    expect(service.getVerificationPercentage(allVerified())).toBe(100);
    expect(service.getVerificationPercentage(partial)).toBe(71);
  });
});
