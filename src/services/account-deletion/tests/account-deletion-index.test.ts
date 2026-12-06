import { describe, expect, it } from "@jest/globals";
import {
  getAccountDeletionService,
  getAccountDeletionTombstoneService,
} from "../index.ts";
import { AccountDeletionService } from "../account-deletion.service.ts";
import { AccountDeletionTombstoneService } from "../tombstone/account-deletion-tombstone.service.ts";
import { getAccountDeletionTombstoneService as getTombstoneDirectly } from "../tombstone/index.ts";

describe("account deletion index", () => {
  it("returns an AccountDeletionService", () => {
    expect(getAccountDeletionService()).toBeInstanceOf(AccountDeletionService);
  });

  it("returns the same instance every time", () => {
    expect(getAccountDeletionService()).toBe(getAccountDeletionService());
  });

  it("passes on the tombstone service getter", () => {
    expect(getAccountDeletionTombstoneService()).toBeInstanceOf(
      AccountDeletionTombstoneService,
    );
    expect(getAccountDeletionTombstoneService()).toBe(getTombstoneDirectly());
  });
});
