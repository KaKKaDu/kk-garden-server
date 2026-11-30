import type { SuccessDataAny } from "@kk-garden/shared/errors";
import type { Nullable, Ownership } from "@kk-garden/shared/types";
import type { ClientSession, Model, Mongoose } from "mongoose";
import {
  OwnershipMongoSchema,
  parseOwnership,
} from "@/schemas/models/index.ts";
import type { MongoService } from "@/services/mongo/mongo.service.ts";
import type { CreateOwnershipPayload } from "@/services/crud/ownership/types.ts";
import { transactional, type DocumentLike } from "@/types/mongo.types.ts";

import { Variables } from "@lib/variables/variables.ts";

const ownershipVariables = Variables.of({
  "model-name": "Ownership",
  "collection-name": "ownerships",
} as const);

export class OwnershipRepository {
  constructor(private readonly mongoService: MongoService) {}

  private getModel(db: Mongoose): Model<Ownership> {
    const existingModel: Nullable<Model<Ownership>> = db.models[
      ownershipVariables.get("model-name")
    ] as Nullable<Model<Ownership>>;

    if (existingModel) {
      return existingModel;
    }

    return db.model<Ownership>(
      ownershipVariables.get("model-name"),
      OwnershipMongoSchema,
      ownershipVariables.get("collection-name"),
    );
  }

  private toDto(document: DocumentLike): Ownership {
    const raw = document.toObject({
      flattenMaps: true,
    }) as Omit<Ownership, "_id"> & { _id?: unknown };

    return parseOwnership({
      ...raw,
      _id: String(raw._id),
    });
  }

  getById = transactional(
    async (
      id: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<Ownership>> => {
      return this.mongoService.execute<Ownership>(
        async (db: Mongoose): Promise<Ownership> => {
          const model: Model<Ownership> = this.getModel(db);
          const query = model.findById(id);
          if (session) {
            query.session(session);
          }
          const document: DocumentLike | null = await query.exec();

          if (!document) {
            throw new Error(`Ownership with id ${id} was not found`);
          }

          return this.toDto(document);
        },
        "OwnershipRepository.getById",
      );
    },
  );

  getByUserId = transactional(
    async (
      userId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<Ownership>> => {
      return this.mongoService.execute<Ownership>(
        async (db: Mongoose): Promise<Ownership> => {
          const model: Model<Ownership> = this.getModel(db);
          const query = model.findOne({ userId });
          if (session) {
            query.session(session);
          }
          const document: DocumentLike | null = await query.exec();

          if (!document) {
            throw new Error(`Ownership with userId ${userId} was not found`);
          }

          return this.toDto(document);
        },
        "OwnershipRepository.getByUserId",
      );
    },
  );

  hasOwnershipForUser = transactional(
    async (
      userId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ exists: boolean }>> => {
      return this.mongoService.execute<{ exists: boolean }>(
        async (db: Mongoose): Promise<{ exists: boolean }> => {
          const query = this.getModel(db).exists({ userId });
          if (session) {
            query.session(session);
          }
          return { exists: (await query.exec()) !== null };
        },
        "OwnershipRepository.hasOwnershipForUser",
      );
    },
  );

  getBySignatureId = transactional(
    async (
      signatureId: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<Ownership>> => {
      return this.mongoService.execute<Ownership>(
        async (db: Mongoose): Promise<Ownership> => {
          const model: Model<Ownership> = this.getModel(db);
          const query = model.findOne({ signatureId });
          if (session) {
            query.session(session);
          }
          const document: DocumentLike | null = await query.exec();

          if (!document) {
            throw new Error(
              `Ownership with signatureId ${signatureId} was not found`,
            );
          }

          return this.toDto(document);
        },
        "OwnershipRepository.getBySignatureId",
      );
    },
  );

  create = transactional(
    async (
      payload: CreateOwnershipPayload,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<Ownership>> => {
      return this.mongoService.execute<Ownership>(
        async (db: Mongoose): Promise<Ownership> => {
          const dto: Ownership = parseOwnership(payload);
          const model: Model<Ownership> = this.getModel(db);
          const entity = new model(dto);
          const document: DocumentLike = session
            ? await entity.save({ session })
            : await entity.save();
          return this.toDto(document);
        },
        "OwnershipRepository.create",
      );
    },
  );

  delete = transactional(
    async (
      id: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<Ownership>> => {
      return this.mongoService.execute<Ownership>(
        async (db: Mongoose): Promise<Ownership> => {
          const model: Model<Ownership> = this.getModel(db);
          const query = model.findByIdAndDelete(id);
          if (session) {
            query.session(session);
          }
          const document: DocumentLike | null = await query.exec();

          if (!document) {
            throw new Error(`Ownership with id ${id} was not found`);
          }

          return this.toDto(document);
        },
        "OwnershipRepository.delete",
      );
    },
  );
}
