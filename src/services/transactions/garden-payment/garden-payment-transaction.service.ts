import { randomUUID } from "node:crypto";
import {
  AppError,
  type DataObject,
  type SuccessDataAny,
} from "@kk-garden/shared/errors";
import { GardenPaymentRecipientEmailSchema } from "@kk-garden/shared/schemas";
import type { GardenPayment, Nullable, User } from "@kk-garden/shared/types";
import type { ClientSession, Mongoose } from "mongoose";
import type { AccountDeletionTombstoneService } from "@/services/account-deletion/tombstone/account-deletion-tombstone.service.ts";
import type { GardenPaymentRepository } from "@/services/crud/garden-payment/garden-payment.repository.ts";
import type { OwnershipService } from "@/services/crud/ownership/ownership.service.ts";
import type { MockPaymentConfirmation } from "@/services/crud/garden-payment/types.ts";
import type { UserService } from "@/services/crud/user/user.service.ts";
import type { MongoService } from "@/services/mongo/mongo.service.ts";
import { requireData } from "@/utils/require-data.ts";

export class GardenPaymentTransactionService {
  constructor(
    private readonly repository: GardenPaymentRepository,
    private readonly mongoService: MongoService,
    private readonly userService: UserService,
    private readonly ownershipService: OwnershipService,
    private readonly tombstones: AccountDeletionTombstoneService,
  ) {}

  createSelfPayment(
    userId: string,
    emailVerified: boolean,
  ): Promise<SuccessDataAny<GardenPayment>> {
    return this.execute(
      "GardenPaymentTransactionService.createSelfPayment",
      async (session: ClientSession): Promise<GardenPayment> => {
        if (!emailVerified) {
          throw new AppError({
            status: 403,
            message: "A verified email address is required for payment",
          });
        }

        await this.tombstones.assertMutationAllowed(userId, session);
        const user: User = requireData(
          await this.userService.getById(userId, session),
          "Account could not be loaded",
        );
        if (user.status !== "active") {
          throw new AppError({
            status: 403,
            message: "Only active accounts can create a payment",
          });
        }

        const recipientEmail: string = GardenPaymentRecipientEmailSchema.parse(
          user.email,
        );
        const existingEntitlement = requireData(
          await this.repository.findPaidForRecipient(
            recipientEmail,
            userId,
            session,
          ),
          "Existing payment entitlement could not be checked",
        );
        if (existingEntitlement.payment) {
          throw new AppError({
            status: 409,
            message: "A paid entitlement already exists for this email",
          });
        }

        const existingPending = requireData(
          await this.repository.findPendingSelfPayment(
            userId,
            recipientEmail,
            session,
          ),
          "Pending payment could not be checked",
        );
        if (existingPending.payment) {
          return existingPending.payment;
        }

        const createResult = await this.repository.create(
          {
            _id: randomUUID(),
            recipientEmail,
            recipientUserId: userId,
            isGift: false,
            invitationEmailStatus: "not_required",
            paidByUserId: userId,
            state: "pending",
            providerKind: "mock",
            providerReference: null,
            createdAt: new Date(),
            paidAt: null,
            ownershipId: null,
          },
          session,
        );
        if (createResult.success && createResult.data) {
          return createResult.data;
        }

        const racedPending = requireData(
          await this.repository.findPendingSelfPayment(
            userId,
            recipientEmail,
            session,
          ),
          "Pending payment could not be checked",
        );
        if (racedPending.payment) {
          return racedPending.payment;
        }
        return requireData(createResult, "Payment could not be created");
      },
    );
  }

  createGiftPayment(
    payerId: string,
    recipientEmail: string,
  ): Promise<SuccessDataAny<GardenPayment>> {
    return this.execute(
      "GardenPaymentTransactionService.createGiftPayment",
      async (session: ClientSession): Promise<GardenPayment> => {
        await this.tombstones.assertMutationAllowed(payerId, session);
        const payer: User = requireData(
          await this.userService.getById(payerId, session),
          "Payer account could not be loaded",
        );
        if (payer.status !== "active") {
          throw new AppError({
            status: 403,
            message: "Only active accounts can create a gift payment",
          });
        }

        const normalizedRecipientEmail: string =
          GardenPaymentRecipientEmailSchema.parse(recipientEmail);
        const recipientLookup = requireData(
          await this.userService.findByEmail(normalizedRecipientEmail, session),
          "Gift recipient eligibility could not be checked",
        );
        const recipient: Nullable<User> = recipientLookup.user;
        if (recipient && recipient.status !== "active") {
          throw new AppError({
            status: 409,
            message: "Gift recipient is not eligible",
          });
        }

        if (recipient) {
          const ownershipExists: boolean = requireData(
            await this.ownershipService.hasOwnershipForUser(
              recipient._id,
              session,
            ),
            "Gift recipient eligibility could not be checked",
          ).exists;
          if (ownershipExists) {
            throw new AppError({
              status: 409,
              message: "Gift recipient is not eligible",
            });
          }
        }

        const existingEntitlement = requireData(
          await this.repository.findPaidForRecipient(
            normalizedRecipientEmail,
            recipient?._id ?? null,
            session,
          ),
          "Existing recipient entitlement could not be checked",
        );
        if (existingEntitlement.payment) {
          throw new AppError({
            status: 409,
            message: "Gift recipient is not eligible",
          });
        }

        const existingPending = requireData(
          await this.repository.findPendingGiftPayment(
            payerId,
            normalizedRecipientEmail,
            session,
          ),
          "Pending gift payment could not be checked",
        );
        if (existingPending.payment) {
          return existingPending.payment;
        }

        const createResult = await this.repository.create(
          {
            _id: randomUUID(),
            recipientEmail: normalizedRecipientEmail,
            recipientUserId: recipient?._id ?? null,
            isGift: true,
            invitationEmailStatus: "not_sent",
            paidByUserId: payerId,
            state: "pending",
            providerKind: "mock",
            providerReference: null,
            createdAt: new Date(),
            paidAt: null,
            ownershipId: null,
          },
          session,
        );
        if (createResult.success && createResult.data) {
          return createResult.data;
        }

        const racedPending = requireData(
          await this.repository.findPendingGiftPayment(
            payerId,
            normalizedRecipientEmail,
            session,
          ),
          "Pending gift payment could not be checked",
        );
        if (racedPending.payment) {
          return racedPending.payment;
        }
        return requireData(createResult, "Gift payment could not be created");
      },
    );
  }

