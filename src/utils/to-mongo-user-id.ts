import { ObjectId } from "mongodb";

export const toMongoUserId = (userId: string): ObjectId | string =>
  ObjectId.isValid(userId) ? new ObjectId(userId) : userId;
