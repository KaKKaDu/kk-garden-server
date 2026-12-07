import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const env: Record<string, string | null> = {};

jest.unstable_mockModule("@/services/env/index.ts", () => ({
  getEnvService: () => ({
    getRawEnvValue: (key: string) => env[key] ?? null,
  }),
}));

const warn = jest.fn();

jest.unstable_mockModule("@lib/logs/logger.ts", () => ({
  Logger: { warn, info: jest.fn(), error: jest.fn(), report: jest.fn() },
}));

const { getGardenPaymentRepository, getGardenPaymentService } =
  await import("../index.ts");
const { GardenPaymentRepository } =
  await import("../garden-payment.repository.ts");
const { GardenPaymentService } = await import("../garden-payment.service.ts");

const configure = (values: Record<string, string | null>) => {
  for (const key of Object.keys(env)) delete env[key];
  Object.assign(env, {
    RESEND_API_KEY: "re_test_key",
    EMAIL_FROM: "garden@example.com",
    CLIENT_ORIGINS: "http://localhost:3000",
    ...values,
  });
};

describe("garden payment singletons", () => {
  beforeEach(() => {
    configure({});
  });

  it("returns one repository", () => {
    expect(getGardenPaymentRepository()).toBeInstanceOf(
      GardenPaymentRepository,
    );
    expect(getGardenPaymentRepository()).toBe(getGardenPaymentRepository());
  });

  it("refuses a mock payments flag other than true or false", () => {
    configure({ MOCK_PAYMENTS_ENABLED: "yes" });

    expect(() => getGardenPaymentService()).toThrow(
      "MOCK_PAYMENTS_ENABLED must be true or false",
    );
  });

  it("needs the email settings for gift invitations", () => {
    configure({ EMAIL_FROM: null });

    expect(() => getGardenPaymentService()).toThrow(
      "RESEND_API_KEY, EMAIL_FROM, and CLIENT_ORIGINS are required for gift invitations",
    );
  });

  it("allows mock payments in production with a warning", () => {
    const nodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    configure({
      MOCK_PAYMENTS_ENABLED: "true",
      CLIENT_ORIGINS: "https://garden.example.com",
    });

    try {
      const service = getGardenPaymentService();

      expect(service.mockConfirmationEnabled).toBe(true);
      expect(warn).toHaveBeenCalledWith(
        "Mock payments are enabled in production",
      );
    } finally {
      process.env.NODE_ENV = nodeEnv;
    }
  });

  it("builds one service with mock confirmation from the flag", () => {
    configure({ MOCK_PAYMENTS_ENABLED: "true" });

    const service = getGardenPaymentService();

    expect(service).toBeInstanceOf(GardenPaymentService);
    expect(service.mockConfirmationEnabled).toBe(true);
    expect(getGardenPaymentService()).toBe(service);
  });
});
