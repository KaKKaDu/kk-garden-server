import { handleError, type SuccessDataAny } from "@kk-garden/shared/errors";
import type { ZodType } from "zod";
import type { PayloadNormaliser } from "@/services/crypto/types.ts";

export const createPayloadNormaliser =
  <Payload>(
    schema: ZodType,
    getParts: (payload: Payload) => string[],
  ): PayloadNormaliser<Payload> =>
  (payload: Payload): SuccessDataAny<string> => {
    try {
      if (!schema.safeParse(payload).success) {
        throw new Error("Invalid payload");
      }
      return { success: true, data: getParts(payload).join("|") };
    } catch (e: unknown) {
      return handleError(e);
    }
  };
