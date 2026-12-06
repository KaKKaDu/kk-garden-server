import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { createPrivateKey, createPublicKey, sign, verify } from "node:crypto";

const runScript = async (): Promise<string[]> => {
  const log = jest.spyOn(console, "log").mockImplementation(() => undefined);
  await jest.isolateModulesAsync(async () => {
    await import("@/../scripts/signature-key-pair.ts");
  });
  return log.mock.calls.slice(-2).map(([line]) => String(line));
};

const readPem = (line: string, name: string): string =>
  line.replace(`${name}="`, "").replace(/"$/, "").replace(/\\n/g, "\n");

describe("signature-key-pair script", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("prints the private and the public key as env lines", async () => {
    const [privateLine, publicLine] = await runScript();

    expect(privateLine).toMatch(
      /^SIGNATURE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\n/,
    );
    expect(publicLine).toMatch(
      /^SIGNATURE_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----\\n/,
    );
  });

  it("writes each key on one line", async () => {
    const lines = await runScript();

    lines.forEach((line: string) => {
      expect(line).not.toContain("\n");
    });
  });

  it("prints an Ed25519 pair that signs and verifies", async () => {
    const [privateLine = "", publicLine = ""] = await runScript();
    const privateKey = createPrivateKey(
      readPem(privateLine, "SIGNATURE_PRIVATE_KEY"),
    );
    const publicKey = createPublicKey(
      readPem(publicLine, "SIGNATURE_PUBLIC_KEY"),
    );
    const message = Buffer.from("garden");

    expect(privateKey.asymmetricKeyType).toBe("ed25519");
    expect(
      verify(null, message, publicKey, sign(null, message, privateKey)),
    ).toBe(true);
  });
});
