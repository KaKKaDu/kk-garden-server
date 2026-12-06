export const fakeAccountId = "0123456789abcdef0123456789abcdef";

export const createFakeEnv = (): Record<string, string> => ({
  MONGODB_DB_NAME: "garden-test",
  MONGODB_URI: "mongodb://localhost:27017",
  VISUALISATION_HASH_SECRET: "test-secret-test-secret-test-secret",
  SIGNATURE_PRIVATE_KEY: "test-private-key",
  SIGNATURE_PUBLIC_KEY: "test-public-key",
  BETTER_AUTH_SECRET: "test-auth-secret-test-auth-secret",
  BETTER_AUTH_URL: "http://localhost:8090",
  GOOGLE_CLIENT_ID: "test-google-id",
  GOOGLE_CLIENT_SECRET: "test-google-secret",
  GITHUB_CLIENT_ID: "test-github-id",
  GITHUB_CLIENT_SECRET: "test-github-secret",
  CLIENT_ORIGINS: "http://localhost:3000",
  EMAIL_FROM: "garden@example.com",
  RESEND_API_KEY: "test-resend-key",
  R2_ACCOUNT_ID: fakeAccountId,
  R2_ENDPOINT: `https://${fakeAccountId}.r2.cloudflarestorage.com`,
  R2_BUCKET_NAME: "garden-avatars",
  R2_ACCESS_KEY_ID: "test-access-key",
  R2_SECRET_ACCESS_KEY: "test-secret-key",
});

export class ExitCalled extends Error {
  public constructor(public readonly code: number | string | null | undefined) {
    super(`process.exit(${String(code)})`);
  }
}
