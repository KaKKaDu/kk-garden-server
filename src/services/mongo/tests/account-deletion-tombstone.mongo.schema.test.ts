import { describe, expect, it } from "@jest/globals";
import {
  ACCOUNT_DELETION_TOMBSTONE_COLLECTION,
  AccountDeletionTombstoneSchema,
} from "../../../schemas/models/account-deletion-tombstone.mongo.schema.ts";

describe("account deletion tombstone schema", () => {
  it("names its collection", () => {
    expect(ACCOUNT_DELETION_TOMBSTONE_COLLECTION).toBe(
      "account_deletion_tombstones",
    );
  });

  it("accepts a user id and a deletion date", () => {
    expect(
      AccountDeletionTombstoneSchema.safeParse({
        userId: "u1",
        deletedAt: new Date(),
      }).success,
    ).toBe(true);
  });

  it("rejects a date given as text and extra fields", () => {
    expect(
      AccountDeletionTombstoneSchema.safeParse({
        userId: "u1",
        deletedAt: "2026-12-06",
      }).success,
    ).toBe(false);
    expect(
      AccountDeletionTombstoneSchema.safeParse({
        userId: "u1",
        deletedAt: new Date(),
        email: "x",
      }).success,
    ).toBe(false);
  });
});
