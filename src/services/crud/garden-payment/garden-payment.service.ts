import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";
import type {
  CurrentGardenPaymentResponse,
  GardenGiftHistoryQuery,
  GardenGiftHistoryResponse,
  GardenPaymentResponse,
} from "@kk-garden/shared/schemas";
import { GardenPaymentRecipientEmailSchema } from "@kk-garden/shared/schemas";
import { DEFAULT_PROFILE_ACCENT_HEX } from "@kk-garden/shared/constants";
import type {
  GardenPayment,
  Nullable,
  Profile,
  User,
} from "@kk-garden/shared/types";
import type { GardenPaymentRepository } from "@/services/crud/garden-payment/garden-payment.repository.ts";
import type { GiftInvitationEmailAdapter } from "@/services/crud/garden-payment/gift-invitation-email.adapter.ts";
import type { MockPaymentAdapter } from "@/services/crud/garden-payment/mock-payment.adapter.ts";
import type { MockPaymentConfirmation } from "@/services/crud/garden-payment/types.ts";
import type { ProfileService } from "@/services/crud/profile/profile.service.ts";
import type { ProfileLookup } from "@/services/crud/profile/types.ts";
import type { UserService } from "@/services/crud/user/user.service.ts";
import type { GardenPaymentTransactionService } from "@/services/transactions/garden-payment/garden-payment-transaction.service.ts";
import { captureSuccessData } from "@/utils/capture-success-data.ts";
import { requireData } from "@/utils/require-data.ts";
import { Logger } from "@lib/logs/logger.ts";

export class GardenPaymentService {
  constructor(
    private readonly repository: GardenPaymentRepository,
    private readonly mockPaymentAdapter: MockPaymentAdapter,
    private readonly transactions: GardenPaymentTransactionService,
    private readonly giftInvitationEmailAdapter: GiftInvitationEmailAdapter,
    private readonly profileService: ProfileService,
    private readonly userService: UserService,
    public readonly mockConfirmationEnabled: boolean,
  ) {}

  initialize(): Promise<SuccessDataAny<{ ready: true }>> {
    return this.repository.initialize();
  }

  createPayment(
    userId: string,
    emailVerified: boolean,
  ): Promise<SuccessDataAny<GardenPaymentResponse>> {
    return captureSuccessData(
      "GardenPaymentService.createPayment",
      async (): Promise<GardenPaymentResponse> => {
        if (!this.mockConfirmationEnabled) {
          throw new AppError({
            status: 503,
            message: "No payment provider is currently available",
          });
        }
        const payment: GardenPayment = requireData(
          await this.transactions.createSelfPayment(userId, emailVerified),
          "Payment could not be created",
        );
        return this.toResponse(payment);
      },
    );
  }

  createGiftPayment(
    payerId: string,
    recipientEmail: string,
  ): Promise<SuccessDataAny<GardenPaymentResponse>> {
    return captureSuccessData(
      "GardenPaymentService.createGiftPayment",
      async (): Promise<GardenPaymentResponse> => {
        if (!this.mockConfirmationEnabled) {
          throw new AppError({
            status: 503,
            message: "No payment provider is currently available",
          });
        }
        const normalizedRecipientEmail: string =
          GardenPaymentRecipientEmailSchema.parse(recipientEmail);
        const payment: GardenPayment = requireData(
          await this.transactions.createGiftPayment(
            payerId,
            normalizedRecipientEmail,
          ),
          "Gift payment could not be created",
        );
        return this.toResponse(payment);
      },
    );
  }

  linkVerifiedEmail(
    userId: string,
    email: string,
    emailVerified: boolean,
  ): Promise<SuccessDataAny<{ linkedCount: number }>> {
    return captureSuccessData(
      "GardenPaymentService.linkVerifiedEmail",
      async (): Promise<{ linkedCount: number }> => {
        if (!emailVerified) {
          throw new AppError({
            status: 403,
            message: "A verified email address is required to claim payment",
          });
        }
        return requireData(
          await this.transactions.linkVerifiedRecipient(userId, email),
          "Payment entitlement could not be linked",
        );
      },
    );
  }

