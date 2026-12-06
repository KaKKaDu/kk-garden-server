import { describe, expect, it } from "@jest/globals";
import { getVisualisationPendingService } from "../index.ts";
import { VisualisationPendingService } from "../visualisation-pending.service.ts";

describe("getVisualisationPendingService", () => {
  it("returns a VisualisationPendingService", () => {
    expect(getVisualisationPendingService()).toBeInstanceOf(
      VisualisationPendingService,
    );
  });

  it("returns the same instance every time", () => {
    expect(getVisualisationPendingService()).toBe(
      getVisualisationPendingService(),
    );
  });
});
