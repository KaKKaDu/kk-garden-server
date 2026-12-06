import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const listGiftHistory =
  jest.fn<(payerId: string, query: object) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-payment/index.ts", () => ({
  getGardenPaymentService: () => ({ listGiftHistory }),
}));

const { gardenGiftPaymentHistoryRoute } =
  await import("@/routes/payments/gifts/garden-gift-payment-history.route.ts");
const { buildPaymentApp } = await import("./payment-fixtures.ts");

const history = {
  items: [
    {
      paymentId: "payment-1",
      recipientEmail: "rose@example.com",
      state: "paid",
      invitationEmailStatus: "sent",
      createdAt: "2026-12-06T10:00:00.000Z",
      paidAt: "2026-12-06T10:05:00.000Z",
    },
  ],
  page: 2,
  pageSize: 10,
  hasNextPage: false,
};
const get = (app: Awaited<ReturnType<typeof buildPaymentApp>>, url: string) =>
  app.inject({ method: "GET", url });

describe("GET /payments/gifts", () => {
  beforeEach(() => {
    listGiftHistory.mockReset();
    listGiftHistory.mockResolvedValue({ success: true, data: history });
  });

  it("passes the parsed page and page size on", async () => {
    const app = await buildPaymentApp(gardenGiftPaymentHistoryRoute, "user-1");

    const response = await get(app, "/payments/gifts?page=2&pageSize=10");

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(history);
    expect(listGiftHistory).toHaveBeenCalledWith("user-1", {
      page: 2,
      pageSize: 10,
    });
  });

  it("uses page 1 and 50 items by default", async () => {
    const app = await buildPaymentApp(gardenGiftPaymentHistoryRoute, "user-1");

    await get(app, "/payments/gifts");

    expect(listGiftHistory).toHaveBeenCalledWith("user-1", {
      page: 1,
      pageSize: 50,
    });
  });

  it("refuses page 0, more than 50 items or unknown fields with 400", async () => {
    const app = await buildPaymentApp(gardenGiftPaymentHistoryRoute, "user-1");

    expect((await get(app, "/payments/gifts?page=0")).statusCode).toBe(400);
    expect((await get(app, "/payments/gifts?pageSize=51")).statusCode).toBe(
      400,
    );
    expect((await get(app, "/payments/gifts?sort=asc")).statusCode).toBe(400);
    expect(listGiftHistory).not.toHaveBeenCalled();
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildPaymentApp(gardenGiftPaymentHistoryRoute, null);

    expect((await get(app, "/payments/gifts")).statusCode).toBe(401);
  });

  it("passes a 403 for inactive accounts on", async () => {
    listGiftHistory.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 403, message: "Inactive" })],
    });
    const app = await buildPaymentApp(gardenGiftPaymentHistoryRoute, "user-1");

    expect((await get(app, "/payments/gifts")).statusCode).toBe(403);
  });
});
