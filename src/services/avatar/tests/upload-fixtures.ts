import type { Mongoose } from "mongoose";
import type { MongoRepository } from "@/services/mongo/mongo.repository.ts";
import { MongoService } from "@/services/mongo/mongo.service.ts";

export const stagingKey =
  "avatars/staging/123e4567-e89b-42d3-a456-426614174000";
export const finalKey =
  "avatars/final/123e4567-e89b-42d3-a456-426614174001.webp";
export const otherFinalKey =
  "avatars/final/123e4567-e89b-42d3-a456-426614174002.webp";

const minute = 60_000;

export const pendingUpload = (overrides: object = {}) => {
  const now = Date.now();
  return {
    _id: "upload-1",
    ownerId: "user-1",
    stagingObjectKey: stagingKey,
    contentType: "image/png" as const,
    byteSize: 4,
    createdAt: new Date(now - minute),
    updatedAt: new Date(now - minute),
    expiresAt: new Date(now + 10 * minute),
    state: "pending" as const,
    attempts: 0,
    retryAt: new Date(now - minute),
    ...overrides,
  };
};

export const processingUpload = (leaseExpiresAt: Date, overrides = {}) => {
  const now = Date.now();
  const { retryAt: _retryAt, ...base } = pendingUpload();
  void _retryAt;
  return {
    ...base,
    updatedAt: new Date(now - 30_000),
    state: "processing" as const,
    attempts: 1,
    claim: {
      token: "claim-1",
      claimedAt: new Date(now - 30_000),
      leaseExpiresAt,
    },
    candidateObjectKey: finalKey,
    ...overrides,
  };
};

export const completedUpload = () => {
  const now = Date.now();
  const { retryAt: _retryAt, ...base } = pendingUpload();
  void _retryAt;
  return {
    ...base,
    updatedAt: new Date(now - 10_000),
    state: "completed" as const,
    attempts: 1,
    result: {
      objectKey: finalKey,
      width: 256,
      height: 256,
      committedAt: new Date(now - 10_000),
    },
  };
};

export const createMongoService = (connection: object): MongoService =>
  new MongoService({
    getConnection: async () => ({
      success: true,
      data: connection as Mongoose,
    }),
  } as unknown as MongoRepository);