  confirmGiftPayment(
    payerId: string,
    paymentId: string,
    confirmation: MockPaymentConfirmation,
  ): Promise<SuccessDataAny<{ payment: GardenPayment; wasJustPaid: boolean }>> {
    return this.execute(
      "GardenPaymentTransactionService.confirmGiftPayment",
      async (
        session: ClientSession,
      ): Promise<{ payment: GardenPayment; wasJustPaid: boolean }> => {
        const payment: GardenPayment = requireData(
          await this.repository.getByIdForPayer(paymentId, payerId, session),
          "Payment not found",
        );
        if (!payment.isGift) {
          throw new AppError({
            status: 409,
            message: "This payment is not a gift",
          });
        }
        if (payment.state === "paid" && payment.providerKind === "mock") {
          return { payment, wasJustPaid: false };
        }
        if (payment.state !== "pending" || payment.providerKind !== "mock") {
          throw new AppError({
            status: 409,
            message: "Only pending mock gift payments can be confirmed",
          });
        }

        const recipientLookup = requireData(
          await this.userService.findByEmail(payment.recipientEmail, session),
          "Gift recipient eligibility could not be checked",
        );
        const recipient: Nullable<User> = recipientLookup.user;
        if (recipient && recipient.status !== "active") {
          throw new AppError({
            status: 409,
            message: "Gift recipient is not eligible",
          });
        }
        if (recipient) {
          const ownershipExists: boolean = requireData(
            await this.ownershipService.hasOwnershipForUser(
              recipient._id,
              session,
            ),
            "Gift recipient eligibility could not be checked",
          ).exists;
          if (ownershipExists) {
            throw new AppError({
              status: 409,
              message: "Gift recipient is not eligible",
            });
          }
        }

        const transition = requireData(
          await this.repository.confirmPendingMockPayment(
            paymentId,
            payerId,
            confirmation,
            session,
          ),
          "Gift payment could not be confirmed",
        );
        if (transition.payment) {
          return { payment: transition.payment, wasJustPaid: true };
        }

        const current: GardenPayment = requireData(
          await this.repository.getByIdForPayer(paymentId, payerId, session),
          "Payment not found",
        );
        if (current.state === "paid" && current.providerKind === "mock") {
          return { payment: current, wasJustPaid: false };
        }
        throw new AppError({
          status: 409,
          message: "Gift payment is no longer pending",
        });
      },
    );
  }

  linkVerifiedRecipient(
    userId: string,
    email: string,
  ): Promise<SuccessDataAny<{ linkedCount: number }>> {
    return this.execute(
      "GardenPaymentTransactionService.linkVerifiedRecipient",
      async (session: ClientSession): Promise<{ linkedCount: number }> => {
        const recipientEmail: string =
          GardenPaymentRecipientEmailSchema.parse(email);
        const hasUnlinkedPayment = requireData(
          await this.repository.hasUnlinkedRecipientByEmail(
            recipientEmail,
            session,
          ),
          "Unlinked payment lookup failed",
        ).exists;
        if (!hasUnlinkedPayment) {
          return { linkedCount: 0 };
        }

        await this.tombstones.assertMutationAllowed(userId, session);
        const user: User = requireData(
          await this.userService.getById(userId, session),
          "Account could not be loaded",
        );
        if (user.status !== "active") {
          throw new AppError({
            status: 403,
            message: "Only active accounts can claim a payment entitlement",
          });
        }

        const currentEmail: string = GardenPaymentRecipientEmailSchema.parse(
          user.email,
        );
        if (currentEmail !== recipientEmail) {
          return { linkedCount: 0 };
        }

        return requireData(
          await this.repository.linkUnlinkedRecipient(
            recipientEmail,
            userId,
            session,
          ),
          "Payment entitlement could not be linked",
        );
      },
    );
  }

  private execute<T extends DataObject>(
    context: string,
    operation: (session: ClientSession) => Promise<T>,
  ): Promise<SuccessDataAny<T>> {
    return this.mongoService.execute(async (db: Mongoose): Promise<T> => {
      const session: ClientSession = await db.startSession();
      try {
        const transactionResult: SuccessDataAny<T> =
          await session.withTransaction(
            async (): Promise<SuccessDataAny<T>> => ({
              success: true,
              data: await operation(session),
            }),
          );
        if (!transactionResult.success || !transactionResult.data) {
          throw new AppError({
            status: 503,
            message: "Payment transaction did not complete",
          });
        }
        return transactionResult.data;
      } finally {
        await session.endSession();
      }
    }, context);
  }
}
