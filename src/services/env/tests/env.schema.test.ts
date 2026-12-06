import { describe, expect, it } from "@jest/globals";
import {
  avatarStorageEnvSchema,
  serverEnvSchema,
} from "@/../env-vars/env.schema.ts";
import { createFakeEnv, fakeAccountId } from "./fake-env.ts";

describe("server env schema", () => {
  it("accepts a complete set of settings", () => {
    expect(serverEnvSchema.safeParse(createFakeEnv()).success).toBe(true);
  });

  it("names a missing setting in the error", () => {
    const { MONGODB_URI: _uri, ...env } = createFakeEnv();
    const result = serverEnvSchema.safeParse(env);

    expect(result.success).toBe(false);
    expect(
      result.error?.issues.some((issue) => issue.path.includes("MONGODB_URI")),
    ).toBe(true);
  });

  it("requires secrets of at least 32 characters", () => {
    expect(
      serverEnvSchema.safeParse({
        ...createFakeEnv(),
        BETTER_AUTH_SECRET: "short",
      }).success,
    ).toBe(false);
    expect(
      serverEnvSchema.safeParse({
        ...createFakeEnv(),
        VISUALISATION_HASH_SECRET: "short",
      }).success,
    ).toBe(false);
  });

  it("accepts only true or false for mock payments", () => {
    expect(
      serverEnvSchema.safeParse({
        ...createFakeEnv(),
        MOCK_PAYMENTS_ENABLED: "true",
      }).success,
    ).toBe(true);
    expect(
      serverEnvSchema.safeParse({
        ...createFakeEnv(),
        MOCK_PAYMENTS_ENABLED: "yes",
      }).success,
    ).toBe(false);
  });

  it("accepts the R2 endpoint of each jurisdiction", () => {
    ["", ".eu", ".us", ".fedramp"].forEach((jurisdiction: string) => {
      const env = {
        ...createFakeEnv(),
        R2_ENDPOINT: `https://${fakeAccountId}${jurisdiction}.r2.cloudflarestorage.com`,
      };

      expect(avatarStorageEnvSchema.safeParse(env).success).toBe(true);
    });
  });

  it("rejects an R2 endpoint of another account or with a trailing slash", () => {
    const otherAccount = `https://${"f".repeat(32)}.r2.cloudflarestorage.com`;

    expect(
      avatarStorageEnvSchema.safeParse({
        ...createFakeEnv(),
        R2_ENDPOINT: otherAccount,
      }).success,
    ).toBe(false);
    expect(
      avatarStorageEnvSchema.safeParse({
        ...createFakeEnv(),
        R2_ENDPOINT: `${createFakeEnv().R2_ENDPOINT}/`,
      }).success,
    ).toBe(false);
  });

  it("rejects bucket names with capitals or a dash at the end", () => {
    expect(
      avatarStorageEnvSchema.safeParse({
        ...createFakeEnv(),
        R2_BUCKET_NAME: "Garden",
      }).success,
    ).toBe(false);
    expect(
      avatarStorageEnvSchema.safeParse({
        ...createFakeEnv(),
        R2_BUCKET_NAME: "garden-",
      }).success,
    ).toBe(false);
  });
});
