import { GardenDrawDataDtoSchema } from "@kk-garden/shared/schemas";
import { gardenDrawDataTransformer } from "@kk-garden/shared/transformers";
import type { GardenDrawDataDto } from "@kk-garden/shared/types";
import { GardenGenerator } from "@lib/generations/generate/generate-garden.ts";

// Parsed like stored data, so it matches what the repositories return.
const generate = (): GardenDrawDataDto =>
  GardenDrawDataDtoSchema.parse(
    gardenDrawDataTransformer.toDto(GardenGenerator.generate()),
  ) as GardenDrawDataDto;

export const drawData: GardenDrawDataDto = generate();
export const otherDrawData: GardenDrawDataDto = generate();

export const hashId = `v2_${"a".repeat(64)}`;

export const pending = {
  _id: hashId,
  pendingId: "pending-1",
  ownerId: "user-1",
  data: drawData,
  createdAt: "2026-12-06T10:00:00.000Z",
};

export const visualisation = {
  _id: hashId,
  data: drawData,
  createdAt: "2026-12-06T10:00:00.000Z",
};

export const ok = (data?: unknown) => ({ success: true, data });
export const fail = (error: Error = new Error("failed")) => ({
  success: false,
  errors: [error],
});
