import { afterEach, beforeEach, describe, expect, it } from "@jest/globals";
import Fastify, { type FastifyInstance } from "fastify";
import { addMutationOriginGuard } from "../mutation-origin-guard/mutation-origin-guard.ts";

const trustedOrigin = "https://garden.example.com";

describe("addMutationOriginGuard", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = Fastify();
    addMutationOriginGuard(app, [trustedOrigin]);
    app.get("/item", async () => ({ ok: true }));
    app.post("/item", async () => ({ ok: true }));
    app.delete("/item", async () => ({ ok: true }));
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it("lets reading requests through from anywhere", async () => {
    const response = await app.inject({ method: "GET", url: "/item" });

    expect(response.statusCode).toBe(200);
  });

  it("lets changes through from a trusted origin", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/item",
      headers: { origin: trustedOrigin },
    });

    expect(response.statusCode).toBe(200);
  });

  it("refuses changes from another origin with 403", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/item",
      headers: { origin: "https://evil.example.com" },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      statusCode: 403,
      message: "Request origin is not allowed",
    });
  });

  it("refuses changes without an origin", async () => {
    const response = await app.inject({ method: "DELETE", url: "/item" });

    expect(response.statusCode).toBe(403);
  });

  it("compares the origin exactly", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/item",
      headers: { origin: `${trustedOrigin}/` },
    });

    expect(response.statusCode).toBe(403);
  });
});
