import { describe, expect, it } from "@jest/globals";
import { getAccountDeletionTombstoneService } from "../tombstone/index.ts";
import { AccountDeletionTombstoneService } from "../tombstone/account-deletion-tombstone.service.ts";

describe("getAccountDeletionTombstoneService", () => {
  it("returns an AccountDeletionTombstoneService", () => {
    expect(getAccountDeletionTombstoneService()).toBeInstanceOf(
      AccountDeletionTombstoneService,
    );
  });

  it("returns the same instance every time", () => {
    expect(getAccountDeletionTombstoneService()).toBe(
      getAccountDeletionTombstoneService(),
    );
  });
});
