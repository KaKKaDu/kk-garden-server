import type { SuccessDataAny } from "@kk-garden/shared/errors";
import type {
  GardenDrawDataDto,
  VisualisationPendingDto,
} from "@kk-garden/shared/types";
import type { VisualisationPendingService } from "@/services/crud/visualisation-pending/visualisation-pending.service.ts";
import type { MongoService } from "@/services/mongo/mongo.service.ts";
import type { Mongoose } from "mongoose";
import type { AccountDeletionTombstoneService } from "@/services/account-deletion/tombstone/account-deletion-tombstone.service.ts";
import { runInTransaction } from "@/utils/run-in-transaction.ts";

export class PendingVisualisationCreationService {
  constructor(
    private readonly visualisationPendingService: VisualisationPendingService,
    private readonly mongoService: MongoService,
    private readonly tombstones: AccountDeletionTombstoneService,
  ) {}

  async createPendingVisualisationsTransaction(
    ownerId: string,
    pendingId: string,
    generations: GardenDrawDataDto[],
  ): Promise<SuccessDataAny<VisualisationPendingDto[]>> {
    return this.mongoService.execute(
      (db: Mongoose): Promise<VisualisationPendingDto[]> =>
        runInTransaction(
          db,
          "Pending visualisation init transaction failed",
          async (session): Promise<VisualisationPendingDto[]> => {
            await this.tombstones.assertMutationAllowed(ownerId, session);
            const pendingVisualisations: VisualisationPendingDto[] = [];

            for (const generation of generations) {
              const createResult: SuccessDataAny<VisualisationPendingDto> =
                await this.visualisationPendingService.createFromData(
                  ownerId,
                  pendingId,
                  generation,
                  session,
                );

              if (!createResult.success || !createResult.data) {
                throw new Error(
                  "Pending visualisation creation in transaction failed",
                );
              }

              pendingVisualisations.push(createResult.data);
            }

            return pendingVisualisations;
          },
        ),
      "PendingVisualisationCreationService.createPendingVisualisationsTransaction",
    );
  }
}
