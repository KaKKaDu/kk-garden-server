import { describe, expect, it } from "@jest/globals";
import { EnvService } from "../env.service.ts";
import { getEnvService } from "../index.ts";

describe("getEnvService", () => {
  it("returns an EnvService", () => {
    expect(getEnvService()).toBeInstanceOf(EnvService);
  });

  it("returns the same instance every time", () => {
    expect(getEnvService()).toBe(getEnvService());
  });
});
