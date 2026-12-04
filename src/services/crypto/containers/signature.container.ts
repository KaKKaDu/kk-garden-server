import type { PayloadNormaliser } from "@/services/crypto/types.ts";
import type { Signature } from "@kk-garden/shared/types";
import { SignatureSchema } from "@kk-garden/shared/schemas";
import { createPayloadNormaliser } from "@/services/crypto/create-payload-normaliser.ts";
import { CryptoService } from "@/services/crypto/crypto.service.ts";
import { cryptoRepositorySingleton } from "@/services/crypto/containers/crypto.container.ts";

const signaturePayloadNormaliser: PayloadNormaliser<Signature> =
  createPayloadNormaliser(SignatureSchema, (payload: Signature): string[] => [
    `${payload.value}`,
    `${payload.visualisationId}`,
    `${new Date(payload.createdAt).toISOString()}`,
  ]);

const signatureCryptoServiceSingleton = new CryptoService<Signature>(
  cryptoRepositorySingleton,
  signaturePayloadNormaliser,
);

export const getSignatureCryptoService = (): CryptoService<Signature> => {
  return signatureCryptoServiceSingleton;
};
