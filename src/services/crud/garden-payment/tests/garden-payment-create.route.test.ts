import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const createPayment =
  jest.fn<
    (userId: string, emailVerified: boolean) => Promise<SuccessDataAny>
  >();

jest.unstable_mockModule("@/services/crud/garden-payment/index.ts", () => ({
  getGardenPaymentService: () => ({ createPayment }),
}));

const { gardenPaymentCreateRoute } =
  await import("@/routes/payments/garden-payment-create.route.ts");
const { buildPaymentApp, paymentResponse } =
  await import("./payment-fixtures.ts");

const send = (
  app: Awaited<ReturnType<typeof buildPaymentApp>>,
  payload: object = {},
) => app.inject({ method: "POST", url: "/payments", payload });

describe("POST /payments", () => {
  beforeEach(() => {
    createPayment.mockReset();
    createPayment.mockResolvedValue({ success: true, data: paymentResponse });
  });

  it("creates a payment for the signed-in user without caching", async () => {
    const app = await buildPaymentApp(gardenPaymentCreateRoute, "user-1");

    const response = await send(app);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(paymentResponse);
    expect(createPayment).toHaveBeenCalledWith("user-1", true);
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("refuses a body with fields with 400", async () => {
    const app = await buildPaymentApp(gardenPaymentCreateRoute, "user-1");

    expect((await send(app, { amount: 5 })).statusCode).toBe(400);
    expect(createPayment).not.toHaveBeenCalled();
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildPaymentApp(gardenPaymentCreateRoute, null);

    expect((await send(app)).statusCode).toBe(401);
  });

  it("passes a service error status on", async () => {
    createPayment.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 503, message: "No provider" })],
    });
    const app = await buildPaymentApp(gardenPaymentCreateRoute, "user-1");

    const response = await send(app);

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ message: "No provider" });
  });

  it("answers 500 when the service throws", async () => {
    createPayment.mockRejectedValue(new Error("crash"));
    const app = await buildPaymentApp(gardenPaymentCreateRoute, "user-1");

    expect((await send(app)).statusCode).toBe(500);
  });
});
