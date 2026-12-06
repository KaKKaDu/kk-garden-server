import { describe, expect, it } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { MongoServerError } from "mongodb";
import { toConflictError } from "@/utils/to-conflict-error.ts";

const mongoError = (code: number) => {
  const error = new MongoServerError({ message: "duplicate key" });
  error.code = code;
  return error;
};

describe("toConflictError", () => {
  it("turns a duplicate key error into a 409 with the message", () => {
    const result = toConflictError(mongoError(11000), "Already exists");

    expect(result).toBeInstanceOf(AppError);
    expect(result).toMatchObject({ status: 409, message: "Already exists" });
  });

  it("returns other Mongo errors unchanged", () => {
    const error = mongoError(112);

    expect(toConflictError(error, "Already exists")).toBe(error);
  });

  it("returns plain errors unchanged", () => {
    const error = new Error("crash");

    expect(toConflictError(error, "Already exists")).toBe(error);
  });

  it("does not treat a plain object with code 11000 as a conflict", () => {
    const error = { code: 11000 };

    expect(toConflictError(error, "Already exists")).toBe(error);
  });

  it("returns non-error values unchanged", () => {
    expect(toConflictError(undefined, "Already exists")).toBeUndefined();
  });
});
