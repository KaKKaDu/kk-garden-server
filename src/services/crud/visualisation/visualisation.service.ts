import { handleError, type SuccessDataAny } from "@kk-garden/shared/errors";
import type {
  GardenDrawData,
  GardenDrawDataDto,
  Nullable,
  VisualisationDto,
} from "@kk-garden/shared/types";
import type { ClientSession } from "mongoose";
import type { VisualisationRepository } from "@/services/crud/visualisation/visualisation.repository.ts";
import type { CreateVisualisationPayload } from "@/services/crud/visualisation/types.ts";
import { gardenDrawDataTransformer } from "@kk-garden/shared/transformers";
import { generateGardenDrawDataReport } from "@lib/generations/reports/garden-draw-data-report.ts";
import { transactional } from "@/types/mongo.types.ts";
import crypto from "node:crypto";
import { getEnvService } from "@/services/env/index.ts";

const visualisationHashPrefix = "v2_";
const visualisationHashDomain = "kk-garden-visualisation:v2\u0000";
const visualisationHashIdPattern = /^v2_[0-9a-f]{64}$/;

const parseVisualisationHashId = (hashId: string): string | null => {
  const match: RegExpExecArray | null = visualisationHashIdPattern.exec(hashId);
  return match?.[0] ?? null;
};

export class VisualisationService {
  constructor(private readonly repository: VisualisationRepository) {}

  resolveHashId(data: GardenDrawDataDto): SuccessDataAny<string> {
    try {
      const secret: Nullable<string> = getEnvService().getRawEnvValue(
        "VISUALISATION_HASH_SECRET",
      );
      if (!secret) {
        throw new Error("VISUALISATION_HASH_SECRET is not configured");
      }

      const drawData: Nullable<GardenDrawData> =
        gardenDrawDataTransformer.fromDto(data);
      if (!drawData) {
        throw new Error("Invalid data");
      }

      const digest: string = crypto
        .createHmac("sha256", secret)
        .update(visualisationHashDomain)
        .update(generateGardenDrawDataReport(drawData))
        .digest("hex");
      const hashId: string = `${visualisationHashPrefix}${digest}`;
      return { success: true, data: hashId };
    } catch (e: unknown) {
      return handleError<string>(e);
    }
  }

  getById = transactional(
    async (
      id: string,
      log: boolean = true,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<VisualisationDto>> => {
      return this.repository.getById(id, log, session);
    },
  );

  existsById = transactional(
    async (
      id: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ exists: boolean }>> => {
      return this.repository.existsById(id, session);
    },
  );

  create = transactional(
    async (
      payload: CreateVisualisationPayload,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<VisualisationDto>> => {
      return this.repository.create(payload, session);
    },
  );

  delete = transactional(
    async (
      id: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<VisualisationDto>> => {
      return this.repository.delete(id, session);
    },
  );

  createFromData = transactional(
    async (
      data: GardenDrawDataDto,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<VisualisationDto>> => {
      try {
        const hashIdResult: SuccessDataAny<string> = this.resolveHashId(data);
        if (!hashIdResult.success || !hashIdResult.data) {
          throw new Error("Failed to resolve hash id");
        }
        const hashId: string = hashIdResult.data;

        const sameVisualisationExists: SuccessDataAny<VisualisationDto> =
          await this.getById(hashId, false, session);

        if (sameVisualisationExists.success) {
          throw new Error("Visualisation already exists");
        }

        const payload: CreateVisualisationPayload = {
          _id: hashId,
          data,
          createdAt: new Date(),
        };

        return this.create(payload, session);
      } catch (e: unknown) {
        return handleError(e);
      }
    },
  );

  verify(hashId: string, data: GardenDrawDataDto): SuccessDataAny {
    try {
      if (!parseVisualisationHashId(hashId)) {
        throw new Error("Invalid version 2 visualisation hash ID");
      }

      const hashIdResult: SuccessDataAny<string> = this.resolveHashId(data);
      if (!hashIdResult.success || !hashIdResult.data) {
        throw new Error("Failed to resolve hash id");
      }

      if (hashIdResult.data !== hashId) {
        throw new Error("Hash id verification failed");
      }

      return { success: true };
    } catch (e: unknown) {
      return handleError(e);
    }
  }
}
