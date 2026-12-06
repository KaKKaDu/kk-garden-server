import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { FastifyInstance } from "fastify";
import type { SuccessDataAny } from "@kk-garden/shared/errors";

const registerAuthGuard = jest.fn<(fastify: unknown) => void>();
const handleRoutes = jest.fn<
  (routes: unknown[], fastify: unknown, name: string) => Promise<void>
>(async () => undefined);
const service = {
  mockConfirmationEnabled: false,
  initialize: jest.fn<() => Promise<SuccessDataAny>>(),
};

jest.unstable_mockModule("@lib/routes/auth-guard/auth-guard.ts", () => ({
  registerAuthGuard,
}));
jest.unstable_mockModule("@lib/routes/handle-routes/handle-routes.ts", () => ({
  handleRoutes,
}));
jest.unstable_mockModule("@/services/crud/garden-payment/index.ts", () => ({
  getGardenPaymentService: () => service,
}));

const { paymentRoutes } = await import("@/routes/payments/payments.routes.ts");
const { gardenPaymentMockConfirmRoute } =
  await import("@/routes/payments/paymentId/mock-confirm/garden-payment-mock-confirm.route.ts");

type Hook = () => Promise<void>;
const addHook = jest.fn<(name: string, hook: Hook) => void>();
const fastify = { addHook } as unknown as FastifyInstance;
const readyHook = (): Hook => addHook.mock.calls[0][1];

describe("paymentRoutes", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    service.mockConfirmationEnabled = false;
  });

  it("adds the auth guard before the routes", async () => {
    await paymentRoutes(fastify);

    expect(registerAuthGuard).toHaveBeenCalledWith(fastify);
    expect(registerAuthGuard.mock.invocationCallOrder[0]).toBeLessThan(
      handleRoutes.mock.invocationCallOrder[0],
    );
  });

  it("registers six routes without mock confirmation", async () => {
    await paymentRoutes(fastify);

    const [routes, , name] = handleRoutes.mock.calls[0];
    expect(routes).toHaveLength(6);
    expect(routes).not.toContain(gardenPaymentMockConfirmRoute);
    expect(name).toBe("Payment");
  });

  it("adds the mock confirm route when mock confirmation is on", async () => {
    service.mockConfirmationEnabled = true;

    await paymentRoutes(fastify);

    const [routes] = handleRoutes.mock.calls[0];
    expect(routes).toHaveLength(7);
    expect(routes).toContain(gardenPaymentMockConfirmRoute);
  });

  it("initializes the payment indexes when the server is ready", async () => {
    service.initialize.mockResolvedValue({ success: true, data: {} });
    await paymentRoutes(fastify);

    expect(addHook.mock.calls[0][0]).toBe("onReady");
    await readyHook()();
    expect(service.initialize).toHaveBeenCalled();
  });

  it("stops the start when the indexes cannot be initialized", async () => {
    service.initialize.mockResolvedValue({ success: false, errors: [] });
    await paymentRoutes(fastify);

    await expect(readyHook()()).rejects.toThrow(
      "Payment indexes could not be initialized",
    );
  });
});
