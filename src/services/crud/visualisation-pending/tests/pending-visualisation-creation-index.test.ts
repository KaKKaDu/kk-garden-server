import { describe, expect, it } from "@jest/globals";
import { getPendingVisualisationCreationService } from "@/services/transactions/pending-visualisation-creation/index.ts";
import { PendingVisualisationCreationService } from "@/services/transactions/pending-visualisation-creation/pending-visualisation-creation.service.ts";

describe("getPendingVisualisationCreationService", () => {
  it("returns a PendingVisualisationCreationService", () => {
    expect(getPendingVisualisationCreationService()).toBeInstanceOf(
      PendingVisualisationCreationService,
    );
  });

  it("returns the same instance every time", () => {
    expect(getPendingVisualisationCreationService()).toBe(
      getPendingVisualisationCreationService(),
    );
  });
});
