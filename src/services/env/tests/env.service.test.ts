import { afterEach, describe, expect, it } from "@jest/globals";
import { EnvService } from "../env.service.ts";

describe("EnvService", () => {
  const service = new EnvService();
  const original = process.env.EMAIL_FROM;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.EMAIL_FROM;
    } else {
      process.env.EMAIL_FROM = original;
    }
  });

  it("returns the raw value of a setting", () => {
    process.env.EMAIL_FROM = "garden@example.com";

    expect(service.getRawEnvValue("EMAIL_FROM")).toBe("garden@example.com");
  });

  it("returns null for a missing setting", () => {
    delete process.env.EMAIL_FROM;

    expect(service.getRawEnvValue("EMAIL_FROM")).toBeNull();
  });

  it("passes the value through a formatter", () => {
    process.env.EMAIL_FROM = "  garden@example.com ";

    expect(
      service.getFormattedEnvValue("EMAIL_FROM", (value) => value?.trim()),
    ).toBe("garden@example.com");
  });

  it("gives the formatter null for a missing setting", () => {
    delete process.env.EMAIL_FROM;

    expect(
      service.getFormattedEnvValue(
        "EMAIL_FROM",
        (value) => value ?? "fallback",
      ),
    ).toBe("fallback");
  });
});
