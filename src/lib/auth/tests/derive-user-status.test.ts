import { describe, expect, it } from "@jest/globals";
import { deriveUserStatus } from "../derive-user-status.ts";

const signals = { deletedAt: null, banned: false, deactivated: false };

describe("deriveUserStatus", () => {
  it("returns active when no signal is set", () => {
    expect(deriveUserStatus(signals)).toBe("active");
  });

  it("returns inactive for a deactivated user", () => {
    expect(deriveUserStatus({ ...signals, deactivated: true })).toBe(
      "inactive",
    );
  });

  it("returns suspended for a banned user", () => {
    expect(deriveUserStatus({ ...signals, banned: true })).toBe("suspended");
  });

  it("returns deleted when a deletion date is set", () => {
    expect(deriveUserStatus({ ...signals, deletedAt: new Date() })).toBe(
      "deleted",
    );
  });

  it("puts deleted before suspended and inactive", () => {
    expect(
      deriveUserStatus({
        deletedAt: new Date(),
        banned: true,
        deactivated: true,
      }),
    ).toBe("deleted");
  });

  it("puts suspended before inactive", () => {
    expect(
      deriveUserStatus({ ...signals, banned: true, deactivated: true }),
    ).toBe("suspended");
  });
});
