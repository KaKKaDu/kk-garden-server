import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { MongoServerError } from "mongodb";
import type { Mongoose } from "mongoose";
import type { MongoRepository } from "@/services/mongo/mongo.repository.ts";
import { MongoService } from "@/services/mongo/mongo.service.ts";
import { GardenSharingRepository } from "../garden-sharing.repository.ts";
import { grant, request } from "./sharing-fixtures.ts";

type Query = {
  sort: jest.Mock;
  skip: jest.Mock;
  limit: jest.Mock;
  session: jest.Mock;
  exec: () => Promise<unknown>;
};
const query = (result: unknown): Query => {
  const chain = {
    sort: jest.fn(),
    skip: jest.fn(),
    limit: jest.fn(),
    session: jest.fn(),
    exec: async () => result,
  };
  chain.sort.mockReturnValue(chain);
  chain.skip.mockReturnValue(chain);
  chain.limit.mockReturnValue(chain);
  return chain;
};
const asDocument = (raw: object) => ({ toObject: () => raw });

const fakeModel = () => {
  const save = jest.fn<(options?: object) => Promise<unknown>>();
  class Model {
    save = save;
    static init = jest.fn(async () => undefined);
    static findById = jest.fn<(id: string) => Query>();
    static findOne = jest.fn<(filter: object) => Query>();
    static find = jest.fn<(filter: object) => Query>();
    static findOneAndDelete = jest.fn<(filter: object) => Query>();
    static deleteMany = jest.fn<(filter: object) => Query>();
  }
  return { Model, save };
};
const requests = fakeModel();
const grants = fakeModel();
const GardenShareRequest = requests.Model;
const GardenShareGrant = grants.Model;

const repository = new GardenSharingRepository(
  new MongoService({
    getConnection: async () => ({
      success: true,
      data: {
        models: { GardenShareRequest, GardenShareGrant },
      } as unknown as Mongoose,
    }),
  } as unknown as MongoRepository),
);
const session = { id: "session" } as never;
const errorOf = (result: { success: boolean; errors?: unknown[] }) =>
  result.success ? null : result.errors?.[0];

describe("GardenSharingRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("initializes both collections", async () => {
    const result = await repository.initialize();

    expect(GardenShareRequest.init).toHaveBeenCalled();
    expect(GardenShareGrant.init).toHaveBeenCalled();
    expect(result).toEqual({ success: true, data: { ready: true } });
  });

  it("creates a request and maps a duplicate pair to 409", async () => {
    requests.save.mockResolvedValueOnce(asDocument(request));
    const duplicate = new MongoServerError({ message: "duplicate" });
    duplicate.code = 11000;
    requests.save.mockRejectedValueOnce(duplicate);

    const created = await repository.createRequest(request, session);
    const second = await repository.createRequest.direct(request);

    expect(requests.save).toHaveBeenNthCalledWith(1, { session });
    expect(created.data).toEqual(request);
    expect(errorOf(second)).toMatchObject({
      status: 409,
      message: "A pending sharing request already exists",
    });
  });

  it("reads a request by id, and 404 when missing", async () => {
    GardenShareRequest.findById.mockReturnValueOnce(query(asDocument(request)));
    GardenShareRequest.findById.mockReturnValueOnce(query(null));

    const found = await repository.getRequestById.direct("request-1");
    const missing = await repository.getRequestById.direct("request-9");

    expect(found.data).toEqual(request);
    expect(errorOf(missing)).toMatchObject({ status: 404 });
  });

  it("lists incoming requests by owner and outgoing ones by requester", async () => {
    const found = query([asDocument(request)]);
    GardenShareRequest.find.mockReturnValue(found);

    const incoming = await repository.listRequests.direct(
      "user-1",
      "incoming",
      2,
      10,
    );
    await repository.listRequests.direct("user-2", "outgoing", 1, 10);

    expect(GardenShareRequest.find.mock.calls).toEqual([
      [{ ownerId: "user-1" }],
      [{ requesterId: "user-2" }],
    ]);
    expect(found.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    expect(found.skip).toHaveBeenCalledWith(10);
    expect(found.limit).toHaveBeenCalledWith(11);
    expect(incoming.data).toEqual({ items: [request], hasNextPage: false });
  });

  it("deletes a request only for the matching actor", async () => {
    GardenShareRequest.findOneAndDelete.mockReturnValueOnce(
      query(asDocument(request)),
    );
    GardenShareRequest.findOneAndDelete.mockReturnValueOnce(query(null));

    const deleted = await repository.deleteRequest.direct(
      "request-1",
      "user-1",
      "ownerId",
    );
    const other = await repository.deleteRequest.direct(
      "request-1",
      "user-3",
      "requesterId",
    );

    expect(GardenShareRequest.findOneAndDelete.mock.calls[1][0]).toEqual({
      _id: "request-1",
      requesterId: "user-3",
    });
    expect(deleted.data).toEqual({ deleted: true });
    expect(errorOf(other)).toMatchObject({ status: 404 });
  });

  it("lists incoming grants by viewer, and finds a grant by pair", async () => {
    const found = query([asDocument(grant), asDocument(grant)]);
    GardenShareGrant.find.mockReturnValue(found);
    GardenShareGrant.findOne.mockReturnValue(query(null));

    const page = await repository.listGrants.direct("user-2", "incoming", 1, 1);
    const pair = await repository.findGrantByPair.direct("user-3", "user-1");

    expect(GardenShareGrant.find).toHaveBeenCalledWith({ viewerId: "user-2" });
    expect(found.sort).toHaveBeenCalledWith({ grantedAt: -1, _id: -1 });
    expect(page.data).toEqual({ items: [grant], hasNextPage: true });
    expect(GardenShareGrant.findOne).toHaveBeenCalledWith({
      viewerId: "user-3",
      ownerId: "user-1",
    });
    expect(pair.data).toEqual({ grant: null });
  });

  it("revokes a grant only for its owner", async () => {
    GardenShareGrant.findOneAndDelete.mockReturnValue(query(null));

    const result = await repository.deleteGrantByOwner.direct(
      "grant-1",
      "user-9",
    );

    expect(GardenShareGrant.findOneAndDelete).toHaveBeenCalledWith({
      _id: "grant-1",
      ownerId: "user-9",
    });
    expect(errorOf(result)).toMatchObject({
      status: 404,
      message: "Garden access not found",
    });
  });

  it("deletes every request and grant of an account on both sides", async () => {
    const requestDelete = query({ deletedCount: 2 });
    GardenShareRequest.deleteMany.mockReturnValue(requestDelete);
    GardenShareGrant.deleteMany.mockReturnValue(query({ deletedCount: 3 }));

    const result = await repository.deleteForAccount("user-1", session);

    expect(GardenShareRequest.deleteMany).toHaveBeenCalledWith({
      $or: [{ requesterId: "user-1" }, { ownerId: "user-1" }],
    });
    expect(GardenShareGrant.deleteMany).toHaveBeenCalledWith({
      $or: [{ viewerId: "user-1" }, { ownerId: "user-1" }],
    });
    expect(requestDelete.session).toHaveBeenCalledWith(session);
    expect(result.data).toEqual({ deletedRequests: 2, deletedGrants: 3 });
  });
});
