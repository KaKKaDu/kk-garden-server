import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { Readable } from "node:stream";

type SignedUrl = (
  client: unknown,
  command: { input: object },
  options: object,
) => Promise<string>;

const getSignedUrl = jest.fn<SignedUrl>(
  async () => "https://signed.example.com",
);

jest.unstable_mockModule("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl,
}));

const { S3Client, S3ServiceException } = await import("@aws-sdk/client-s3");
const { AvatarStorageRepository } =
  await import("../avatar-storage/avatar-storage.repository.ts");
const { createFakeEnv } = await import("../../env/tests/fake-env.ts");

const id = "123e4567-e89b-42d3-a456-426614174000";
const stagingKey = `avatars/staging/${id}`;
const finalKey = `avatars/final/${id}.webp`;

const createRepository = (env: Record<string, string> = createFakeEnv()) =>
  new AvatarStorageRepository({
    getRawEnvValue: (name: string) => env[name] ?? null,
  } as never);

const s3Error = (status: number) =>
  new S3ServiceException({
    name: "S3Error",
    $fault: "client",
    $metadata: { httpStatusCode: status },
    message: "s3 error",
  });

describe("AvatarStorageRepository", () => {
  let send: jest.SpiedFunction<(command: unknown) => Promise<unknown>>;

  beforeEach(() => {
    getSignedUrl.mockClear();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    send = jest.spyOn(S3Client.prototype, "send") as never;
    send.mockReset();
  });

  afterEach(() => {
    send.mockRestore();
  });

  it("fails with 500 when the storage configuration is missing", async () => {
    const result = await createRepository({}).signRead(finalKey);

    expect(result.success ? null : result.errors[0]).toMatchObject({
      status: 500,
      message: "Avatar storage configuration is missing or invalid",
    });
  });

  it("signs a staging upload that expires in 15 minutes", async () => {
    const result = await createRepository().issueUpload(
      "image/png",
      stagingKey,
      Date.UTC(2026, 0, 1),
    );

    const [, command] = getSignedUrl.mock.calls[0];
    expect(command.input).toMatchObject({
      Bucket: "garden-avatars",
      Key: stagingKey,
      ContentType: "image/png",
    });
    expect(result.data).toEqual({
      objectKey: stagingKey,
      url: "https://signed.example.com",
      expiresAt: "2026-01-01T00:15:00.000Z",
    });
  });

  it("refuses a key outside the expected area", async () => {
    const result = await createRepository().issueUpload("image/png", finalKey);

    expect(result.success ? null : result.errors[0]).toMatchObject({
      status: 400,
      message: "Invalid server-managed avatar object reference",
    });
    expect(getSignedUrl).not.toHaveBeenCalled();
  });

  it("signs a final avatar read for 12 hours", async () => {
    const result = await createRepository().signRead(finalKey);

    const [, command, options] = getSignedUrl.mock.calls[0];
    expect(command.input).toMatchObject({
      Key: finalKey,
      ResponseContentType: "image/webp",
    });
    expect(options).toMatchObject({ expiresIn: 43200 });
    expect(result.success).toBe(true);
  });

  it("reads the staging bytes after checking their size", async () => {
    const bytes = Buffer.from("avatar-bytes");
    send
      .mockResolvedValueOnce({ ContentLength: bytes.length, ETag: "etag-1" })
      .mockResolvedValueOnce({ Body: Readable.from([bytes]) });

    const result = await createRepository().readStaging(stagingKey);

    expect(result.data?.equals(bytes)).toBe(true);
  });

  it("refuses an empty final image and writes only new objects", async () => {
    send.mockResolvedValue({});
    const repository = createRepository();

    const empty = await repository.putFinal(Buffer.alloc(0), finalKey);
    const written = await repository.putFinal(Buffer.from("webp"), finalKey);

    expect(empty.success ? null : empty.errors[0].status).toBe(413);
    expect(written).toEqual({ success: true, data: { objectKey: finalKey } });
    expect((send.mock.calls[0][0] as { input: object }).input).toMatchObject({
      Key: finalKey,
      ContentType: "image/webp",
      IfNoneMatch: "*",
    });
  });

  it("treats a missing object as already deleted", async () => {
    send.mockRejectedValue(s3Error(404));

    const result = await createRepository().deleteObject(finalKey);

    expect(result).toEqual({ success: true, data: { objectKey: finalKey } });
  });

  it("maps storage errors to 409 and 502", async () => {
    send.mockRejectedValueOnce(s3Error(412));
    send.mockRejectedValueOnce(new Error("network"));
    const repository = createRepository();

    const changed = await repository.putFinal(Buffer.from("webp"), finalKey);
    const failed = await repository.putFinal(Buffer.from("webp"), finalKey);

    expect(changed.success ? null : changed.errors[0].status).toBe(409);
    expect(failed.success ? null : failed.errors[0].status).toBe(502);
  });
});
