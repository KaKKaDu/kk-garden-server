import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

export const toResultError = <T extends object>(
  result: SuccessDataAny<T>,
  fallback: string,
): AppError => {
  const error = result.success ? undefined : result.errors[0];
  return new AppError({
    status: error?.status ?? 503,
    message: error?.message ?? fallback,
  });
};

export const requireData = <T extends object>(
  result: SuccessDataAny<T>,
  fallback: string,
): T => {
  if (!result.success || !result.data) {
    throw toResultError(result, fallback);
  }
  return result.data;
};
