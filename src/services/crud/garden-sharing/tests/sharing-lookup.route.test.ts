import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const lookupProfileCard =
  jest.fn<(userId: string, lookupCode: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-sharing/index.ts", () => ({
  getGardenSharingService: () => ({ lookupProfileCard }),
}));

const { sharingLookupRoute } =
  await import("@/routes/sharing/lookup/sharing-lookup.route.ts");
const { buildApp, card, lookupCode } = await import("./sharing-fixtures.ts");

const result = {
  ...card,
  targetHasAccessToRequesterGarden: false,
  requesterHasAccessToTargetGarden: true,
  requesterHasPendingRequestToTarget: false,
};
const send = (app: Awaited<ReturnType<typeof buildApp>>, payload: object) =>
  app.inject({ method: "POST", url: "/sharing/lookup", payload });

describe("POST /sharing/lookup", () => {
  beforeEach(() => {
    lookupProfileCard.mockReset();
    lookupProfileCard.mockResolvedValue({ success: true, data: result });
  });

  it("passes the signed-in user and the lookup code to the service", async () => {
    const app = await buildApp(sharingLookupRoute, "user-1", "/sharing");

    const response = await send(app, { lookupCode });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(result);
    expect(lookupProfileCard).toHaveBeenCalledWith("user-1", lookupCode);
  });

  it("refuses a lookup code of the wrong length or extra fields with 400", async () => {
    const app = await buildApp(sharingLookupRoute, "user-1", "/sharing");

    expect((await send(app, { lookupCode: "ABC" })).statusCode).toBe(400);
    expect((await send(app, { lookupCode, note: "hi" })).statusCode).toBe(400);
    expect(lookupProfileCard).not.toHaveBeenCalled();
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildApp(sharingLookupRoute, null, "/sharing");

    expect((await send(app, { lookupCode })).statusCode).toBe(401);
  });

  it("passes a 404 for an unknown code on", async () => {
    lookupProfileCard.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 404, message: "Profile not found" })],
    });
    const app = await buildApp(sharingLookupRoute, "user-1", "/sharing");

    expect((await send(app, { lookupCode })).statusCode).toBe(404);
  });

  it("answers 500 when the service throws", async () => {
    lookupProfileCard.mockRejectedValue(new Error("crash"));
    const app = await buildApp(sharingLookupRoute, "user-1", "/sharing");

    expect((await send(app, { lookupCode })).statusCode).toBe(500);
  });
});
