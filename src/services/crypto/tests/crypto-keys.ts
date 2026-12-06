import { generateKeyPairSync } from "node:crypto";

const pair = () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return {
    privateKey: privateKey
      .export({ type: "pkcs8", format: "pem" })
      .toString()
      .replace(/\n/g, "\\n"),
    publicKey: publicKey
      .export({ type: "spki", format: "pem" })
      .toString()
      .replace(/\n/g, "\\n"),
  };
};

export const testKeys = pair();
export const otherKeys = pair();

export const keyEnv = (keys: Record<string, string | null>) => ({
  getRawEnvValue: (name: string) => keys[name] ?? null,
  getFormattedEnvValue: (
    name: string,
    formatter: (value: string | null) => string | null,
  ) => formatter(keys[name] ?? null),
});

export const signature = {
  _id: "signature-1",
  value: "01JEXAMPLEULID000000000000",
  visualisationId: "visualisation-1",
  signatureProof: "",
  createdAt: "2026-12-06T10:00:00.000Z",
};

export const ownership = {
  _id: "ownership-1",
  userId: "user-1",
  signatureId: "signature-1",
  ownershipProof: "",
  assignedAt: "2026-12-06T10:00:00.000Z",
};
