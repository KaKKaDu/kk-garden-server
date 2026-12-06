import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { SignatureService } from "@/services/crud/signature/signature.service.ts";
import { signature } from "./crypto-keys.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const ok = (data?: unknown) => ({ success: true, data });
const fail = { success: false, errors: [new Error("missing")] };

const createService = () => {
  const repository = {
    getById: jest.fn<AnyFn>(async () => ok(signature)),
    getByVisualisationId: jest.fn<AnyFn>(async () => fail),
    create: jest.fn<AnyFn>(async (payload) => ok(payload)),
  };
  const visualisations = {
    getById: jest.fn<AnyFn>(async () => ok({ data: { tile: [] } })),
    verify: jest.fn<AnyFn>(async () => ok()),
  };
  const crypto = {
    createProofSignature: jest.fn(() => ok("proof")),
  };
  const service = new SignatureService(
    repository as never,
    visualisations as never,
    crypto as never,
  );
  return { service, repository, visualisations, crypto };
};
const messageOf = (result: { success: boolean; errors?: Error[] }) =>
  result.success ? null : result.errors?.[0].message;

describe("SignatureService", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("passes reads and creates to the repository with the session", async () => {
    const { service, repository } = createService();
    const session = { id: "session" } as never;

    await service.getById("signature-1", session);
    await service.getByVisualisationId.direct("visualisation-1");
    await service.create(signature, session);

    expect(repository.getById).toHaveBeenCalledWith("signature-1", session);
    expect(repository.getByVisualisationId).toHaveBeenCalledWith(
      "visualisation-1",
      null,
    );
    expect(repository.create).toHaveBeenCalledWith(signature, session);
  });

  it("mints a signed signature for a verified garden", async () => {
    const { service, repository, visualisations, crypto } = createService();

    const result = await service.mint.direct("visualisation-1");

    expect(visualisations.getById).toHaveBeenCalledWith(
      "visualisation-1",
      false,
      null,
    );
    expect(visualisations.verify).toHaveBeenCalledWith("visualisation-1", {
      tile: [],
    });
    const draft = crypto.createProofSignature.mock.calls[0] as unknown[];
    expect(draft[0]).toMatchObject({
      visualisationId: "visualisation-1",
      signatureProof: "",
    });
    expect(repository.create.mock.calls[0][0]).toMatchObject({
      visualisationId: "visualisation-1",
      signatureProof: "proof",
    });
    expect(result.success).toBe(true);
  });

  it("gives each minted signature a UUID id and a ULID value", async () => {
    const { service } = createService();

    const result = await service.mint.direct("visualisation-1");

    expect(result.data?._id).toMatch(/^[0-9a-f-]{36}$/);
    expect(result.data?.value).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(result.data?.createdAt).toBeInstanceOf(Date);
  });

  it("refuses to mint a second signature for the same garden", async () => {
    const { service, repository, visualisations } = createService();
    repository.getByVisualisationId.mockResolvedValue(ok(signature));

    const result = await service.mint.direct("visualisation-1");

    expect(messageOf(result)).toBe(
      "Signature for visualisationId visualisation-1 already exists",
    );
    expect(visualisations.getById).not.toHaveBeenCalled();
  });

  it("refuses a missing or unverified garden", async () => {
    const missing = createService();
    missing.visualisations.getById.mockResolvedValue(fail);
    expect(messageOf(await missing.service.mint.direct("v-1"))).toBe(
      "Visualisation with id v-1 was not found",
    );

    const unverified = createService();
    unverified.visualisations.verify.mockResolvedValue(fail);
    expect(messageOf(await unverified.service.mint.direct("v-1"))).toBe(
      "Visualisation verification failed",
    );
    expect(unverified.repository.create).not.toHaveBeenCalled();
  });

  it("does not save a signature without a proof", async () => {
    const { service, repository, crypto } = createService();
    crypto.createProofSignature.mockReturnValue({ success: true, data: "" });

    const result = await service.mint.direct("visualisation-1");

    expect(messageOf(result)).toBe("Failed to create signature proof");
    expect(repository.create).not.toHaveBeenCalled();
  });
});
