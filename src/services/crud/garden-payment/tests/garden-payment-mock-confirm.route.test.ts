import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const confirmMockPayment =
  jest.fn<(userId: string, paymentId: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-payment/index.ts", () => ({
  getGardenPaymentService: () => ({ confirmMockPayment }),
}));

const { gardenPaymentMockConfirmRoute } =
  await import("@/routes/payments/paymentId/mock-confirm/garden-payment-mock-confirm.route.ts");
const { buildPaymentApp, paymentResponse } =
  await import("./payment-fixtures.ts");

const send = (
  app: Awaited<ReturnType<typeof buildPaymentApp>>,
  paymentId = "payment-1",
) => app.inject({ method: "POST", url: `/payments/${paymentId}/mock-confirm` });

describe("POST /payments/:paymentId/mock-confirm", () => {
  beforeEach(() => {
    confirmMockPayment.mockReset();
    confirmMockPayment.mockResolvedValue({
      success: true,
      data: paymentResponse,
    });
  });

  it("confirms the mock payment for the signed-in user without caching", async () => {
    const app = await buildPaymentApp(gardenPaymentMockConfirmRoute, "user-1");

    const response = await send(app);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(paymentResponse);
    expect(confirmMockPayment).toHaveBeenCalledWith("user-1", "payment-1");
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildPaymentApp(gardenPaymentMockConfirmRoute, null);

    expect((await send(app)).statusCode).toBe(401);
    expect(confirmMockPayment).not.toHaveBeenCalled();
  });

  it("passes 404 for a payment of someone else on", async () => {
    confirmMockPayment.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 404, message: "Payment not found" })],
    });
    const app = await buildPaymentApp(gardenPaymentMockConfirmRoute, "user-1");

    const response = await send(app, "payment-2");

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ message: "Payment not found" });
  });

  it("answers 500 when the service returns no data", async () => {
    confirmMockPayment.mockResolvedValue({ success: true });
    const app = await buildPaymentApp(gardenPaymentMockConfirmRoute, "user-1");

    expect((await send(app)).statusCode).toBe(500);
  });

  it("passes 409 for a payment that is not pending on", async () => {
    confirmMockPayment.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 409, message: "Not pending" })],
    });
    const app = await buildPaymentApp(gardenPaymentMockConfirmRoute, "user-1");

    expect((await send(app)).statusCode).toBe(409);
  });
});
