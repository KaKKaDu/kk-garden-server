import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { MongoServerError } from "mongodb";
import type { Mongoose } from "mongoose";
import type { MongoRepository } from "@/services/mongo/mongo.repository.ts";
import { MongoService } from "@/services/mongo/mongo.service.ts";
import { GardenPaymentRepository } from "../garden-payment.repository.ts";
import { giftPayment, payment } from "./payment-fixtures.ts";

type Query = {
  sort: jest.Mock;
  skip: jest.Mock;
  limit: jest.Mock;
  session: jest.Mock;
  exec: () => Promise<unknown>;
};
const asDocument = (raw: object) => ({ toObject: () => raw });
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
  chain.session.mockReturnValue(chain);
  return chain;
};

const save = jest.fn<(options?: object) => Promise<unknown>>();
const created: unknown[] = [];
class GardenPayment {
  constructor(data: object) {
    created.push(data);
  }
  save = save;
  static findOne = jest.fn<(filter: object) => Query>();
  static find = jest.fn<(filter: object) => Query>();
  static findOneAndUpdate =
    jest.fn<(filter: object, update: object, options: object) => Query>();
  static updateMany =
    jest.fn<(filter: object, update: object, options: object) => Query>();
  static deleteMany = jest.fn<(filter: object) => Query>();
}

const repository = new GardenPaymentRepository(
  new MongoService({
    getConnection: async () => ({
      success: true,
      data: { models: { GardenPayment } } as unknown as Mongoose,
    }),
  } as unknown as MongoRepository),
);
const session = { id: "session" } as never;
const errorOf = (result: { success: boolean; errors?: unknown[] }) =>
  result.success ? null : result.errors?.[0];

describe("GardenPaymentRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    created.length = 0;
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("creates a payment inside the given session", async () => {
    save.mockResolvedValue(asDocument(payment()));

    const result = await repository.create(payment(), session);

    expect(created[0]).toEqual(payment());
    expect(save).toHaveBeenCalledWith({ session });
    expect(result).toEqual({ success: true, data: payment() });
  });

  it("maps a duplicate key on create to 409", async () => {
    const duplicate = new MongoServerError({ message: "duplicate" });
    duplicate.code = 11000;
    save.mockRejectedValue(duplicate);

    const result = await repository.create.direct(payment());

    expect(save).toHaveBeenCalledWith(undefined);
    expect(errorOf(result)).toMatchObject({
      status: 409,
      message: "A conflicting payment entitlement already exists",
    });
  });

  it("finds a payment for its payer or recipient, and 404 when missing", async () => {
    GardenPayment.findOne.mockReturnValueOnce(query(asDocument(payment())));
    GardenPayment.findOne.mockReturnValueOnce(query(null));

    const found = await repository.getByIdForActor.direct(
      "payment-1",
      "user-2",
    );
    const missing = await repository.getByIdForActor.direct(
      "payment-1",
      "user-9",
    );

    expect(GardenPayment.findOne.mock.calls[0][0]).toEqual({
      _id: "payment-1",
      $or: [{ paidByUserId: "user-2" }, { recipientUserId: "user-2" }],
    });
    expect(found.data).toEqual(payment());
    expect(errorOf(missing)).toMatchObject({
      status: 404,
      message: "Payment not found",
    });
  });

  it("pages gift history newest first, reading one extra row", async () => {
    const rows = [giftPayment(), giftPayment({ _id: "payment-2" })];
    const found = query(rows.map(asDocument));
    GardenPayment.find.mockReturnValue(found);

    const result = await repository.listGiftHistoryForPayer.direct(
      "user-1",
      3,
      1,
    );

    expect(GardenPayment.find).toHaveBeenCalledWith({
      paidByUserId: "user-1",
      isGift: true,
    });
    expect(found.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    expect(found.skip).toHaveBeenCalledWith(2);
    expect(found.limit).toHaveBeenCalledWith(2);
    expect(result.data).toEqual({ items: [giftPayment()], hasNextPage: true });
  });

  it("looks for a paid entitlement by email, and by account when known", async () => {
    GardenPayment.findOne.mockReturnValue(query(null));

    await repository.findPaidForRecipient.direct("rose@example.com", null);
    await repository.findPaidForRecipient.direct("rose@example.com", "user-2");

    expect(GardenPayment.findOne.mock.calls[0][0]).toEqual({
      state: "paid",
      recipientEmail: "rose@example.com",
    });
    expect(GardenPayment.findOne.mock.calls[1][0]).toEqual({
      state: "paid",
      $or: [
        { recipientEmail: "rose@example.com" },
        { recipientUserId: "user-2" },
      ],
    });
  });

  it("links an ownership only inside a transaction and only once", async () => {
    const withoutSession = await repository.linkOwnership.direct(
      "payment-1",
      "user-2",
      "ownership-1",
    );
    expect(errorOf(withoutSession)).toMatchObject({ status: 500 });

    GardenPayment.findOneAndUpdate.mockReturnValue(query(null));
    const result = await repository.linkOwnership(
      "payment-1",
      "user-2",
      "ownership-1",
      session,
    );

    const [filter, update, options] =
      GardenPayment.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({
      _id: "payment-1",
      recipientUserId: "user-2",
      state: "paid",
      ownershipId: null,
    });
    expect(update).toEqual({ $set: { ownershipId: "ownership-1" } });
    expect(options).toMatchObject({ session });
    expect(result.data).toEqual({ payment: null });
  });

  it("never overwrites a sent invitation with failed", async () => {
    GardenPayment.findOneAndUpdate.mockReturnValue(query(null));

    await repository.updateInvitationEmailStatus.direct(
      "payment-1",
      "user-1",
      "failed",
    );
    await repository.updateInvitationEmailStatus.direct(
      "payment-1",
      "user-1",
      "sent",
    );

    const failedFilter = GardenPayment.findOneAndUpdate.mock.calls[0][0];
    const sentFilter = GardenPayment.findOneAndUpdate.mock.calls[1][0];
    expect(failedFilter).toMatchObject({
      isGift: true,
      state: "paid",
      invitationEmailStatus: { $ne: "sent" },
    });
    expect(sentFilter).not.toHaveProperty("invitationEmailStatus");
  });

  it("deletes self payments and unlinks gifts of a deleted account", async () => {
    GardenPayment.deleteMany.mockReturnValue(query({ deletedCount: 2 }));
    GardenPayment.updateMany
      .mockReturnValueOnce(query({ modifiedCount: 3 }))
      .mockReturnValueOnce(query({ modifiedCount: 1 }))
      .mockReturnValueOnce(query({ modifiedCount: 4 }));

    const result = await repository.deleteOrUnlinkForAccount("user-1", session);
    const withoutSession =
      await repository.deleteOrUnlinkForAccount.direct("user-1");

    expect(GardenPayment.deleteMany).toHaveBeenCalledWith({
      isGift: false,
      $or: [{ paidByUserId: "user-1" }, { recipientUserId: "user-1" }],
    });
    expect(result.data).toEqual({
      deletedSelfPayments: 2,
      unlinkedGiftPayerIds: 3,
      deletedGiftGardens: 1,
      unlinkedGiftRecipientIds: 4,
    });
    expect(errorOf(withoutSession)).toMatchObject({ status: 500 });
  });
});
