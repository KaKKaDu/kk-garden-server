import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const createGiftPayment =
  jest.fn<(payerId: string, email: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-payment/index.ts", () => ({
  getGardenPaymentService: () => ({ createGiftPayment }),
}));

const { gardenGiftPaymentCreateRoute } =
  await import("@/routes/payments/gifts/garden-gift-payment-create.route.ts");
const { buildPaymentApp, paymentResponse } =
  await import("./payment-fixtures.ts");

const send = (
  app: Awaited<ReturnType<typeof buildPaymentApp>>,
  payload: object,
) => app.inject({ method: "POST", url: "/payments/gifts", payload });

describe("POST /payments/gifts", () => {
  beforeEach(() => {
    createGiftPayment.mockReset();
    createGiftPayment.mockResolvedValue({
      success: true,
      data: paymentResponse,
    });
  });

  it("creates a gift with the normalized recipient email", async () => {
    const app = await buildPaymentApp(gardenGiftPaymentCreateRoute, "user-1");

    const response = await send(app, { recipientEmail: " Rose@Example.COM " });

    expect(response.statusCode).toBe(200);
    expect(createGiftPayment).toHaveBeenCalledWith(
      "user-1",
      "rose@example.com",
    );
  });

  it("refuses a missing or invalid email with 400", async () => {
    const app = await buildPaymentApp(gardenGiftPaymentCreateRoute, "user-1");

    expect((await send(app, {})).statusCode).toBe(400);
    expect((await send(app, { recipientEmail: "rose" })).statusCode).toBe(400);
    expect(createGiftPayment).not.toHaveBeenCalled();
  });

  it("refuses extra fields with 400", async () => {
    const app = await buildPaymentApp(gardenGiftPaymentCreateRoute, "user-1");

    const response = await send(app, {
      recipientEmail: "rose@example.com",
      note: "hi",
    });

    expect(response.statusCode).toBe(400);
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildPaymentApp(gardenGiftPaymentCreateRoute, null);

    expect(
      (await send(app, { recipientEmail: "rose@example.com" })).statusCode,
    ).toBe(401);
  });

  it("passes a conflict on", async () => {
    createGiftPayment.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 409, message: "Not eligible" })],
    });
    const app = await buildPaymentApp(gardenGiftPaymentCreateRoute, "user-1");

    const response = await send(app, { recipientEmail: "rose@example.com" });

    expect(response.statusCode).toBe(409);
  });
});
