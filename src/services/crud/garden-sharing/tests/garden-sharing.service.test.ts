import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { GardenSharingService } from "../garden-sharing.service.ts";
import {
  card,
  fail,
  grant,
  lookupCode,
  ok,
  request,
} from "./sharing-fixtures.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const direct = (fn: jest.Mock<AnyFn>) => Object.assign(fn, { direct: fn });
const query = { direction: "incoming" as const, page: 1, pageSize: 50 };

const createService = () => {
  const repository = {
    initialize: jest.fn<AnyFn>(),
    findGrantByPair: direct(jest.fn<AnyFn>(async () => ok({ grant: null }))),
    findRequestByPair: direct(
      jest.fn<AnyFn>(async () => ok({ request: null })),
    ),
    listRequests: direct(
      jest.fn<AnyFn>(async () => ok({ items: [request], hasNextPage: false })),
    ),
    listGrants: direct(
      jest.fn<AnyFn>(async () => ok({ items: [grant], hasNextPage: true })),
    ),
    getGrantById: direct(jest.fn<AnyFn>(async () => ok(grant))),
  };
  const transactions = {
    createRequest: jest.fn<AnyFn>(async () => ok(request)),
    acceptRequest: jest.fn<AnyFn>(async () => ok(grant)),
    declineRequest: jest.fn<AnyFn>(async () => ok({ success: true })),
    cancelRequest: jest.fn<AnyFn>(async () => ok({ success: true })),
    revokeGrant: jest.fn<AnyFn>(async () => ok({ success: true })),
  };
  const lookup = {
    resolveUserIdByLookupCode: jest.fn<AnyFn>(async () =>
      ok({ userId: "user-1" }),
    ),
    getCardForUserId: jest.fn<AnyFn>(async () => ok(card)),
  };
  const profiles = {
    getGardenViewProfile: jest.fn<AnyFn>(async () =>
      ok({ ...card, accent: { effectiveHex: "#336633" } }),
    ),
  };
  const users = {
    getById: direct(jest.fn<AnyFn>(async () => ok({ status: "active" }))),
  };
  const tombstones = {
    assertNotDeletedAsNotFound: jest.fn<AnyFn>(async () => undefined),
  };
  const ownerships = {
    getByUserId: direct(
      jest.fn<AnyFn>(async () => ok({ signatureId: "signature-1" })),
    ),
  };
  const signatures = {
    getById: direct(jest.fn<AnyFn>(async () => ok({ visualisationId: "v-1" }))),
  };
  const visualisations = {
    getById: direct(jest.fn<AnyFn>(async () => ok({ _id: "v-1", data: {} }))),
  };
  const service = new GardenSharingService(
    repository as never,
    transactions as never,
    lookup as never,
    profiles as never,
    users as never,
    tombstones as never,
    ownerships as never,
    signatures as never,
    visualisations as never,
  );
  return {
    service,
    repository,
    transactions,
    lookup,
    users,
    visualisations,
  };
};
const errorOf = (result: { success: boolean; errors?: unknown[] }) =>
  result.success ? null : result.errors?.[0];

