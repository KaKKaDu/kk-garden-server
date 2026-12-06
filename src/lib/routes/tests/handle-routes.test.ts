import { describe, expect, it, jest } from "@jest/globals";
import type { FastifyInstance } from "fastify";
import type { RouteFactory } from "@/types/route.types.ts";
import { handleRoutes } from "../handle-routes/handle-routes.ts";

const fastify = {} as FastifyInstance;

describe("handleRoutes", () => {
  it("registers every route with the same instance", async () => {
    const first = jest.fn<RouteFactory>(async (): Promise<void> => undefined);
    const second = jest.fn<RouteFactory>((): void => undefined);

    await handleRoutes([first, second], fastify, "Profile");

    expect(first).toHaveBeenCalledWith(fastify);
    expect(second).toHaveBeenCalledWith(fastify);
  });

  it("does nothing for an empty list", async () => {
    await expect(handleRoutes([], fastify, "Empty")).resolves.toBeUndefined();
  });

  it("names every failed route in one error", async () => {
    const goodRoute = async (): Promise<void> => undefined;
    const brokenRoute = async (): Promise<void> => {
      throw new Error("schema missing");
    };
    const otherBrokenRoute = (): void => {
      throw new Error("duplicate path");
    };

    await expect(
      handleRoutes(
        [goodRoute, brokenRoute, otherBrokenRoute],
        fastify,
        "Profile",
      ),
    ).rejects.toThrow(
      "Profile route registration failed:\n- brokenRoute: schema missing\n- otherBrokenRoute: duplicate path",
    );
  });

  it("still registers the other routes when one fails", async () => {
    const goodRoute = jest.fn<RouteFactory>(
      async (): Promise<void> => undefined,
    );
    const brokenRoute = async (): Promise<void> => {
      throw new Error("x");
    };

    await expect(
      handleRoutes([brokenRoute, goodRoute], fastify, "G"),
    ).rejects.toThrow();
    expect(goodRoute).toHaveBeenCalled();
  });
});
