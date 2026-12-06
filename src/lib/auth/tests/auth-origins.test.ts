import { describe, expect, it } from "@jest/globals";
import { parseClientOrigins, validateAuthBaseUrl } from "../auth-origins.ts";

describe("parseClientOrigins", () => {
  it("splits, trims and removes duplicates", () => {
    expect(
      parseClientOrigins(
        "http://localhost:3000, https://garden.example.com,http://localhost:3000",
        false,
      ),
    ).toEqual(["http://localhost:3000", "https://garden.example.com"]);
  });

  it("refuses an empty entry", () => {
    expect(() => parseClientOrigins("http://localhost:3000,", false)).toThrow(
      "CLIENT_ORIGINS must contain one or more exact origins",
    );
  });

  it("refuses a value that is not a URL", () => {
    expect(() => parseClientOrigins("not a url", false)).toThrow(
      "CLIENT_ORIGINS contains an invalid origin",
    );
  });

  it("refuses an origin with a path or a trailing slash", () => {
    expect(() =>
      parseClientOrigins("https://garden.example.com/", false),
    ).toThrow("CLIENT_ORIGINS must contain exact secure origins in production");
  });

  it("refuses http and loopback origins in production", () => {
    expect(() => parseClientOrigins("http://garden.example.com", true)).toThrow(
      "exact secure origins",
    );
    expect(() => parseClientOrigins("https://localhost:3000", true)).toThrow(
      "exact secure origins",
    );
  });
});

describe("validateAuthBaseUrl", () => {
  it("returns a valid URL unchanged", () => {
    expect(validateAuthBaseUrl("http://localhost:8090", false)).toBe(
      "http://localhost:8090",
    );
  });

  it("refuses a value that is not a URL", () => {
    expect(() => validateAuthBaseUrl("localhost", false)).toThrow(
      "BETTER_AUTH_URL must be a valid absolute URL",
    );
  });

  it("refuses credentials, a query, a hash and http in production", () => {
    for (const url of [
      "https://user:pass@api.example.com",
      "https://api.example.com?x=1",
      "https://api.example.com#top",
    ]) {
      expect(() => validateAuthBaseUrl(url, false)).toThrow(
        "BETTER_AUTH_URL must use HTTPS in production",
      );
    }
    expect(() => validateAuthBaseUrl("http://api.example.com", true)).toThrow(
      "BETTER_AUTH_URL must use HTTPS in production",
    );
  });
});
