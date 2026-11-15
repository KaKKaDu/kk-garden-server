import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";
import type {
  CurrentGardenPaymentResponse,
  GardenPaymentResponse,
} from "@kk-garden/shared/schemas";
import type { GardenPayment, Nullable } from "@kk-garden/shared/types";
import type { GardenPaymentRepository } from "@/services/crud/garden-payment/garden-payment.repository.ts";
import type { MockPaymentAdapter } from "@/services/crud/garden-payment/mock-payment.adapter.ts";
import type { MockPaymentConfirmation } from "@/services/crud/garden-payment/types.ts";
import type { GardenPaymentTransactionService } from "@/services/transactions/garden-payment/garden-payment-transaction.service.ts";
import { captureSuccessData } from "@/utils/capture-success-data.ts";
import { requireData } from "@/utils/require-data.ts";

export class GardenPaymentService {
  constructor(
    private readonly repository: GardenPaymentRepository,
    private readonly mockPaymentAdapter: MockPaymentAdapter,
    private readonly transactions: GardenPaymentTransactionService,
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

  private toResponse(payment: GardenPayment): GardenPaymentResponse {
    return {
      payment: {
        paymentId: payment._id,
        state: payment.state,
        isGift: payment.isGift,
        createdAt: payment.createdAt,
        paidAt: payment.paidAt,
      },
      mockConfirmationEnabled:
        this.mockConfirmationEnabled && payment.providerKind === "mock",
    };
  }
}
