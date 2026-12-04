import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";
import type { GardenPayment, Nullable } from "@kk-garden/shared/types";
import type { ClientSession, QueryFilter, Model, Mongoose } from "mongoose";
import {
  GardenPaymentMongoSchema,
  parseGardenPayment,
} from "@/schemas/models/index.ts";
import type { MongoService } from "@/services/mongo/mongo.service.ts";
import { transactional, type DocumentLike } from "@/types/mongo.types.ts";
import { toConflictError } from "@/utils/to-conflict-error.ts";
import { Variables } from "@lib/variables/variables.ts";
import type {
  GardenPaymentDeletionResult,
  MockPaymentConfirmation,
} from "@/services/crud/garden-payment/types.ts";

const paymentVariables = Variables.of({
  "model-name": "GardenPayment",
  "collection-name": "garden_payments",
} as const);

export class GardenPaymentRepository {
  constructor(private readonly mongoService: MongoService) {}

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
            throw toConflictError(
              error,
              "A conflicting payment entitlement already exists",
            );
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
      return this.requirePayment(
        "GardenPaymentRepository.getByIdForActor",
        {
          _id: paymentId,
          $or: [{ paidByUserId: actorId }, { recipientUserId: actorId }],
        },
        session,
      );
    },
  );

  getByIdForPayer = transactional(
    async (
      paymentId: string,
      payerId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<GardenPayment>> => {
      return this.requirePayment(
        "GardenPaymentRepository.getByIdForPayer",
        { _id: paymentId, paidByUserId: payerId },
        session,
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
      return this.findPayment(
        "GardenPaymentRepository.findPaidForRecipient",
        recipientUserId
          ? { state: "paid", $or: [{ recipientEmail }, { recipientUserId }] }
          : { state: "paid", recipientEmail },
        session,
      );
    },
  );

  findEligibleForAssignment = transactional(
    async (
      recipientUserId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ payment: Nullable<GardenPayment> }>> => {
      return this.findPayment(
        "GardenPaymentRepository.findEligibleForAssignment",
        { recipientUserId, state: "paid", ownershipId: null },
        session,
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
          const document: Nullable<DocumentLike> = await this.getModel(db)
            .findOneAndUpdate(
              {
                _id: paymentId,
                paidByUserId: payerId,
                isGift: true,
                state: "paid",
                ...(status === "failed"
                  ? { invitationEmailStatus: { $ne: "sent" } }
                  : {}),
              },
              { $set: { invitationEmailStatus: status } },
              {
                returnDocument: "after",
                runValidators: true,
                ...(session ? { session } : {}),
              },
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
      return this.findPayment(
        "GardenPaymentRepository.findPendingSelfPayment",
        {
          paidByUserId: payerId,
          recipientEmail,
          isGift: false,
          state: "pending",
        },
        session,
      );
    },
  );

  findPendingGiftPayment = transactional(
    async (
      payerId: string,
      recipientEmail: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ payment: Nullable<GardenPayment> }>> => {
      return this.findPayment(
        "GardenPaymentRepository.findPendingGiftPayment",
        {
          paidByUserId: payerId,
          recipientEmail,
          isGift: true,
          state: "pending",
        },
        session,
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
            state: { $ne: "garden_deleted" },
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
                  state: { $ne: "garden_deleted" },
                },
                { $set: { recipientUserId } },
                { session, runValidators: true },
              )
              .exec();
            return { linkedCount: result.modifiedCount };
          } catch (error: unknown) {
            throw toConflictError(
              error,
              "This account already has a paid payment entitlement",
            );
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
          const deletedGiftGardens = await model
            .updateMany(
              {
                isGift: true,
                recipientUserId: userId,
                state: "paid",
                ownershipId: { $ne: null },
              },
              { $set: { state: "garden_deleted" } },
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
            deletedGiftGardens: deletedGiftGardens.modifiedCount,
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
            throw toConflictError(
              error,
              "A paid entitlement already exists for this account",
            );
          }
          return {
            payment: document ? this.toGardenPayment(document) : null,
          };
        },
        "GardenPaymentRepository.confirmPendingMockPayment",
      );
    },
  );

  private findPayment(
    context: string,
    filter: QueryFilter<GardenPayment>,
    session: Nullable<ClientSession>,
  ): Promise<SuccessDataAny<{ payment: Nullable<GardenPayment> }>> {
    return this.mongoService.execute(
      async (db: Mongoose): Promise<{ payment: Nullable<GardenPayment> }> => {
        const document = await this.findDocument(db, filter, session);
        return { payment: document ? this.toGardenPayment(document) : null };
      },
      context,
    );
  }

  private requirePayment(
    context: string,
    filter: QueryFilter<GardenPayment>,
    session: Nullable<ClientSession>,
  ): Promise<SuccessDataAny<GardenPayment>> {
    return this.mongoService.execute(
      async (db: Mongoose): Promise<GardenPayment> => {
        const document = await this.findDocument(db, filter, session);
        if (!document) {
          throw new AppError({ status: 404, message: "Payment not found" });
        }
        return this.toGardenPayment(document);
      },
      context,
    );
  }

  private findDocument(
    db: Mongoose,
    filter: QueryFilter<GardenPayment>,
    session: Nullable<ClientSession>,
  ): Promise<Nullable<DocumentLike>> {
    const query = this.getModel(db).findOne(filter);
    if (session) query.session(session);
    return query.exec();
  }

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
}
