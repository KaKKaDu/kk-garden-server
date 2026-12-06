import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const retryGiftInvitation =
  jest.fn<(userId: string, paymentId: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-payment/index.ts", () => ({
  getGardenPaymentService: () => ({ retryGiftInvitation }),
}));

const { gardenPaymentInvitationRetryRoute } =
  await import("@/routes/payments/paymentId/invitation/retry/garden-payment-invitation-retry.route.ts");
const { buildPaymentApp, paymentResponse } =
  await import("./payment-fixtures.ts");

const send = (
  app: Awaited<ReturnType<typeof buildPaymentApp>>,
  paymentId = "payment-1",
) =>
  app.inject({
    method: "POST",
    url: `/payments/${paymentId}/invitation/retry`,
  });

describe("POST /payments/:paymentId/invitation/retry", () => {
  beforeEach(() => {
    retryGiftInvitation.mockReset();
    retryGiftInvitation.mockResolvedValue({
      success: true,
      data: paymentResponse,
    });
  });

  it("retries the gift invitation for the signed-in user without caching", async () => {
    const app = await buildPaymentApp(
      gardenPaymentInvitationRetryRoute,
      "user-1",
    );

    const response = await send(app);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(paymentResponse);
    expect(retryGiftInvitation).toHaveBeenCalledWith("user-1", "payment-1");
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildPaymentApp(gardenPaymentInvitationRetryRoute, null);

    expect((await send(app)).statusCode).toBe(401);
    expect(retryGiftInvitation).not.toHaveBeenCalled();
  });

  it("passes 404 for a payment of someone else on", async () => {
    retryGiftInvitation.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 404, message: "Payment not found" })],
    });
    const app = await buildPaymentApp(
      gardenPaymentInvitationRetryRoute,
      "user-1",
    );

    const response = await send(app, "payment-2");

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ message: "Payment not found" });
  });

  it("answers 500 when the service returns no data", async () => {
    retryGiftInvitation.mockResolvedValue({ success: true });
    const app = await buildPaymentApp(
      gardenPaymentInvitationRetryRoute,
      "user-1",
    );

    expect((await send(app)).statusCode).toBe(500);
  });

  it("answers 500 when the service throws", async () => {
    retryGiftInvitation.mockRejectedValue(new Error("crash"));
    const app = await buildPaymentApp(
      gardenPaymentInvitationRetryRoute,
      "user-1",
    );

    expect((await send(app)).statusCode).toBe(500);
  });
});