  getPayment(
    actorId: string,
    paymentId: string,
  ): Promise<SuccessDataAny<GardenPaymentResponse>> {
    return captureSuccessData(
      "GardenPaymentService.getPayment",
      async (): Promise<GardenPaymentResponse> => {
        const payment: GardenPayment = requireData(
          await this.repository.getByIdForActor.direct(paymentId, actorId),
          "Payment not found",
        );
        return this.toResponse(payment);
      },
    );
  }

  getCurrentPayment(
    recipientUserId: string,
  ): Promise<SuccessDataAny<CurrentGardenPaymentResponse>> {
    return captureSuccessData(
      "GardenPaymentService.getCurrentPayment",
      async (): Promise<CurrentGardenPaymentResponse> => {
        const payment: Nullable<GardenPayment> = requireData(
          await this.repository.findCurrentForRecipient.direct(recipientUserId),
          "Current payment could not be loaded",
        ).payment;

        if (!payment) {
          return {
            payment: null,
            mockConfirmationEnabled: this.mockConfirmationEnabled,
          };
        }

        return this.toResponse(payment);
      },
    );
  }

  confirmMockPayment(
    payerId: string,
    paymentId: string,
  ): Promise<SuccessDataAny<GardenPaymentResponse>> {
    return captureSuccessData(
      "GardenPaymentService.confirmMockPayment",
      async (): Promise<GardenPaymentResponse> => {
        if (!this.mockConfirmationEnabled) {
          throw new AppError({
            status: 404,
            message: "Payment not found",
          });
        }

        const payment: GardenPayment = requireData(
          await this.repository.getByIdForPayer.direct(paymentId, payerId),
          "Payment not found",
        );
        if (payment.state === "paid" && payment.providerKind === "mock") {
          return this.toResponse(payment);
        }
        if (payment.state !== "pending" || payment.providerKind !== "mock") {
          throw new AppError({
            status: 409,
            message: "Only pending mock payments can be confirmed",
          });
        }

        const confirmation: MockPaymentConfirmation =
          this.mockPaymentAdapter.createConfirmation(payment);
        if (payment.isGift) {
          const giftConfirmation = requireData(
            await this.transactions.confirmGiftPayment(
              payerId,
              paymentId,
              confirmation,
            ),
            "Gift payment could not be confirmed",
          );
          if (!giftConfirmation.wasJustPaid) {
            return this.toResponse(giftConfirmation.payment);
          }
          return this.deliverGiftInvitation(payerId, giftConfirmation.payment);
        }

        const transition = requireData(
          await this.repository.confirmPendingMockPayment.direct(
            paymentId,
            payerId,
            confirmation,
          ),
          "Payment could not be confirmed",
        );
        if (transition.payment) {
          return this.toResponse(transition.payment);
        }

        const current: GardenPayment = requireData(
          await this.repository.getByIdForPayer.direct(paymentId, payerId),
          "Payment not found",
        );
        if (current.state === "paid" && current.providerKind === "mock") {
          return this.toResponse(current);
        }
        throw new AppError({
          status: 409,
          message: "Payment is no longer pending",
        });
      },
    );
  }

  retryGiftInvitation(
    payerId: string,
    paymentId: string,
  ): Promise<SuccessDataAny<GardenPaymentResponse>> {
    return captureSuccessData(
      "GardenPaymentService.retryGiftInvitation",
      async (): Promise<GardenPaymentResponse> => {
        const payment: GardenPayment = requireData(
          await this.repository.getByIdForPayer.direct(paymentId, payerId),
          "Payment not found",
        );
        if (!payment.isGift || payment.state !== "paid") {
          throw new AppError({
            status: 409,
            message: "Only paid gift invitations can be retried",
          });
        }
        if (payment.invitationEmailStatus === "sent") {
          return this.toResponse(payment);
        }
        return this.deliverGiftInvitation(payerId, payment);
      },
    );
  }

