import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";
import type { GardenPayment, Nullable } from "@kk-garden/shared/types";
import { MongoServerError } from "mongodb";
import type { ClientSession, Model, Mongoose } from "mongoose";
import {
  GardenPaymentMongoSchema,
  parseGardenPayment,
} from "@/schemas/models/index.ts";
import type { MongoService } from "@/services/mongo/mongo.service.ts";
import { transactional, type DocumentLike } from "@/types/mongo.types.ts";
import { Variables } from "@lib/variables/variables.ts";
import type { MockPaymentConfirmation } from "@/services/crud/garden-payment/types.ts";
import type { GardenPaymentDeletionResult } from "@/services/crud/garden-payment/types.ts";

const paymentVariables = Variables.of({
  "model-name": "GardenPayment",
  "collection-name": "garden_payments",
} as const);

export class GardenPaymentRepository {
  constructor(private readonly mongoService: MongoService) {}

  private getModel(db: Mongoose): Model<GardenPayment> {
    const existing: Nullable<Model<GardenPayment>> = db.models[
      paymentVariables.get("model-name")
    ] as Nullable<Model<GardenPayment>>;
    return (
      existing ??
      db.model<GardenPayment>(
        paymentVariables.get("model-name"),
        GardenPaymentMongoSchema,
        paymentVariables.get("collection-name"),
      )
    );
  }

  private toGardenPayment(document: DocumentLike): GardenPayment {
    const raw = document.toObject({
      flattenMaps: true,
    }) as Omit<GardenPayment, "_id"> & { _id?: unknown };
    return parseGardenPayment({ ...raw, _id: String(raw._id) });
  }

  initialize(): Promise<SuccessDataAny<{ ready: true }>> {
    return this.mongoService.execute(
      async (db: Mongoose): Promise<{ ready: true }> => {
        await this.getModel(db).init();
        return { ready: true };
      },
      "GardenPaymentRepository.initialize",
    );
  }

