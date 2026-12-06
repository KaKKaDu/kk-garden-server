import { getMongoService } from "@/services/mongo/index.ts";
import { AccountDeletionRepository } from "@/services/account-deletion/account-deletion.repository.ts";
import { AccountDeletionService } from "@/services/account-deletion/account-deletion.service.ts";
import { getAccountDeletionTombstoneService } from "@/services/account-deletion/tombstone/index.ts";
import { getAvatarCleanupService } from "@/services/avatar/avatar-cleanup/index.ts";
import { getProfileLookupService } from "@/services/crud/profile-lookup/index.ts";
import { getGardenSharingRepository } from "@/services/transactions/garden-sharing/index.ts";
import { getGardenPaymentRepository } from "@/services/crud/garden-payment/index.ts";
import { OwnershipRepository } from "@/services/crud/ownership/ownership.repository.ts";
import { ProfileRepository } from "@/services/crud/profile/profile.repository.ts";
import { SignatureRepository } from "@/services/crud/signature/signature.repository.ts";
import { VisualisationRepository } from "@/services/crud/visualisation/visualisation.repository.ts";
import { VisualisationPendingRepository } from "@/services/crud/visualisation-pending/visualisation-pending.repository.ts";

let deletionServiceSingleton: AccountDeletionService | undefined;

export const getAccountDeletionService = (): AccountDeletionService => {
  if (!deletionServiceSingleton) {
    const mongoService = getMongoService();
    deletionServiceSingleton = new AccountDeletionService(
      mongoService,
      new AccountDeletionRepository(mongoService),
      getAccountDeletionTombstoneService(),
      getAvatarCleanupService(),
      getProfileLookupService(),
      getGardenSharingRepository(),
      getGardenPaymentRepository(),
      {
        ownerships: new OwnershipRepository(mongoService),
        signatures: new SignatureRepository(mongoService),
        visualisations: new VisualisationRepository(mongoService),
        pendingVisualisations: new VisualisationPendingRepository(mongoService),
        profiles: new ProfileRepository(mongoService),
      },
    );
  }
  return deletionServiceSingleton;
};

export { getAccountDeletionTombstoneService };