  listGiftHistory(
    payerId: string,
    query: GardenGiftHistoryQuery,
  ): Promise<SuccessDataAny<GardenGiftHistoryResponse>> {
    return captureSuccessData(
      "GardenPaymentService.listGiftHistory",
      async (): Promise<GardenGiftHistoryResponse> => {
        const payer: User = requireData(
          await this.userService.getById.direct(payerId),
          "Payer account could not be loaded",
        );
        if (payer.status !== "active") {
          throw new AppError({
            status: 403,
            message: "Only active accounts can view gift history",
          });
        }

        const page = requireData(
          await this.repository.listGiftHistoryForPayer.direct(
            payerId,
            query.page,
            query.pageSize,
          ),
          "Gift history could not be loaded",
        );
        return {
          items: page.items.map((payment) => ({
            paymentId: payment._id,
            recipientEmail: payment.recipientEmail,
            state: payment.state,
            invitationEmailStatus: payment.invitationEmailStatus,
            createdAt: payment.createdAt,
            paidAt: payment.paidAt,
          })),
          page: query.page,
          pageSize: query.pageSize,
          hasNextPage: page.hasNextPage,
        };
      },
    );
  }

  private async deliverGiftInvitation(
    payerId: string,
    payment: GardenPayment,
  ): Promise<GardenPaymentResponse> {
    const payerEmail: string | null = await this.getPayerEmail(payment);
    if (payerEmail === null) {
      throw new AppError({
        status: 409,
        message: "Gift payer email is unavailable",
      });
    }
    const accentHex: string = await this.getPayerAccentHex(payerId);
    const deliveryResult: SuccessDataAny<{ sent: true }> =
      await this.giftInvitationEmailAdapter.sendInvitation(
        payment.recipientEmail,
        payerEmail,
        accentHex,
      );
    const status: "sent" | "failed" = deliveryResult.success
      ? "sent"
      : "failed";
    const statusUpdate = requireData(
      await this.repository.updateInvitationEmailStatus.direct(
        payment._id,
        payerId,
        status,
      ),
      "Gift invitation status could not be saved",
    );
    if (statusUpdate.payment) {
      return this.toResponse(statusUpdate.payment, payerEmail);
    }

    const latest: GardenPayment = requireData(
      await this.repository.getByIdForPayer.direct(payment._id, payerId),
      "Payment not found",
    );
    return this.toResponse(latest, payerEmail);
  }

  private async getPayerEmail(payment: GardenPayment): Promise<string | null> {
    if (!payment.isGift || !payment.paidByUserId) {
      return null;
    }

    const payer: User = requireData(
      await this.userService.getById.direct(payment.paidByUserId),
      "Gift payer could not be loaded",
    );
    return payer.email;
  }

  private async getPayerAccentHex(payerId: string): Promise<string> {
    const profileResult: SuccessDataAny<ProfileLookup> =
      await this.profileService.getById.direct(payerId);
    if (!profileResult.success || !profileResult.data) {
      Logger.warn(
        JSON.stringify({
          event: "garden_payment.invitation_theme_fallback",
          reason: "profile_lookup_failed",
        }),
      );
      return DEFAULT_PROFILE_ACCENT_HEX;
    }

    const profile: Nullable<Profile> = profileResult.data.profile;
    return profile?.accentHex ?? DEFAULT_PROFILE_ACCENT_HEX;
  }

  private async toResponse(
    payment: GardenPayment,
    payerEmail?: string | null,
  ): Promise<GardenPaymentResponse> {
    return {
      payment: {
        paymentId: payment._id,
        state: payment.state,
        isGift: payment.isGift,
        payerEmail:
          payerEmail === undefined
            ? await this.getPayerEmail(payment)
            : payerEmail,
        invitationEmailStatus: payment.invitationEmailStatus,
        createdAt: payment.createdAt,
        paidAt: payment.paidAt,
      },
      mockConfirmationEnabled:
        this.mockConfirmationEnabled && payment.providerKind === "mock",
    };
  }
}
