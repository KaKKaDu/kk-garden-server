import { describe, expect, it } from "@jest/globals";
import { getGardenSharingService } from "../index.ts";
import { GardenSharingService } from "../garden-sharing.service.ts";

describe("getGardenSharingService", () => {
  it("returns a GardenSharingService", () => {
    expect(getGardenSharingService()).toBeInstanceOf(GardenSharingService);
  });

  it("returns the same instance every time", () => {
    expect(getGardenSharingService()).toBe(getGardenSharingService());
  });
});
