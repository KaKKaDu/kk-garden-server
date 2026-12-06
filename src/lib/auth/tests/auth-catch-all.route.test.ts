import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import Fastify, { type FastifyInstance } from "fastify";
import type { SuccessDataAny } from "@kk-garden/shared/errors";
import { AppError } from "@kk-garden/shared/errors";

const handler = jest.fn<(request: Request) => Promise<Response>>();
const getAuthService = jest.fn<() => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@lib/auth/index.ts", () => ({ getAuthService }));

const { authCatchAllRoute } =
  await import("@/routes/auth/auth-catch-all.route.ts");

const buildApp = async (): Promise<FastifyInstance> => {
  const app = Fastify();
  await app.register(
    async (instance: FastifyInstance) => {
      await authCatchAllRoute(instance);
    },
    { prefix: "/api/auth" },
  );
  return app;
};

const logged = (log: jest.SpiedFunction<typeof console.log>): string =>
  log.mock.calls.map((call) => String(call[0])).join("\n");

describe("authCatchAllRoute", () => {
  let log: jest.SpiedFunction<typeof console.log>;

  beforeEach(() => {
    handler.mockReset();
    getAuthService.mockReset();
    getAuthService.mockResolvedValue({ success: true, data: { handler } });
    log = jest.spyOn(console, "log").mockImplementation(() => undefined);
    log.mockClear();
  });

  it("forwards the request to better-auth with the client IP", async () => {
    handler.mockResolvedValue(new Response("{}", { status: 200 }));
    const app = await buildApp();

    await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/social",
      payload: { provider: "github" },
    });

    const request = handler.mock.calls[0][0];
    expect(request.method).toBe("POST");
    expect(new URL(request.url).pathname).toBe("/api/auth/sign-in/social");
    expect(request.headers.get("x-auth-client-ip")).toBe("127.0.0.1");
    expect(await request.json()).toEqual({ provider: "github" });
  });

  it("copies the status, the headers and the body back", async () => {
    handler.mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 201,
        headers: { "x-test": "yes", "content-type": "application/json" },
      }),
    );
    const app = await buildApp();

    const response = await app.inject({
      method: "GET",
      url: "/api/auth/get-session",
    });

    expect(response.statusCode).toBe(201);
    expect(response.headers["x-test"]).toBe("yes");
    expect(response.json()).toEqual({ ok: true });
  });

  it("answers with an empty body when better-auth has none", async () => {
    handler.mockResolvedValue(new Response(null, { status: 204 }));
    const app = await buildApp();

    const response = await app.inject({ method: "GET", url: "/api/auth/ok" });

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
  });

  it("returns the error when the auth service could not start", async () => {
    getAuthService.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 503, message: "auth unavailable" })],
    });
    const app = await buildApp();

    const response = await app.inject({ method: "GET", url: "/api/auth/ok" });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ message: "auth unavailable" });
  });

  it("returns a 500 when better-auth throws", async () => {
    handler.mockRejectedValue(new Error("crash"));
    const app = await buildApp();

    const response = await app.inject({ method: "GET", url: "/api/auth/ok" });

    expect(response.statusCode).toBe(500);
  });

  it("logs known auth events with their outcome", async () => {
    handler.mockResolvedValue(new Response(null, { status: 400 }));
    const app = await buildApp();

    await app.inject({ method: "POST", url: "/api/auth/sign-in/email-otp" });

    const expected = JSON.stringify({
      event: "auth.otp.verified",
      outcome: "failure",
    }).slice(1, -1);
    expect(logged(log)).toContain(expected);
  });

  it("does not log an event for other routes", async () => {
    handler.mockResolvedValue(new Response(null, { status: 200 }));
    const app = await buildApp();

    await app.inject({ method: "GET", url: "/api/auth/get-session" });

    expect(logged(log)).not.toContain(JSON.stringify("event"));
  });
});
