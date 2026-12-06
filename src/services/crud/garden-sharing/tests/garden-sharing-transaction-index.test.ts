import { describe, expect, it } from "@jest/globals";
import {
  getGardenSharingRepository,
  getGardenSharingTransactionService,
} from "@/services/transactions/garden-sharing/index.ts";
import { GardenSharingRepository } from "../garden-sharing.repository.ts";
import { GardenSharingTransactionService } from "@/services/transactions/garden-sharing/garden-sharing-transaction.service.ts";

describe("garden sharing transaction singletons", () => {
  it("returns one repository", () => {
    expect(getGardenSharingRepository()).toBeInstanceOf(
      GardenSharingRepository,
    );
    expect(getGardenSharingRepository()).toBe(getGardenSharingRepository());
  });

  it("returns one transaction service", () => {
    expect(getGardenSharingTransactionService()).toBeInstanceOf(
      GardenSharingTransactionService,
    );
    expect(getGardenSharingTransactionService()).toBe(
      getGardenSharingTransactionService(),
    );
  });
});
