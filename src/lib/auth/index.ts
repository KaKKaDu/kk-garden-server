import type { SuccessDataAny } from "@kk-garden/shared/errors";
import { createAuthInstance, type AuthInstance } from "@lib/auth/auth.ts";

const globalWithAuth = globalThis as unknown as {
  authInstancePromise: Promise<SuccessDataAny<AuthInstance>> | undefined;
};

export const getAuthService = (): Promise<SuccessDataAny<AuthInstance>> => {
  if (!globalWithAuth.authInstancePromise) {
    globalWithAuth.authInstancePromise = createAuthInstance();
  }
  return globalWithAuth.authInstancePromise;
};
