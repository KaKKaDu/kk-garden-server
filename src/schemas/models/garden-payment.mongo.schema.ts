import {
  GardenPaymentInvitationStatusSchema,
  GardenPaymentSchema,
  GardenPaymentStateSchema,
} from "@kk-garden/shared/schemas";
import type { GardenPayment } from "@kk-garden/shared/types";
import { Schema } from "mongoose";

export const GardenPaymentMongoSchema = new Schema<GardenPayment>(
  {
    _id: { type: String, required: true },
    recipientEmail: { type: String, required: true },
    recipientUserId: { type: String, default: null },
    isGift: { type: Boolean, required: true },
    invitationEmailStatus: {
      type: String,
      enum: GardenPaymentInvitationStatusSchema.options,
    },
    paidByUserId: { type: String, default: null },
    state: {
      type: String,
      enum: GardenPaymentStateSchema.options,
      required: true,
    },
    providerKind: { type: String, required: true },
    providerReference: { type: String, default: null },
    createdAt: { type: Date, required: true },
    paidAt: { type: Date, default: null },
    ownershipId: { type: String, default: null },
  },
  { strict: "throw", minimize: false, versionKey: false },
);

GardenPaymentMongoSchema.index(
  { recipientEmail: 1 },
  {
    unique: true,
    name: "garden_payment_paid_recipient_email_unique",
    partialFilterExpression: { state: "paid" },
  },
);

GardenPaymentMongoSchema.index(
  { recipientUserId: 1 },
  {
    unique: true,
    name: "garden_payment_paid_recipient_user_unique",
    partialFilterExpression: {
      state: "paid",
      recipientUserId: { $type: "string" },
    },
  },
);

GardenPaymentMongoSchema.index(
  { paidByUserId: 1, recipientEmail: 1 },
  {
    unique: true,
    name: "garden_payment_pending_self_unique",
    partialFilterExpression: {
      state: "pending",
      isGift: false,
      paidByUserId: { $type: "string" },
    },
  },
);

GardenPaymentMongoSchema.index(
  { paidByUserId: 1, recipientEmail: 1 },
  {
    unique: true,
    name: "garden_payment_pending_gift_unique",
    partialFilterExpression: {
      state: "pending",
      isGift: true,
      paidByUserId: { $type: "string" },
    },
  },
);

GardenPaymentMongoSchema.index(
  { paidByUserId: 1, isGift: 1, createdAt: -1, _id: -1 },
  { name: "garden_payment_gift_history_by_payer" },
);

export const parseGardenPayment = (payload: unknown): GardenPayment =>
  GardenPaymentSchema.parse(payload);
