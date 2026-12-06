import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Mongoose } from "mongoose";
import type { MongoRepository } from "@/services/mongo/mongo.repository.ts";
import { MongoService } from "@/services/mongo/mongo.service.ts";
import { VisualisationRepository } from "@/services/crud/visualisation/visualisation.repository.ts";
import { visualisation } from "./visualisation-fixtures.ts";

type Query = {
  select: jest.Mock;
  session: jest.Mock;
  exec: () => Promise<unknown>;
};
const query = (raw: object | null): Query => {
  const chain = {
    select: jest.fn(),
    session: jest.fn(),
    exec: async () => (raw ? { toObject: () => raw } : null),
  };
  chain.select.mockReturnValue(chain);
  return chain;
};

const save = jest.fn<(options?: object) => Promise<unknown>>();
class VisualisationDto {
  save = save;
  static findById = jest.fn<(id: string) => Query>();
}
const deleteMany = jest.fn<
  (filter: object, options: object) => Promise<unknown>
>(async () => ({}));
const collection = jest.fn((name: string) => ({ name, deleteMany }));
const log = jest.spyOn(console, "error");

const repository = new VisualisationRepository(
  new MongoService({
    getConnection: async () => ({
      success: true,
      data: {
        models: { VisualisationDto },
        connection: { db: { collection } },
      } as unknown as Mongoose,
    }),
  } as unknown as MongoRepository),
);
const session = { id: "session" } as never;

describe("VisualisationRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    log.mockImplementation(() => undefined);
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("reads a garden by id inside the session", async () => {
    const found = query(visualisation);
    VisualisationDto.findById.mockReturnValue(found);

    const result = await repository.getById("v-1", true, session);

    expect(found.session).toHaveBeenCalledWith(session);
    expect(result.data).toEqual(visualisation);
  });

  it("fails for a missing garden and can stay quiet about it", async () => {
    VisualisationDto.findById.mockReturnValue(query(null));

    const result = await repository.getById.direct("v-9", false);

    expect(result.success ? null : result.errors[0].message).toBe(
      "VisualisationDto with id v-9 was not found",
    );
    expect(log).not.toHaveBeenCalled();
  });

  it("checks whether a garden exists by reading only its id", async () => {
    const found = query({ _id: "v-1" });
    VisualisationDto.findById.mockReturnValueOnce(found);
    VisualisationDto.findById.mockReturnValueOnce(query(null));

    const exists = await repository.existsById.direct("v-1");
    const missing = await repository.existsById.direct("v-2");

    expect(found.select).toHaveBeenCalledWith({ _id: 1 });
    expect(exists.data).toEqual({ exists: true });
    expect(missing.data).toEqual({ exists: false });
  });

  it("creates a garden with or without a session", async () => {
    save.mockResolvedValue({ toObject: () => visualisation });

    await repository.create(visualisation, session);
    const result = await repository.create.direct(visualisation);

    expect(save).toHaveBeenNthCalledWith(1, { session });
    expect(save).toHaveBeenNthCalledWith(2);
    expect(result.data).toEqual(visualisation);
  });

  it("refuses to create a garden with invalid data", async () => {
    const result = await repository.create.direct({
      ...visualisation,
      data: { tiles: [] } as never,
    });

    expect(result.success).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it("deletes gardens by id in the visualisations collection", async () => {
    await repository.deleteByIds(["v-1"], session);

    expect(collection).toHaveBeenCalledWith("visualisations");
    expect(deleteMany).toHaveBeenCalledWith(
      { _id: { $in: ["v-1"] } },
      { session },
    );
  });
});
