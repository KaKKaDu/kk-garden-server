import type { Mongoose } from "mongoose";
import type {
  OwnershipVerificationResult,
  OwnershipVerificationPoint,
  UserId,
  Ownership,
  Signature,
  VisualisationDto,
} from "@kk-garden/shared/types";
import type { SuccessDataAny } from "@kk-garden/shared/errors";
import type { MongoService } from "@/services/mongo/mongo.service.ts";
import type { OwnershipService } from "@/services/crud/ownership/ownership.service.ts";
import type { SignatureService } from "@/services/crud/signature/signature.service.ts";
import type { VisualisationService } from "@/services/crud/visualisation/visualisation.service.ts";
import type { UserService } from "@/services/crud/user/user.service.ts";
import type { CryptoService } from "@/services/crypto/crypto.service.ts";
import { runInTransaction } from "@/utils/run-in-transaction.ts";

type VerificationPointKey = keyof OwnershipVerificationResult;

export class OwnershipVerificationService {
  constructor(
    private readonly mongoService: MongoService,
    private readonly ownershipService: OwnershipService,
    private readonly signatureService: SignatureService,
    private readonly visualisationService: VisualisationService,
    private readonly userService: UserService,
    private readonly ownershipCryptoService: CryptoService<Ownership>,
    private readonly signatureCryptoService: CryptoService<Signature>,
  ) {}

  public isFullyVerified(result: OwnershipVerificationResult): boolean {
    return Object.values(result).every(
      (point): boolean => point.status === "success",
    );
  }

  public getVerificationPercentage(
    result: OwnershipVerificationResult,
  ): number {
    const points: OwnershipVerificationPoint[] = Object.values(result);
    const successfulPoints: number = points.filter(
      (point: OwnershipVerificationPoint): boolean =>
        point.status === "success",
    ).length;

    return Math.round((successfulPoints / points.length) * 100);
  }

  public async verifyOwnership(
    userId: UserId,
  ): Promise<SuccessDataAny<OwnershipVerificationResult>> {
    return this.mongoService.execute(
      (db: Mongoose): Promise<OwnershipVerificationResult> =>
        runInTransaction(
          db,
          "Transaction failed",
          async (session): Promise<OwnershipVerificationResult> => {
            const successPoint: OwnershipVerificationPoint = {
              status: "success",
            };
            const verificationResult: OwnershipVerificationResult = {
              userExists: { ...successPoint },
              ownershipExists: { ...successPoint },
              signatureExists: { ...successPoint },
              visualisationExists: { ...successPoint },
              ownershipProofVerified: { ...successPoint },
              signatureProofVerified: { ...successPoint },
              visualisationVerified: { ...successPoint },
            };

            const userResult = await this.userService.getById(userId, session);
            if (!userResult.success || !userResult.data) {
              verificationResult.userExists = {
                status: "failed",
                error: "User not found",
              };
              this.blockPoints(
                verificationResult,
                [
                  "ownershipExists",
                  "signatureExists",
                  "visualisationExists",
                  "ownershipProofVerified",
                  "signatureProofVerified",
                  "visualisationVerified",
                ],
                "userExists",
              );
              return verificationResult;
            }

            const ownershipResult = await this.ownershipService.getByUserId(
              userId,
              session,
            );
            if (!ownershipResult.success || !ownershipResult.data) {
              verificationResult.ownershipExists = {
                status: "failed",
                error: "Ownership for user not found",
              };
              this.blockPoints(
                verificationResult,
                [
                  "signatureExists",
                  "visualisationExists",
                  "ownershipProofVerified",
                  "signatureProofVerified",
                  "visualisationVerified",
                ],
                "ownershipExists",
              );
              return verificationResult;
            }
            const ownership: Ownership = ownershipResult.data;

            let signature: Signature | undefined;
            const signatureResult = await this.signatureService.getById(
              ownership.signatureId,
              session,
            );
            if (!signatureResult.success || !signatureResult.data) {
              verificationResult.signatureExists = {
                status: "failed",
                error: "Signature not found",
              };
              this.blockPoints(
                verificationResult,
                ["visualisationExists", "signatureProofVerified"],
                "signatureExists",
              );
              this.blockPoints(
                verificationResult,
                ["visualisationVerified"],
                "visualisationExists",
              );
            } else {
              signature = signatureResult.data;
            }

            let visualisation: VisualisationDto | undefined;
            if (signature) {
              const visualisationResult =
                await this.visualisationService.getById(
                  signature.visualisationId,
                  true,
                  session,
                );
              if (!visualisationResult.success || !visualisationResult.data) {
                verificationResult.visualisationExists = {
                  status: "failed",
                  error: "Visualisation not found",
                };
                this.blockPoints(
                  verificationResult,
                  ["visualisationVerified"],
                  "visualisationExists",
                );
              } else {
                visualisation = visualisationResult.data;
              }
            }

            const ownershipProofResult =
              this.ownershipCryptoService.verifyProofSignature(
                ownership,
                ownership.ownershipProof,
              );
            if (!ownershipProofResult.success) {
              verificationResult.ownershipProofVerified = {
                status: "failed",
                error: "Ownership proof verification failed",
              };
            }

            if (signature) {
              const signatureProofResult =
                this.signatureCryptoService.verifyProofSignature(
                  signature,
                  signature.signatureProof,
                );
              if (!signatureProofResult.success) {
                verificationResult.signatureProofVerified = {
                  status: "failed",
                  error: "Signature proof verification failed",
                };
              }
            }

            if (visualisation) {
              const visualisationVerifyResult =
                this.visualisationService.verify(
                  visualisation._id,
                  visualisation.data,
                );
              if (!visualisationVerifyResult.success) {
                verificationResult.visualisationVerified = {
                  status: "failed",
                  error: "Visualisation verification failed",
                };
              }
            }

            return verificationResult;
          },
        ),
      "OwnershipVerificationService.verifyOwnership",
    );
  }

  private blockPoints(
    result: OwnershipVerificationResult,
    keys: VerificationPointKey[],
    blockedByKey: VerificationPointKey,
  ): void {
    for (const key of keys) {
      result[key] = {
        status: "blocked",
        error: `Blocked by ${blockedByKey}`,
      };
    }
  }
}
