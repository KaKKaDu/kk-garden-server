import { describe, expect, it } from "@jest/globals";
import { renderAuthOtpEmail } from "../auth-email-template.ts";

describe("renderAuthOtpEmail", () => {
  it("uses the sign-in subject for sign-in codes", () => {
    const email = renderAuthOtpEmail({
      otp: "123456",
      type: "sign-in",
      expiresInSeconds: 300,
    });

    expect(email.subject).toBe("Your kk-garden sign-in code");
  });

  it("uses the verification subject for other codes", () => {
    const email = renderAuthOtpEmail({
      otp: "123456",
      type: "email-verification",
      expiresInSeconds: 300,
    });

    expect(email.subject).toBe("Your kk-garden verification code");
  });

  it("puts the code and the expiry in the text and the HTML", () => {
    const email = renderAuthOtpEmail({
      otp: "654321",
      type: "sign-in",
      expiresInSeconds: 300,
    });

    expect(email.text).toContain("Your kk-garden code is: 654321");
    expect(email.text).toContain("expires in 5 minutes");
    expect(email.html).toContain("654321");
    expect(email.html).toContain("expires in 5 minutes");
  });

  it("writes 1 minute in the singular", () => {
    const email = renderAuthOtpEmail({
      otp: "1",
      type: "sign-in",
      expiresInSeconds: 60,
    });

    expect(email.text).toContain("expires in 1 minute and");
  });

  it("writes seconds when the expiry is not whole minutes", () => {
    const email = renderAuthOtpEmail({
      otp: "1",
      type: "sign-in",
      expiresInSeconds: 90,
    });

    expect(email.text).toContain("expires in 90 seconds");
  });

  it("escapes the code in the HTML", () => {
    const email = renderAuthOtpEmail({
      otp: "<b>1</b>",
      type: "sign-in",
      expiresInSeconds: 300,
    });

    expect(email.html).toContain("&lt;b&gt;1&lt;/b&gt;");
    expect(email.html).not.toContain("<b>1</b>");
  });

  it("gives different HTML for different accent colours", () => {
    const input = {
      otp: "123456",
      type: "sign-in" as const,
      expiresInSeconds: 300,
    };

    expect(
      renderAuthOtpEmail({ ...input, accentHex: "#ff0000" }).html,
    ).not.toBe(renderAuthOtpEmail({ ...input, accentHex: "#0000ff" }).html);
  });
});