describe("GardenSharingService", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("looks up a profile card with the relationship flags", async () => {
    const { service, repository } = createService();
    repository.findGrantByPair
      .mockResolvedValueOnce(ok({ grant }))
      .mockResolvedValueOnce(ok({ grant: null }));
    repository.findRequestByPair.mockResolvedValue(ok({ request }));

    const result = await service.lookupProfileCard("user-2", lookupCode);

    expect(repository.findGrantByPair.mock.calls).toEqual([
      ["user-1", "user-2"],
      ["user-2", "user-1"],
    ]);
    expect(result.data).toEqual({
      ...card,
      targetHasAccessToRequesterGarden: true,
      requesterHasAccessToTargetGarden: false,
      requesterHasPendingRequestToTarget: true,
    });
  });

  it("refuses sharing for inactive accounts with 403", async () => {
    const { service, users, lookup } = createService();
    users.getById.mockResolvedValue(ok({ status: "pending_deletion" }));

    const result = await service.lookupProfileCard("user-2", lookupCode);

    expect(errorOf(result)).toMatchObject({
      status: 403,
      message: "Only active accounts can manage garden sharing",
    });
    expect(lookup.resolveUserIdByLookupCode).not.toHaveBeenCalled();
  });

  it("creates a request for the owner behind the lookup code", async () => {
    const { service, transactions } = createService();

    const result = await service.createRequest("user-2", lookupCode);

    expect(transactions.createRequest).toHaveBeenCalledWith("user-2", "user-1");
    expect(result.data).toEqual({ requestId: "request-1" });
  });

  it("lists incoming requests by requester and skips peers without a card", async () => {
    const { service, repository, lookup } = createService();
    repository.listRequests.mockResolvedValue(
      ok({
        items: [
          request,
          { ...request, _id: "request-2", requesterId: "user-3" },
        ],
        hasNextPage: false,
      }),
    );
    lookup.getCardForUserId
      .mockResolvedValueOnce(ok(card))
      .mockResolvedValueOnce(
        fail(new AppError({ status: 404, message: "No card" })),
      );

    const result = await service.listRequests("user-1", query);

    expect(lookup.getCardForUserId.mock.calls).toEqual([
      ["user-2"],
      ["user-3"],
    ]);
    expect(result.data).toEqual({
      items: [
        {
          id: "request-1",
          displayName: "Rose Gardener",
          avatar: null,
          createdAt: request.createdAt,
        },
      ],
      page: 1,
      pageSize: 50,
      hasNextPage: false,
    });
  });

  it("lists outgoing grants by viewer and fails when a card is unavailable", async () => {
    const { service, lookup } = createService();

    const listed = await service.listGrants("user-1", {
      ...query,
      direction: "outgoing",
    });
    lookup.getCardForUserId.mockResolvedValue(
      fail(new AppError({ status: 502, message: "Storage down" })),
    );
    const broken = await service.listGrants("user-1", query);

    expect(lookup.getCardForUserId).toHaveBeenNthCalledWith(1, "user-2");
    expect(listed.data?.hasNextPage).toBe(true);
    expect(errorOf(broken)).toMatchObject({ status: 502 });
  });

  it("passes accept, decline, cancel and revoke to the transactions", async () => {
    const { service, transactions } = createService();

    expect((await service.acceptRequest("user-1", "request-1")).data).toEqual({
      success: true,
    });
    await service.declineRequest("user-1", "request-1");
    await service.cancelRequest("user-2", "request-1");
    await service.revokeGrant("user-1", "grant-1");

    expect(transactions.acceptRequest).toHaveBeenCalledWith(
      "user-1",
      "request-1",
    );
    expect(transactions.cancelRequest).toHaveBeenCalledWith(
      "user-2",
      "request-1",
    );
    expect(transactions.revokeGrant).toHaveBeenCalledWith("user-1", "grant-1");
  });

  it("shows a shared garden only to its viewer, else 404", async () => {
    const { service, repository, visualisations } = createService();
    repository.findGrantByPair.mockResolvedValue(ok({ grant }));

    const viewer = await service.getGardenForViewer("user-2", "grant-1");
    const stranger = await service.getGardenForViewer("user-3", "grant-1");

    expect(visualisations.getById).toHaveBeenCalledWith("v-1", false);
    expect(viewer.data).toMatchObject({
      garden: { _id: "v-1" },
      profile: { displayName: "Rose Gardener" },
    });
    expect(errorOf(stranger)).toMatchObject({
      status: 404,
      message: "Garden not found",
    });
  });

  it("hides a garden whose owner is inactive or whose grant is gone (404)", async () => {
    const inactive = createService();
    inactive.users.getById
      .mockResolvedValueOnce(ok({ status: "active" }))
      .mockResolvedValueOnce(ok({ status: "suspended" }));
    const revoked = createService();
    revoked.repository.findGrantByPair.mockResolvedValue(ok({ grant: null }));

    const first = await inactive.service.authorize("user-2", "user-1");
    const second = await revoked.service.authorize("user-2", "user-1");

    expect(errorOf(first)).toMatchObject({ status: 404 });
    expect(errorOf(second)).toMatchObject({ status: 404 });
  });
});
