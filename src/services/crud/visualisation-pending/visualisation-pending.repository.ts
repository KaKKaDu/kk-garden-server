import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";
import type {
  Nullable,
  VisualisationPendingDto,
} from "@kk-garden/shared/types";
import type { ClientSession, Model, Mongoose } from "mongoose";
import { RateLimiterMongo } from "rate-limiter-flexible";
import {
  parseVisualisationPendingDto,
  VisualisationPendingDtoMongoSchema,
} from "@/schemas/models/index.ts";
import type { MongoService } from "@/services/mongo/mongo.service.ts";
import { getConfiguredMongoDatabase } from "@/services/mongo/mongo.repository.ts";
import type { CreateVisualisationPendingPayload } from "@/services/crud/visualisation-pending/types.ts";
import { transactional, type DocumentLike } from "@/types/mongo.types.ts";
import { consumeRateLimit } from "@/utils/consume-rate-limit.ts";
import { Variables } from "@lib/variables/variables.ts";

const visualisationPendingVariables = Variables.of({
  "model-name": "VisualisationPendingDto",
  "collection-name": "visualisations_pending",
  "rate-collection-name": "garden_generation_limits",
  "rate-key-prefix": "garden-generation",
  "rate-points": 10,
  "rate-duration-seconds": 60,
} as const);

export class VisualisationPendingRepository {
  private generationLimiter?: RateLimiterMongo;

  constructor(private readonly mongoService: MongoService) {}

  initialize(): Promise<SuccessDataAny<{ ready: true }>> {
    return this.mongoService.execute(
      async (db: Mongoose): Promise<{ ready: true }> => {
        await this.getModel(db).createIndexes();
        this.generationLimiter = new RateLimiterMongo({
          storeClient: getConfiguredMongoDatabase(db),
          tableName: visualisationPendingVariables.get("rate-collection-name"),
          keyPrefix: visualisationPendingVariables.get("rate-key-prefix"),
          points: visualisationPendingVariables.get("rate-points"),
          duration: visualisationPendingVariables.get("rate-duration-seconds"),
          disableIndexesCreation: true,
        });
        await this.generationLimiter.createIndexes();
        return { ready: true };
      },
      "VisualisationPendingRepository.initialize",
      false,
    );
  }

  consumeGenerationLimit(
    ownerId: string,
  ): Promise<SuccessDataAny<{ consumed: true }>> {
    return this.mongoService.execute(async (): Promise<{ consumed: true }> => {
      return consumeRateLimit(this.generationLimiter, ownerId, {
        notReady: "Garden generation is not ready",
        limitReached: "Too many new gardens requested; try again in a minute",
        unavailable: "Garden generation rate limiter is unavailable",
      });
    }, "VisualisationPendingRepository.consumeGenerationLimit");
  }

  getByPendingIdAndVisualisationId = transactional(
    async (
      ownerId: string,
      pendingId: string,
      visualisationId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<VisualisationPendingDto>> => {
      return this.mongoService.execute<VisualisationPendingDto>(
        async (db: Mongoose): Promise<VisualisationPendingDto> => {
          const model: Model<VisualisationPendingDto> = this.getModel(db);
          const query = model.findOne({
            ownerId,
            pendingId,
            _id: visualisationId,
          });
          if (session) {
            query.session(session);
          }
          const document: DocumentLike | null = await query.exec();

          if (!document) {
            throw new AppError({
              status: 404,
              message: "Pending visualisation not found",
            });
          }

          return this.toDto(document);
        },
        "VisualisationPendingRepository.getByPendingIdAndVisualisationId",
      );
    },
  );

  existsByPendingIdAndVisualisationId = transactional(
    async (
      ownerId: string,
      pendingId: string,
      visualisationId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ exists: boolean }>> => {
      return this.mongoService.execute<{ exists: boolean }>(
        async (db: Mongoose): Promise<{ exists: boolean }> => {
          const model: Model<VisualisationPendingDto> = this.getModel(db);
          const query = model
            .findOne({ ownerId, pendingId, _id: visualisationId })
            .select({ _id: 1 });
          if (session) {
            query.session(session);
          }
          const document: DocumentLike | null = await query.exec();

          return { exists: document !== null };
        },
        "VisualisationPendingRepository.existsByPendingIdAndVisualisationId",
      );
    },
  );

  create = transactional(
    async (
      payload: CreateVisualisationPendingPayload,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<VisualisationPendingDto>> => {
      return this.mongoService.execute<VisualisationPendingDto>(
        async (db: Mongoose): Promise<VisualisationPendingDto> => {
          const dto: VisualisationPendingDto =
            parseVisualisationPendingDto(payload);
          const model: Model<VisualisationPendingDto> = this.getModel(db);
          const entity = new model(dto);
          const document: DocumentLike = session
            ? await entity.save({ session })
            : await entity.save();

          return this.toDto(document);
        },
        "VisualisationPendingRepository.create",
      );
    },
  );

  deleteByPendingId = transactional(
    async (
      ownerId: string,
      pendingId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<VisualisationPendingDto[]>> => {
      return this.mongoService.execute<VisualisationPendingDto[]>(
        async (db: Mongoose): Promise<VisualisationPendingDto[]> => {
          const model: Model<VisualisationPendingDto> = this.getModel(db);
          const filter = { ownerId, pendingId };
          const findQuery = model.find(filter);
          if (session) {
            findQuery.session(session);
          }
          const documents: DocumentLike[] = await findQuery.exec();
          const mapped: VisualisationPendingDto[] = documents.map(
            (document: DocumentLike): VisualisationPendingDto =>
              this.toDto(document),
          );

          if (mapped.length === 0) {
            return mapped;
          }

          const deleteQuery = model.deleteMany(filter);
          if (session) {
            deleteQuery.session(session);
          }
          await deleteQuery.exec();

          return mapped;
        },
        "VisualisationPendingRepository.deleteByPendingId",
      );
    },
  );

  deleteByOwnerId(
    ownerId: string,
    session: ClientSession,
  ): Promise<SuccessDataAny<{ deleted: true }>> {
    return this.mongoService.execute(
      async (connection: Mongoose): Promise<{ deleted: true }> => {
        await getConfiguredMongoDatabase(connection)
          .collection(visualisationPendingVariables.get("collection-name"))
          .deleteMany({ ownerId }, { session });
        return { deleted: true };
      },
      "VisualisationPendingRepository.deleteByOwnerId",
    );
  }

  private getModel(db: Mongoose): Model<VisualisationPendingDto> {
    const existingModel: Nullable<Model<VisualisationPendingDto>> = db.models[
      visualisationPendingVariables.get("model-name")
    ] as Nullable<Model<VisualisationPendingDto>>;

    if (existingModel) {
      return existingModel;
    }

    return db.model<VisualisationPendingDto>(
      visualisationPendingVariables.get("model-name"),
      VisualisationPendingDtoMongoSchema,
      visualisationPendingVariables.get("collection-name"),
    );
  }

  private toDto(document: DocumentLike): VisualisationPendingDto {
    const raw = document.toObject({
      flattenMaps: true,
    }) as Omit<VisualisationPendingDto, "_id"> & { _id?: unknown };

    return parseVisualisationPendingDto({
      ...raw,
      _id: String(raw._id),
    });
  }
}
