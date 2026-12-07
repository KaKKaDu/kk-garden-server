import { describe, expect, it } from "@jest/globals";
import {
  authSessionVariables,
  getAuthSecurityOptions,
} from "../auth-security-config.ts";

describe("getAuthSecurityOptions", () => {
  it("keeps sessions for 24 hours and treats 5 minutes as fresh", () => {
    expect(authSessionVariables.get("expires-in-seconds")).toBe(86400);
    expect(getAuthSecurityOptions(false).session).toEqual({
      expiresIn: 86400,
      freshAge: 300,
    });
  });

  it("enables database rate limiting with 100 requests a minute", () => {
    const { rateLimit } = getAuthSecurityOptions(false);

    expect(rateLimit).toMatchObject({
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
    });
  });

  it("limits the OTP and sign-in routes more strictly", () => {
    const rules = getAuthSecurityOptions(false).rateLimit?.customRules;

    expect(rules?.["/email-otp/send-verification-otp"]).toEqual({
      window: 60,
      max: 3,
    });
    expect(rules?.["/sign-in/email-otp"]).toEqual({ window: 60, max: 5 });
  });

  it("uses secure cookies only in production", () => {
    expect(getAuthSecurityOptions(true).advanced).toMatchObject({
      useSecureCookies: true,
      defaultCookieAttributes: { secure: true },
    });
    expect(getAuthSecurityOptions(false).advanced).toMatchObject({
      useSecureCookies: false,
      defaultCookieAttributes: { secure: false },
    });
  });

  it("keeps cookies httpOnly and lax, and reads the client IP header", () => {
    const { advanced } = getAuthSecurityOptions(false);

    expect(advanced?.defaultCookieAttributes).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
    });
    expect(advanced?.ipAddress).toEqual({
      ipAddressHeaders: ["x-auth-client-ip"],
    });
  });

  it("shares cookies across subdomains only when a cookie domain is given", () => {
    expect(
      getAuthSecurityOptions(true, "example.com").advanced
        ?.crossSubDomainCookies,
    ).toEqual({ enabled: true, domain: "example.com" });
    expect(
      getAuthSecurityOptions(true).advanced?.crossSubDomainCookies,
    ).toBeUndefined();
    expect(
      getAuthSecurityOptions(true, null).advanced?.crossSubDomainCookies,
    ).toBeUndefined();
  });
});
