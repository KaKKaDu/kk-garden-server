import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { OwnershipService } from "../ownership.service.ts";
import { fail, ok, ownership } from "./ownership-fixtures.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const createService = () => {
  const repository = {
    getByUserId: jest.fn<AnyFn>(async () => fail()),
    hasOwnershipForUser: jest.fn<AnyFn>(async () => ok({ exists: false })),
    getBySignatureId: jest.fn<AnyFn>(async () => fail()),
    create: jest.fn<AnyFn>(async (payload) => ok(payload)),
  };
  const users = { getById: jest.fn<AnyFn>(async () => ok({ _id: "user-1" })) };
  const signatures = {
    getById: jest.fn<AnyFn>(async () => ok({ _id: "signature-1" })),
  };
  const crypto = {
    createProofSignature: jest.fn<(payload: unknown) => object>(() =>
      ok("proof"),
    ),
  };
  const service = new OwnershipService(
    repository as never,
    users as never,
    signatures as never,
    crypto as never,
  );
  return { service, repository, users, signatures, crypto };
};
const errorOf = (result: { success: boolean; errors?: unknown[] }) =>
  result.success ? null : result.errors?.[0];
const session = { id: "session" } as never;

describe("OwnershipService", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("passes lookups and creates to the repository with the session", async () => {
    const { service, repository } = createService();

    await service.getByUserId("user-1", session);
    await service.hasOwnershipForUser.direct("user-1");
    await service.getBySignatureId("signature-1", session);
    await service.create(ownership, session);

    expect(repository.getByUserId).toHaveBeenCalledWith("user-1", session);
    expect(repository.hasOwnershipForUser).toHaveBeenCalledWith("user-1", null);
    expect(repository.getBySignatureId).toHaveBeenCalledWith(
      "signature-1",
      session,
    );
    expect(repository.create).toHaveBeenCalledWith(ownership, session);
  });

  it("assigns a garden with a signed ownership proof", async () => {
    const { service, repository, crypto } = createService();

    const result = await service.assign("user-1", "signature-1", session);

    expect(crypto.createProofSignature.mock.calls[0][0]).toMatchObject({
      userId: "user-1",
      signatureId: "signature-1",
      ownershipProof: "",
    });
    expect(repository.create.mock.calls[0]).toEqual([
      expect.objectContaining({
        _id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        ownershipProof: "proof",
        assignedAt: expect.any(Date),
      }),
      session,
    ]);
    expect(result.success).toBe(true);
  });

  it("refuses a second garden for the same account with 409", async () => {
    const { service, repository } = createService();
    repository.getByUserId.mockResolvedValue(ok(ownership));

    const result = await service.assign.direct("user-1", "signature-2");

    expect(errorOf(result)).toMatchObject({
      status: 409,
      message: "This account already has an assigned garden",
    });
  });

  it("refuses a garden that already has an owner with 409", async () => {
    const { service, repository } = createService();
    repository.getBySignatureId.mockResolvedValue(ok(ownership));

    const result = await service.assign.direct("user-2", "signature-1");

    expect(errorOf(result)).toMatchObject({
      status: 409,
      message: "This garden already has an owner",
    });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("fails for an unknown user or signature", async () => {
    const noUser = createService();
    noUser.users.getById.mockResolvedValue(fail());
    const noSignature = createService();
    noSignature.signatures.getById.mockResolvedValue(fail());

    expect(
      errorOf(await noUser.service.assign.direct("user-9", "signature-1")),
    ).toMatchObject({ message: "User with id user-9 was not found" });
    expect(
      errorOf(await noSignature.service.assign.direct("user-1", "sig-9")),
    ).toMatchObject({ message: "Signature with id sig-9 was not found" });
  });

  it("does not save an ownership without a proof", async () => {
    const { service, repository, crypto } = createService();
    crypto.createProofSignature.mockReturnValue(fail());

    const result = await service.assign.direct("user-1", "signature-1");

    expect(errorOf(result)).toMatchObject({
      message: "Failed to create ownership proof",
    });
    expect(repository.create).not.toHaveBeenCalled();
  });
});