  create = transactional(
    async (
      payment: GardenPayment,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<GardenPayment>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<GardenPayment> => {
          const model: Model<GardenPayment> = this.getModel(db);
          try {
            const document: DocumentLike = await new model(
              parseGardenPayment(payment),
            ).save(session ? { session } : undefined);
            return this.toGardenPayment(document);
          } catch (error: unknown) {
            if (error instanceof MongoServerError && error.code === 11000) {
              throw new AppError({
                status: 409,
                message: "A conflicting payment entitlement already exists",
              });
            }
            throw error;
          }
        },
        "GardenPaymentRepository.create",
      );
    },
  );

  getByIdForActor = transactional(
    async (
      paymentId: string,
      actorId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<GardenPayment>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<GardenPayment> => {
          const query = this.getModel(db).findOne({
            _id: paymentId,
            $or: [{ paidByUserId: actorId }, { recipientUserId: actorId }],
          });
          if (session) query.session(session);
          const document: Nullable<DocumentLike> = await query.exec();
          if (!document) {
            throw new AppError({
              status: 404,
              message: "Payment not found",
            });
          }
          return this.toGardenPayment(document);
        },
        "GardenPaymentRepository.getByIdForActor",
      );
    },
  );

  getByIdForPayer = transactional(
    async (
      paymentId: string,
      payerId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<GardenPayment>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<GardenPayment> => {
          const query = this.getModel(db).findOne({
            _id: paymentId,
            paidByUserId: payerId,
          });
          if (session) query.session(session);
          const document: Nullable<DocumentLike> = await query.exec();
          if (!document) {
            throw new AppError({
              status: 404,
              message: "Payment not found",
            });
          }
          return this.toGardenPayment(document);
        },
        "GardenPaymentRepository.getByIdForPayer",
      );
    },
  );

  listGiftHistoryForPayer = transactional(
    async (
      payerId: string,
      page: number,
      pageSize: number,
      session: Nullable<ClientSession>,
    ): Promise<
      SuccessDataAny<{ items: GardenPayment[]; hasNextPage: boolean }>
    > => {
      return this.mongoService.execute(
        async (
          db: Mongoose,
        ): Promise<{ items: GardenPayment[]; hasNextPage: boolean }> => {
          const query = this.getModel(db)
            .find({ paidByUserId: payerId, isGift: true })
            .sort({ createdAt: -1, _id: -1 })
            .skip((page - 1) * pageSize)
            .limit(pageSize + 1);
          if (session) query.session(session);
          const documents: DocumentLike[] = await query.exec();
          return {
            items: documents
              .slice(0, pageSize)
              .map((document) => this.toGardenPayment(document)),
            hasNextPage: documents.length > pageSize,
          };
        },
        "GardenPaymentRepository.listGiftHistoryForPayer",
      );
    },
  );

  findCurrentForRecipient = transactional(
    async (
      recipientUserId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ payment: Nullable<GardenPayment> }>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<{ payment: Nullable<GardenPayment> }> => {
          const query = this.getModel(db)
            .findOne({
              recipientUserId,
              state: { $in: ["pending", "paid"] },
            })
            .sort({ createdAt: -1 });
          if (session) query.session(session);
          const document: Nullable<DocumentLike> = await query.exec();
          return {
            payment: document ? this.toGardenPayment(document) : null,
          };
        },
        "GardenPaymentRepository.findCurrentForRecipient",
      );
    },
  );

  findPaidForRecipient = transactional(
    async (
      recipientEmail: string,
      recipientUserId: Nullable<string>,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ payment: Nullable<GardenPayment> }>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<{ payment: Nullable<GardenPayment> }> => {
          const filter = recipientUserId
            ? {
                state: "paid" as const,
                $or: [{ recipientEmail }, { recipientUserId }],
              }
            : { state: "paid" as const, recipientEmail };
          const query = this.getModel(db).findOne(filter);
          if (session) query.session(session);
          const document: Nullable<DocumentLike> = await query.exec();
          return {
            payment: document ? this.toGardenPayment(document) : null,
          };
        },
        "GardenPaymentRepository.findPaidForRecipient",
      );
    },
  );

  findEligibleForAssignment = transactional(
    async (
      recipientUserId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ payment: Nullable<GardenPayment> }>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<{ payment: Nullable<GardenPayment> }> => {
          const query = this.getModel(db).findOne({
            recipientUserId,
            state: "paid",
            ownershipId: null,
          });
          if (session) query.session(session);
          const document: Nullable<DocumentLike> = await query.exec();
          return {
            payment: document ? this.toGardenPayment(document) : null,
          };
        },
        "GardenPaymentRepository.findEligibleForAssignment",
      );
    },
  );

  linkOwnership = transactional(
    async (
      paymentId: string,
      recipientUserId: string,
      ownershipId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ payment: Nullable<GardenPayment> }>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<{ payment: Nullable<GardenPayment> }> => {
          if (!session) {
            throw new AppError({
              status: 500,
              message: "Payment assignment requires a Mongo transaction",
            });
          }
          const document: Nullable<DocumentLike> = await this.getModel(db)
            .findOneAndUpdate(
              {
                _id: paymentId,
                recipientUserId,
                state: "paid",
                ownershipId: null,
              },
              { $set: { ownershipId } },
              { session, returnDocument: "after", runValidators: true },
            )
            .exec();
          return {
            payment: document ? this.toGardenPayment(document) : null,
          };
        },
        "GardenPaymentRepository.linkOwnership",
      );
    },
  );

  updateInvitationEmailStatus = transactional(
    async (
      paymentId: string,
      payerId: string,
      status: "sent" | "failed",
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ payment: Nullable<GardenPayment> }>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<{ payment: Nullable<GardenPayment> }> => {
          const model: Model<GardenPayment> = this.getModel(db);
          const options = {
            returnDocument: "after" as const,
            runValidators: true,
            ...(session ? { session } : {}),
          };
          const document: Nullable<DocumentLike> =
            status === "failed"
              ? await model
                  .findOneAndUpdate(
                    {
                      _id: paymentId,
                      paidByUserId: payerId,
                      isGift: true,
                      state: "paid",
                      invitationEmailStatus: { $ne: "sent" },
                    },
                    { $set: { invitationEmailStatus: status } },
                    options,
                  )
                  .exec()
              : await model
                  .findOneAndUpdate(
                    {
                      _id: paymentId,
                      paidByUserId: payerId,
                      isGift: true,
                      state: "paid",
                    },
                    { $set: { invitationEmailStatus: status } },
                    options,
                  )
                  .exec();
          return {
            payment: document ? this.toGardenPayment(document) : null,
          };
        },
        "GardenPaymentRepository.updateInvitationEmailStatus",
      );
    },
  );

  findPendingSelfPayment = transactional(
    async (
      payerId: string,
      recipientEmail: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ payment: Nullable<GardenPayment> }>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<{ payment: Nullable<GardenPayment> }> => {
          const query = this.getModel(db).findOne({
            paidByUserId: payerId,
            recipientEmail,
            isGift: false,
            state: "pending",
          });
          if (session) query.session(session);
          const document: Nullable<DocumentLike> = await query.exec();
          return {
            payment: document ? this.toGardenPayment(document) : null,
          };
        },
        "GardenPaymentRepository.findPendingSelfPayment",
      );
    },
  );

  findPendingGiftPayment = transactional(
    async (
      payerId: string,
      recipientEmail: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ payment: Nullable<GardenPayment> }>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<{ payment: Nullable<GardenPayment> }> => {
          const query = this.getModel(db).findOne({
            paidByUserId: payerId,
            recipientEmail,
            isGift: true,
            state: "pending",
          });
          if (session) query.session(session);
          const document: Nullable<DocumentLike> = await query.exec();
          return {
            payment: document ? this.toGardenPayment(document) : null,
          };
        },
        "GardenPaymentRepository.findPendingGiftPayment",
      );
    },
  );

  hasUnlinkedRecipientByEmail = transactional(
    async (
      recipientEmail: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ exists: boolean }>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<{ exists: boolean }> => {
          const query = this.getModel(db).exists({
            recipientEmail,
            recipientUserId: null,
          });
          if (session) query.session(session);
          return { exists: (await query.exec()) !== null };
        },
        "GardenPaymentRepository.hasUnlinkedRecipientByEmail",
      );
    },
  );

  linkUnlinkedRecipient = transactional(
    async (
      recipientEmail: string,
      recipientUserId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ linkedCount: number }>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<{ linkedCount: number }> => {
          if (!session) {
            throw new AppError({
              status: 500,
              message: "Payment account linking requires a Mongo transaction",
            });
          }
          try {
            const result = await this.getModel(db)
              .updateMany(
                {
                  recipientEmail,
                  recipientUserId: null,
                },
                { $set: { recipientUserId } },
                { session, runValidators: true },
              )
              .exec();
            return { linkedCount: result.modifiedCount };
          } catch (error: unknown) {
            if (error instanceof MongoServerError && error.code === 11000) {
              throw new AppError({
                status: 409,
                message: "This account already has a paid payment entitlement",
              });
            }
            throw error;
          }
        },
        "GardenPaymentRepository.linkUnlinkedRecipient",
      );
    },
  );

  deleteOrUnlinkForAccount = transactional(
    async (
      userId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<GardenPaymentDeletionResult>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<GardenPaymentDeletionResult> => {
          if (!session) {
            throw new AppError({
              status: 500,
              message: "Payment account deletion requires a Mongo transaction",
            });
          }
          const model: Model<GardenPayment> = this.getModel(db);
          const deleted = await model
            .deleteMany({
              isGift: false,
              $or: [{ paidByUserId: userId }, { recipientUserId: userId }],
            })
            .session(session)
            .exec();
          const unlinkedPayers = await model
            .updateMany(
              { isGift: true, paidByUserId: userId },
              { $set: { paidByUserId: null } },
              { session, runValidators: true },
            )
            .exec();
          const unlinkedRecipients = await model
            .updateMany(
              { isGift: true, recipientUserId: userId },
              { $set: { recipientUserId: null } },
              { session, runValidators: true },
            )
            .exec();
          return {
            deletedSelfPayments: deleted.deletedCount,
            unlinkedGiftPayerIds: unlinkedPayers.modifiedCount,
            unlinkedGiftRecipientIds: unlinkedRecipients.modifiedCount,
          };
        },
        "GardenPaymentRepository.deleteOrUnlinkForAccount",
      );
    },
  );

  confirmPendingMockPayment = transactional(
    async (
      paymentId: string,
      payerId: string,
      confirmation: MockPaymentConfirmation,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ payment: Nullable<GardenPayment> }>> => {
      return this.mongoService.execute(
        async (db: Mongoose): Promise<{ payment: Nullable<GardenPayment> }> => {
          const query = this.getModel(db).findOneAndUpdate(
            {
              _id: paymentId,
              paidByUserId: payerId,
              state: "pending",
              providerKind: "mock",
            },
            {
              $set: {
                state: "paid",
                providerReference: confirmation.providerReference,
                paidAt: confirmation.paidAt,
              },
            },
            { returnDocument: "after", runValidators: true },
          );
          if (session) query.session(session);
          let document: Nullable<DocumentLike>;
          try {
            document = await query.exec();
          } catch (error: unknown) {
            if (error instanceof MongoServerError && error.code === 11000) {
              throw new AppError({
                status: 409,
                message: "A paid entitlement already exists for this account",
              });
            }
            throw error;
          }
          return {
            payment: document ? this.toGardenPayment(document) : null,
          };
        },
        "GardenPaymentRepository.confirmPendingMockPayment",
      );
    },
  );
}
