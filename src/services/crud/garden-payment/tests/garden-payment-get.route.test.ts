import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const getPayment =
  jest.fn<(userId: string, paymentId: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-payment/index.ts", () => ({
  getGardenPaymentService: () => ({ getPayment }),
}));

const { gardenPaymentGetRoute } =
  await import("@/routes/payments/paymentId/garden-payment-get.route.ts");
const { buildPaymentApp, paymentResponse } =
  await import("./payment-fixtures.ts");

const send = (
  app: Awaited<ReturnType<typeof buildPaymentApp>>,
  paymentId = "payment-1",
) => app.inject({ method: "GET", url: `/payments/${paymentId}` });

describe("GET /payments/:paymentId", () => {
  beforeEach(() => {
    getPayment.mockReset();
    getPayment.mockResolvedValue({ success: true, data: paymentResponse });
  });

  it("returns the payment for the signed-in user without caching", async () => {
    const app = await buildPaymentApp(gardenPaymentGetRoute, "user-1");

    const response = await send(app);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(paymentResponse);
    expect(getPayment).toHaveBeenCalledWith("user-1", "payment-1");
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildPaymentApp(gardenPaymentGetRoute, null);

    expect((await send(app)).statusCode).toBe(401);
    expect(getPayment).not.toHaveBeenCalled();
  });

  it("passes 404 for a payment of someone else on", async () => {
    getPayment.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 404, message: "Payment not found" })],
    });
    const app = await buildPaymentApp(gardenPaymentGetRoute, "user-1");

    const response = await send(app, "payment-2");

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ message: "Payment not found" });
  });

  it("answers 500 when the service returns no data", async () => {
    getPayment.mockResolvedValue({ success: true });
    const app = await buildPaymentApp(gardenPaymentGetRoute, "user-1");

    expect((await send(app)).statusCode).toBe(500);
  });

  it("does not answer a POST", async () => {
    const app = await buildPaymentApp(gardenPaymentGetRoute, "user-1");

    const response = await app.inject({
      method: "POST",
      url: "/payments/payment-1",
    });

    expect(response.statusCode).toBe(404);
  });
});
