import { describe, expect, it } from "@jest/globals";
import { getVisualisationService } from "@/services/crud/visualisation/index.ts";
import { VisualisationService } from "@/services/crud/visualisation/visualisation.service.ts";

describe("getVisualisationService", () => {
  it("returns a VisualisationService", () => {
    expect(getVisualisationService()).toBeInstanceOf(VisualisationService);
  });

  it("returns the same instance every time", () => {
    expect(getVisualisationService()).toBe(getVisualisationService());
  });
});
