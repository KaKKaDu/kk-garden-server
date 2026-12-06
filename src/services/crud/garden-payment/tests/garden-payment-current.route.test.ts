import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const getCurrentPayment =
  jest.fn<(userId: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-payment/index.ts", () => ({
  getGardenPaymentService: () => ({ getCurrentPayment }),
}));

const { gardenPaymentCurrentRoute } =
  await import("@/routes/payments/current/garden-payment-current.route.ts");
const { buildPaymentApp, paymentResponse } =
  await import("./payment-fixtures.ts");

const get = (app: Awaited<ReturnType<typeof buildPaymentApp>>) =>
  app.inject({ method: "GET", url: "/payments/current" });

describe("GET /payments/current", () => {
  beforeEach(() => {
    getCurrentPayment.mockReset();
  });

  it("returns the current payment of the signed-in user", async () => {
    getCurrentPayment.mockResolvedValue({
      success: true,
      data: paymentResponse,
    });
    const app = await buildPaymentApp(gardenPaymentCurrentRoute, "user-1");

    const response = await get(app);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(paymentResponse);
    expect(getCurrentPayment).toHaveBeenCalledWith("user-1");
  });

  it("returns a null payment when there is none", async () => {
    const empty = { payment: null, mockConfirmationEnabled: false };
    getCurrentPayment.mockResolvedValue({ success: true, data: empty });
    const app = await buildPaymentApp(gardenPaymentCurrentRoute, "user-1");

    expect((await get(app)).json()).toEqual(empty);
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildPaymentApp(gardenPaymentCurrentRoute, null);

    expect((await get(app)).statusCode).toBe(401);
    expect(getCurrentPayment).not.toHaveBeenCalled();
  });

  it("passes a service error on", async () => {
    getCurrentPayment.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 503, message: "Database down" })],
    });
    const app = await buildPaymentApp(gardenPaymentCurrentRoute, "user-1");

    expect((await get(app)).statusCode).toBe(503);
  });
});
