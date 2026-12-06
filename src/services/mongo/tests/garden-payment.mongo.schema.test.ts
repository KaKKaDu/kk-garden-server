import { describe, expect, it } from "@jest/globals";
import {
  GardenPaymentMongoSchema,
  parseGardenPayment,
} from "../../../schemas/models/garden-payment.mongo.schema.ts";
import { indexNames, validate } from "./mongo-test-helpers.ts";

const stored = {
  _id: "pay-1",
  recipientEmail: "friend@example.com",
  recipientUserId: null,
  isGift: true,
  paidByUserId: "u1",
  state: "paid",
  providerKind: "mock",
  providerReference: "ref-1",
  createdAt: new Date(),
  paidAt: new Date(),
  ownershipId: null,
};

describe("garden payment Mongo schema", () => {
  it("accepts a payment", () => {
    expect(validate(GardenPaymentMongoSchema, stored)).toEqual([]);
  });

  it("rejects an unknown state", () => {
    expect(
      validate(GardenPaymentMongoSchema, { ...stored, state: "lost" }),
    ).toEqual(["state"]);
  });

  it("allows only one paid garden per email address", () => {
    const index = GardenPaymentMongoSchema.indexes().find(
      ([, options]) =>
        options.name === "garden_payment_paid_recipient_email_unique",
    );

    expect(index?.[1].unique).toBe(true);
    expect(index?.[1].partialFilterExpression).toEqual({ state: "paid" });
  });

  it("defines the five payment indexes", () => {
    expect(indexNames(GardenPaymentMongoSchema)).toEqual([
      "garden_payment_paid_recipient_email_unique",
      "garden_payment_paid_recipient_user_unique",
      "garden_payment_pending_self_unique",
      "garden_payment_pending_gift_unique",
      "garden_payment_gift_history_by_payer",
    ]);
  });

  it("parses with the shared schema and fills in the invitation status", () => {
    expect(parseGardenPayment(stored).invitationEmailStatus).toBe("not_sent");
  });
});
