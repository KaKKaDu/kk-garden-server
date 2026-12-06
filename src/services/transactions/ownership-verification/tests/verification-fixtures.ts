import type { OwnershipVerificationResult } from "@kk-garden/shared/types";

const success = { status: "success" as const };

export const allVerified = (): OwnershipVerificationResult => ({
  userExists: { ...success },
  ownershipExists: { ...success },
  signatureExists: { ...success },
  visualisationExists: { ...success },
  ownershipProofVerified: { ...success },
  signatureProofVerified: { ...success },
  visualisationVerified: { ...success },
});
