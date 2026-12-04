import type { PayloadNormaliser } from "@/services/crypto/types.ts";
import type { Ownership } from "@kk-garden/shared/types";
import { OwnershipSchema } from "@kk-garden/shared/schemas";
import { cryptoRepositorySingleton } from "@/services/crypto/containers/crypto.container.ts";
import { createPayloadNormaliser } from "@/services/crypto/create-payload-normaliser.ts";
import { CryptoService } from "@/services/crypto/crypto.service.ts";

const ownershipPayloadNormaliser: PayloadNormaliser<Ownership> =
  createPayloadNormaliser(OwnershipSchema, (payload: Ownership): string[] => [
    `${payload.userId}`,
    `${payload.signatureId}`,
    `${new Date(payload.assignedAt).toISOString()}`,
  ]);

const ownershipCryptoServiceSingleton = new CryptoService<Ownership>(
  cryptoRepositorySingleton,
  ownershipPayloadNormaliser,
);

export const getOwnershipCryptoService = (): CryptoService<Ownership> => {
  return ownershipCryptoServiceSingleton;
};
