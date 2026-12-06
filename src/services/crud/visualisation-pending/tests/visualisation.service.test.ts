import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const env: Record<string, string | null> = {
  VISUALISATION_HASH_SECRET: "test-hash-secret",
};
jest.unstable_mockModule("@/services/env/index.ts", () => ({
  getEnvService: () => ({ getRawEnvValue: (key: string) => env[key] ?? null }),
}));

const { VisualisationService } =
  await import("@/services/crud/visualisation/visualisation.service.ts");
const { drawData, otherDrawData, ok, visualisation } =
  await import("./visualisation-fixtures.ts");

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const transactional = () => {
  const fn = jest.fn<AnyFn>(async () => ok(visualisation));
  return Object.assign(fn, { direct: fn });
};
const createService = () => {
  const repository = {
    getById: transactional(),
    existsById: transactional(),
    create: transactional(),
  };
  return {
    service: new VisualisationService(repository as never),
    repository,
  };
};
const messageOf = (result: { success: boolean; errors?: Error[] }) =>
  result.success ? null : result.errors?.[0].message;

describe("VisualisationService", () => {
  beforeEach(() => {
    env.VISUALISATION_HASH_SECRET = "test-hash-secret";
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("makes a stable v2 hash id from the garden", () => {
    const { service } = createService();

    const first = service.resolveHashId(drawData);
    const second = service.resolveHashId(structuredClone(drawData));

    expect(first.data).toMatch(/^v2_[0-9a-f]{64}$/);
    expect(second.data).toBe(first.data);
    expect(service.resolveHashId(otherDrawData).data).not.toBe(first.data);
  });

  it("depends on the secret", () => {
    const { service } = createService();
    const withFirst = service.resolveHashId(drawData).data;
    env.VISUALISATION_HASH_SECRET = "another-secret";

    expect(service.resolveHashId(drawData).data).not.toBe(withFirst);
  });

  it("fails without a secret or with invalid garden data", () => {
    const { service } = createService();

    expect(service.resolveHashId({ nonsense: true } as never).success).toBe(
      false,
    );
    env.VISUALISATION_HASH_SECRET = null;
    expect(messageOf(service.resolveHashId(drawData))).toBe(
      "VISUALISATION_HASH_SECRET is not configured",
    );
  });

  it("verifies a hash id against its garden", () => {
    const { service } = createService();
    const hashId = service.resolveHashId(drawData).data!;

    expect(service.verify(hashId, drawData)).toEqual({ success: true });
    expect(messageOf(service.verify(hashId, otherDrawData))).toBe(
      "Hash id verification failed",
    );
  });

  it("refuses ids that are not version 2 hashes", () => {
    const { service } = createService();
    const hashId = service.resolveHashId(drawData).data!;

    for (const id of [hashId.slice(3), `v1_${hashId.slice(3)}`, `${hashId}0`]) {
      expect(messageOf(service.verify(id, drawData))).toBe(
        "Invalid version 2 visualisation hash ID",
      );
    }
  });

  it("passes reads and creates to the repository", async () => {
    const { service, repository } = createService();
    const session = { id: "session" } as never;

    await service.getById("v-1", false, session);
    await service.existsById.direct("v-1");
    await service.create(visualisation, session);

    expect(repository.getById).toHaveBeenCalledWith("v-1", false, session);
    expect(repository.existsById).toHaveBeenCalledWith("v-1", null);
    expect(repository.create).toHaveBeenCalledWith(visualisation, session);
  });
});
