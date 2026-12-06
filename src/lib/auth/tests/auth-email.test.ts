import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SuccessDataAny } from "@kk-garden/shared/errors";
import type { AuthOtpContext, AuthOtpPayload } from "../types.ts";

const getRawEnvValue = jest.fn<(name: string) => string | null>();
const resendSend = jest.fn();

jest.unstable_mockModule("@/services/env/index.ts", () => ({
  getEnvService: () => ({ getRawEnvValue }),
}));
jest.unstable_mockModule("@/services/crud/profile/index.ts", () => ({
  getProfileService: () => ({ getById: { direct: jest.fn() } }),
}));
jest.unstable_mockModule("resend", () => ({
  Resend: class {
    emails = { send: resendSend };
  },
}));

const {
  authEmailVariables,
  createAuthEmailDelivery,
  createAuthEmailSender,
  createAuthEmailSenderWithTransport,
} = await import("../auth-email.ts");

type Transport = (message: {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}) => Promise<{ error: { statusCode?: number | null } | null }>;
type Sender = (
  payload: AuthOtpPayload,
  context: AuthOtpContext,
) => Promise<SuccessDataAny>;

const payload: AuthOtpPayload = {
  email: "gardener@example.com",
  otp: "123456",
  type: "sign-in",
};
const context = { context: {} } as unknown as AuthOtpContext;
const resolveAccent = async () => ({ accentHex: "#336633" });

describe("createAuthEmailSenderWithTransport", () => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("sends the rendered code from the sender to the user", async () => {
    const transport = jest.fn<Transport>(async () => ({ error: null }));

    const result = await createAuthEmailSenderWithTransport(
      "garden@example.com",
      transport,
      resolveAccent,
    )(payload, context);

    expect(result).toEqual({ success: true });
    expect(transport).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "garden@example.com",
        to: "gardener@example.com",
        subject: "Your kk-garden sign-in code",
      }),
    );
    expect(authEmailVariables.get("otp-expires-in")).toBe(300);
  });

  it("returns a 502 when the provider rejects the email", async () => {
    const result = await createAuthEmailSenderWithTransport(
      "garden@example.com",
      async () => ({ error: { statusCode: 422 } }),
      resolveAccent,
    )(payload, context);

    expect(result.success).toBe(false);
    expect(result.success ? null : result.errors[0].status).toBe(502);
  });

  it("returns a 502 when the transport throws", async () => {
    const result = await createAuthEmailSenderWithTransport(
      "garden@example.com",
      async () => {
        throw new Error("network");
      },
      resolveAccent,
    )(payload, context);

    expect(result.success ? null : result.errors[0].message).toBe(
      "OTP email transport failed",
    );
  });
});

describe("createAuthEmailSender", () => {
  beforeEach(() => {
    getRawEnvValue.mockReset();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("fails when the API key or the sender address is missing", () => {
    getRawEnvValue.mockReturnValue(null);

    const result = createAuthEmailSender();

    expect(result.success).toBe(false);
  });

  it("returns a sender when both values are set", () => {
    getRawEnvValue.mockReturnValue("configured-test-value");

    const result = createAuthEmailSender();

    expect(result.success).toBe(true);
    expect(typeof result.data).toBe("function");
  });
});

describe("createAuthEmailDelivery", () => {
  it("refuses to send without a request context", async () => {
    const { sendVerificationOTP } = createAuthEmailDelivery(jest.fn<Sender>());

    await expect(sendVerificationOTP(payload, undefined)).rejects.toThrow(
      "Email delivery requires an auth request context",
    );
  });

  it("fails the request after a failed send, only once", async () => {
    const sender = jest.fn<Sender>(async () => ({
      success: false,
      errors: [],
    }));
    const { sendVerificationOTP, after } = createAuthEmailDelivery(sender);
    const runAfter = after as unknown as (ctx: object) => Promise<void>;

    await sendVerificationOTP(payload, context);

    await expect(runAfter(context)).rejects.toThrow(
      "Unable to deliver the verification email. Please try again.",
    );
    await expect(runAfter(context)).resolves.toBeUndefined();
  });

  it("lets the request pass after a successful send", async () => {
    const sender = jest.fn<Sender>(async () => ({ success: true }));
    const { sendVerificationOTP, after } = createAuthEmailDelivery(sender);

    await sendVerificationOTP(payload, context);

    await expect(
      (after as unknown as (ctx: object) => Promise<void>)(context),
    ).resolves.toBeUndefined();
  });
});
