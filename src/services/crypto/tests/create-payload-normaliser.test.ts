import { describe, expect, it, jest } from "@jest/globals";
import { z } from "zod";
import { createPayloadNormaliser } from "../create-payload-normaliser.ts";

const schema = z.object({ name: z.string(), at: z.string() });
type Payload = z.infer<typeof schema>;
const normalise = createPayloadNormaliser<Payload>(schema, (payload) => [
  payload.name,
  new Date(payload.at).toISOString(),
]);

describe("createPayloadNormaliser", () => {
  it("joins the parts with |", () => {
    expect(normalise({ name: "rose", at: "2026-12-06T10:00:00Z" })).toEqual({
      success: true,
      data: "rose|2026-12-06T10:00:00.000Z",
    });
  });

  it("fails for a payload the schema refuses, without reading its parts", () => {
    const getParts = jest.fn(() => ["x"]);
    const strict = createPayloadNormaliser(schema, getParts);

    const result = strict({ name: 5 } as never);

    expect(result.success).toBe(false);
    expect(result.success ? null : result.errors[0].message).toBe(
      "Invalid payload",
    );
    expect(getParts).not.toHaveBeenCalled();
  });

  it("returns a failure instead of throwing when a part cannot be built", () => {
    const result = normalise({ name: "rose", at: "not a date" });

    expect(result.success).toBe(false);
  });

  it("gives the same text for the same payload", () => {
    const payload = { name: "rose", at: "2026-12-06T10:00:00Z" };

    expect(normalise(payload)).toEqual(normalise({ ...payload }));
  });

  it("returns an empty text when there are no parts", () => {
    const empty = createPayloadNormaliser(schema, () => []);

    expect(empty({ name: "a", at: "b" })).toEqual({ success: true, data: "" });
  });
});
