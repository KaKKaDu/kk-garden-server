import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import sharp from "sharp";
import { AvatarImageService } from "../avatar-image/avatar-image.service.ts";

const image = (width: number, height: number) =>
  sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 40, g: 120, b: 60 },
    },
  });

const webpHeader = (chunk: Buffer): Buffer => {
  const header = Buffer.alloc(12);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(4 + chunk.length, 4);
  header.write("WEBP", 8, "ascii");
  return Buffer.concat([header, chunk]);
};

describe("AvatarImageService.normalize", () => {
  const service = new AvatarImageService();

  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("turns a small PNG into WebP of the same size", async () => {
    const png = await image(64, 32).png().toBuffer();

    const result = await service.normalize(png, "image/png");

    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      contentType: "image/webp",
      width: 64,
      height: 32,
    });
    expect((await sharp(result.data!.bytes).metadata()).format).toBe("webp");
  });

  it("shrinks a large JPEG to fit inside 512 pixels", async () => {
    const jpeg = await image(1024, 512).jpeg().toBuffer();

    const result = await service.normalize(jpeg, "image/jpeg");

    expect(result.data).toMatchObject({ width: 512, height: 256 });
  });

  it("refuses an empty file with 400", async () => {
    const result = await service.normalize(Buffer.alloc(0), "image/png");

    expect(result.success ? null : result.errors[0]).toMatchObject({
      status: 400,
      message: "Avatar image is empty",
    });
  });

  it("refuses a file over 5,000,000 bytes with 413", async () => {
    const result = await service.normalize(
      Buffer.alloc(5_000_001),
      "image/png",
    );

    expect(result.success ? null : result.errors[0].status).toBe(413);
  });

  it("refuses content that does not match the declared type", async () => {
    const png = await image(16, 16).png().toBuffer();

    const result = await service.normalize(png, "image/jpeg");

    expect(result.success ? null : result.errors[0].message).toBe(
      "Avatar content does not match its declared media type",
    );
  });

  it("refuses other formats such as GIF", async () => {
    const gif = await image(16, 16).gif().toBuffer();

    const result = await service.normalize(gif, "image/png");

    expect(result.success ? null : result.errors[0].message).toBe(
      "Only static JPEG, PNG, and WebP images are accepted",
    );
  });

  it("refuses an animated WebP", async () => {
    const vp8x = Buffer.alloc(18);
    vp8x.write("VP8X", 0, "ascii");
    vp8x.writeUInt32LE(10, 4);
    vp8x[8] = 0x02;

    const result = await service.normalize(webpHeader(vp8x), "image/webp");

    expect(result.success ? null : result.errors[0].message).toBe(
      "Animated WebP images are not accepted",
    );
  });

  it("refuses a broken PNG", async () => {
    const png = await image(16, 16).png().toBuffer();

    const result = await service.normalize(png.subarray(0, 40), "image/png");

    expect(result.success ? null : result.errors[0]).toMatchObject({
      status: 400,
      message: "Malformed PNG image",
    });
  });
});
