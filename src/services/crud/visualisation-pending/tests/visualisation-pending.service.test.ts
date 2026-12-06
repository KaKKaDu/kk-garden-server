import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { VisualisationPendingService } from "../visualisation-pending.service.ts";
import {
  drawData,
  fail,
  hashId,
  ok,
  pending,
  visualisation,
} from "./visualisation-fixtures.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const createService = () => {
  const repository = {
    initialize: jest.fn<AnyFn>(async () => ok({ ready: true })),
    consumeGenerationLimit: jest.fn<AnyFn>(async () => ok({ consumed: true })),
    create: jest.fn<AnyFn>(async (payload) => ok(payload)),
    existsByPendingIdAndVisualisationId: jest.fn<AnyFn>(async () =>
      ok({ exists: false }),
    ),
    getByPendingIdAndVisualisationId: jest.fn<AnyFn>(async () => ok(pending)),
    deleteByPendingId: jest.fn<AnyFn>(async () => ok([pending])),
  };
  const visualisations = {
    resolveHashId: jest.fn<(...args: unknown[]) => object>(() => ok(hashId)),
    verify: jest.fn<(...args: unknown[]) => object>(() => ok()),
    existsById: jest.fn<AnyFn>(async () => ok({ exists: false })),
    create: jest.fn<AnyFn>(async () => ok(visualisation)),
  };
  const service = new VisualisationPendingService(
    repository as never,
    visualisations as never,
  );
  return { service, repository, visualisations };
};
const errorOf = (result: { success: boolean; errors?: unknown[] }) =>
  result.success ? null : result.errors?.[0];
const session = { id: "session" } as never;

describe("VisualisationPendingService", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("passes setup, limits, creates and deletes to the repository", async () => {
    const { service, repository } = createService();

    await service.initialize();
    await service.consumeGenerationLimit("user-1");
    await service.deleteByPendingId("user-1", "pending-1", session);

    expect(repository.initialize).toHaveBeenCalled();
    expect(repository.consumeGenerationLimit).toHaveBeenCalledWith("user-1");
    expect(repository.deleteByPendingId).toHaveBeenCalledWith(
      "user-1",
      "pending-1",
      session,
    );
  });

  it("stores a new garden under its hash id", async () => {
    const { service, repository } = createService();

    const result = await service.createFromData(
      "user-1",
      "pending-1",
      drawData,
      session,
    );

    expect(repository.create.mock.calls[0]).toEqual([
      expect.objectContaining({
        _id: hashId,
        pendingId: "pending-1",
        ownerId: "user-1",
        data: drawData,
        createdAt: expect.any(Date),
      }),
      session,
    ]);
    expect(result.success).toBe(true);
  });

  it("refuses a garden already in the same selection, or one without a hash", async () => {
    const duplicate = createService();
    duplicate.repository.existsByPendingIdAndVisualisationId.mockResolvedValue(
      ok({ exists: true }),
    );
    const noHash = createService();
    noHash.visualisations.resolveHashId.mockReturnValue(fail());

    const first = await duplicate.service.createFromData.direct(
      "user-1",
      "pending-1",
      drawData,
    );
    const second = await noHash.service.createFromData.direct(
      "user-1",
      "pending-1",
      drawData,
    );

    expect(errorOf(first)).toMatchObject({
      message: `VisualisationPending with pendingId pending-1 and visualisationId ${hashId} already exists`,
    });
    expect(errorOf(second)).toMatchObject({
      message: "Failed to resolve hash id",
    });
    expect(duplicate.repository.create).not.toHaveBeenCalled();
  });

  it("turns the chosen garden into a saved one and clears the selection", async () => {
    const { service, repository, visualisations } = createService();

    const result = await service.persistByPendingIdAndVisualisationId(
      "user-1",
      "pending-1",
      hashId,
      session,
    );

    expect(visualisations.verify).toHaveBeenCalledWith(hashId, drawData);
    expect(visualisations.create).toHaveBeenCalledWith(
      { _id: hashId, data: drawData, createdAt: pending.createdAt },
      session,
    );
    expect(repository.deleteByPendingId).toHaveBeenCalledWith(
      "user-1",
      "pending-1",
      session,
    );
    expect(result).toEqual(ok(visualisation));
  });

  it("passes the 404 of a missing pending garden on", async () => {
    const { service, repository } = createService();
    const notFound = new AppError({ status: 404, message: "Not found" });
    repository.getByPendingIdAndVisualisationId.mockResolvedValue(
      fail(notFound),
    );

    const result = await service.persistByPendingIdAndVisualisationId.direct(
      "user-1",
      "pending-1",
      hashId,
    );

    expect(errorOf(result)).toMatchObject({ status: 404 });
  });

  it("refuses a garden whose hash does not match, or that is already saved", async () => {
    const changed = createService();
    changed.visualisations.verify.mockReturnValue(
      fail(new Error("Hash id verification failed")),
    );
    const saved = createService();
    saved.visualisations.existsById.mockResolvedValue(ok({ exists: true }));

    const first =
      await changed.service.persistByPendingIdAndVisualisationId.direct(
        "user-1",
        "pending-1",
        hashId,
      );
    const second =
      await saved.service.persistByPendingIdAndVisualisationId.direct(
        "user-1",
        "pending-1",
        hashId,
      );

    expect(errorOf(first)).toMatchObject({
      message: "Hash id verification failed",
    });
    expect(errorOf(second)).toMatchObject({ status: 409 });
    expect(saved.visualisations.create).not.toHaveBeenCalled();
  });

  it("fails when the selection cannot be cleared after saving", async () => {
    const { service, repository } = createService();
    repository.deleteByPendingId.mockResolvedValue(fail());

    const result = await service.persistByPendingIdAndVisualisationId.direct(
      "user-1",
      "pending-1",
      hashId,
    );

    expect(errorOf(result)).toMatchObject({
      message:
        "Failed to delete pending visualisations with pendingId pending-1",
    });
  });
});
