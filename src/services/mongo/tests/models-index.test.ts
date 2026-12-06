import { describe, expect, it } from "@jest/globals";
import * as models from "../../../schemas/models/index.ts";

describe("Mongo models entry point", () => {
  it("loads every export", () => {
    const missing: string[] = Object.entries(models)
      .filter(([, value]) => value === undefined)
      .map(([name]) => name);

    expect(missing).toEqual([]);
  });

  it("exports a parser for each stored record", () => {
    [
      models.parseUser,
      models.parseProfile,
      models.parseOwnership,
      models.parseSignature,
      models.parseGardenPayment,
      models.parseGardenShareGrant,
      models.parseGardenShareRequest,
      models.parseVisualisationDto,
      models.parseVisualisationPendingDto,
    ].forEach((parser) => {
      expect(typeof parser).toBe("function");
    });
  });
});
