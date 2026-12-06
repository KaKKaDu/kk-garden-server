import { describe, expect, it } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { HandleRouteError } from "../../route-error/route-error.ts";

describe("HandleRouteError", () => {
  it("turns an AppError into a response with its status", () => {
    expect(
      HandleRouteError.raw(new AppError({ status: 404, message: "Not found" })),
    ).toEqual({
      statusCode: 404,
      message: "Not found",
    });
  });

  it("uses 500 for an ordinary error", () => {
    expect(HandleRouteError.raw(new Error("Boom")).statusCode).toBe(500);
  });

  it("takes the status of the first error and joins all messages", () => {
    const response = HandleRouteError.success({
      success: false,
      errors: [
        new AppError({ status: 409, message: "Conflict" }),
        new AppError({ status: 400, message: "Bad input" }),
      ],
    });

    expect(response).toEqual({
      statusCode: 409,
      message: "Conflict,\nBad input",
    });
  });

  it("adds the contexts, turning objects into text", () => {
    const response = HandleRouteError.success({
      success: false,
      errors: [
        new AppError({ status: 400, message: "a", context: "field: name" }),
        new AppError({ message: "b", context: { field: "bio" } }),
      ],
    });

    expect(response.context).toBe(
      `field: name,
${JSON.stringify({ field: "bio" })}`,
    );
  });

  it("answers 500 with an empty message when there is no error", () => {
    expect(HandleRouteError.success({ success: false, errors: [] })).toEqual({
      statusCode: 500,
      message: "",
    });
  });
});
