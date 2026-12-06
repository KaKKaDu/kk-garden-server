import { describe, expect, it } from "@jest/globals";
import { Variables } from "../../variables/variables.ts";

describe("Variables", () => {
  it("returns each value by key", () => {
    const variables = Variables.of({ limit: 30, name: "garden" });

    expect(variables.get("limit")).toBe(30);
    expect(variables.get("name")).toBe("garden");
  });

  it("is not changed when the source object changes", () => {
    const source = { limit: 30 };
    const variables = Variables.of(source);
    source.limit = 99;

    expect(variables.get("limit")).toBe(30);
  });

  it("keeps nested values as they were given", () => {
    const window = { seconds: 60 };

    expect(Variables.of({ window }).get("window")).toBe(window);
  });
});
