import type { SuccessDataAny } from "@kk-garden/shared/errors";
import type { Nullable, User } from "@kk-garden/shared/types";
import type { ClientSession, Mongoose } from "mongoose";
import type { Collection, ObjectId } from "mongodb";
import { parseUser } from "@/schemas/models/index.ts";
import {
  deriveUserStatus,
  type UserStatusSignals,
} from "@lib/auth/derive-user-status.ts";
import type { MongoService } from "@/services/mongo/mongo.service.ts";
import { getConfiguredMongoDatabase } from "@/services/mongo/mongo.repository.ts";
import { transactional } from "@/types/mongo.types.ts";
import { toMongoUserId } from "@/utils/to-mongo-user-id.ts";
import { Variables } from "@lib/variables/variables.ts";

const userVariables = Variables.of({
  "collection-name": "user",
} as const);

type BetterAuthUserDocument = {
  _id: ObjectId | string;
  email: string;
  role: string;
  banned?: boolean;
  banExpires?: Date | null;
  deletedAt?: Date | null;
  deactivated?: boolean;
};

export class UserRepository {
  constructor(private readonly mongoService: MongoService) {}

  getById = transactional(
    async (
      id: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<User>> => {
      return this.mongoService.execute<User>(
        async (db: Mongoose): Promise<User> => {
          const document: BetterAuthUserDocument | null =
            await this.getCollection(db).findOne(
              { _id: toMongoUserId(id) },
              { session: session ?? undefined },
            );

          if (!document) {
            throw new Error(`User with id ${id} was not found`);
          }

          return this.toDto(document);
        },
        "UserRepository.getById",
      );
    },
  );

  findByEmail = transactional(
    async (
      email: string,
      session: Nullable<ClientSession>,
    ): Promise<SuccessDataAny<{ user: Nullable<User> }>> => {
      return this.mongoService.execute<{ user: Nullable<User> }>(
        async (db: Mongoose): Promise<{ user: Nullable<User> }> => {
          const document: BetterAuthUserDocument | null =
            await this.getCollection(db).findOne(
              { email },
              { session: session ?? undefined },
            );
          return {
            user: document ? this.toDto(document) : null,
          };
        },
        "UserRepository.findByEmail",
      );
    },
  );

  private getCollection(db: Mongoose): Collection<BetterAuthUserDocument> {
    return getConfiguredMongoDatabase(db).collection<BetterAuthUserDocument>(
      userVariables.get("collection-name"),
    );
  }

  private toDto(document: BetterAuthUserDocument): User {
    const id: string = String(document._id);
    const statusSignals: UserStatusSignals = {
      deletedAt: document.deletedAt ?? null,
      banned: document.banned ?? false,
      deactivated: document.deactivated ?? false,
    };
    return parseUser({
      _id: id,
      authId: id,
      email: document.email,
      role: document.role,
      status: deriveUserStatus(statusSignals),
    });
  }
}
