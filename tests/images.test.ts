import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";
import { isAnimatedGif, MAX_IMAGE_BYTES } from "../src/lib/image-policy";
import { prepareImageUpload } from "../src/lib/image-upload";
import { processImage, saveCoverImage, saveMarkdownImage } from "../src/lib/images";

const stillGif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64");
const animatedGif = Buffer.concat([
  stillGif.subarray(0, -1), stillGif.subarray(19, -1),
  // Large comment ensures the exception is also exercised above the size limit.
  Buffer.from([0x21, 0xfe]),
  ...Array.from({ length: 330 }, () => Buffer.concat([Buffer.from([255]), Buffer.alloc(255, 0x2c)])),
  Buffer.from([0, 0x3b])
]);

test("GIF detection counts frames, not image-descriptor bytes in comments", () => {
  assert.equal(isAnimatedGif(stillGif), false);
  assert.equal(isAnimatedGif(animatedGif), true);
  const commentedStill = Buffer.concat([
    stillGif.subarray(0, -1), Buffer.from([0x21, 0xfe, 3, 0x2c, 0x2c, 0x2c, 0, 0x3b])
  ]);
  assert.equal(isAnimatedGif(commentedStill), false);
  assert.equal(isAnimatedGif(Buffer.from("not an image")), false);
  assert.equal(isAnimatedGif(animatedGif.subarray(0, 28)), false);
});

test("server enforces size, preserves aspect ratio, and exempts only body GIF animations", async () => {
  const cwd = process.cwd();
  const temp = await mkdtemp(path.join(os.tmpdir(), "newpage-image-test-"));
  process.chdir(temp);
  try {
    const noisy = await sharp(randomBytes(1400 * 900 * 4), {
      raw: { width: 1400, height: 900, channels: 4 }
    }).png().toBuffer();
    const output = await processImage(noisy);
    assert.ok(output.length < MAX_IMAGE_BYTES);
    const metadata = await sharp(output).metadata();
    assert.equal(metadata.format, "webp");
    assert.ok(Math.abs(metadata.width! / metadata.height! - 1400 / 900) < 0.02);
    assert.ok(metadata.width! <= 1400 && metadata.height! <= 900);
    assert.deepEqual(await processImage(output), output, "do not re-encode frontend WebP");

    const plain = await sharp({ create: { width: 1600, height: 1000, channels: 3, background: "red" } }).png().toBuffer();
    const plainMetadata = await sharp(await processImage(plain)).metadata();
    assert.equal(plainMetadata.width, 1600, "no fixed 300/600px cap");
    assert.equal(plainMetadata.height, 1000);

    const oriented = await sharp(plain).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const rotated = await sharp(await processImage(oriented)).metadata();
    assert.equal(rotated.width, 1000);
    assert.equal(rotated.height, 1600);

    for (const input of [noisy, stillGif]) {
      const url = await saveMarkdownImage(input);
      const saved = await readFile(path.join(temp, "public", url));
      assert.ok(saved.length < MAX_IMAGE_BYTES);
      assert.ok(url.endsWith(".webp"));
    }
    assert.ok(animatedGif.length > MAX_IMAGE_BYTES);
    const gifUrl = await saveMarkdownImage(animatedGif);
    assert.ok(gifUrl.endsWith(".gif"));
    assert.deepEqual(await readFile(path.join(temp, "public", gifUrl)), animatedGif);
    const coverUrl = await saveCoverImage(animatedGif, "test cover");
    const cover = await readFile(path.join(temp, "public", coverUrl));
    assert.ok(cover.length < MAX_IMAGE_BYTES);
    assert.equal((await sharp(cover).metadata()).format, "webp");
    assert.equal((await sharp(cover).metadata()).pages ?? 1, 1);
    await assert.rejects(processImage(Buffer.from("invalid")));
  } finally {
    process.chdir(cwd);
    await rm(temp, { recursive: true, force: true });
  }
});

test("browser upload policy rejects the exact size limit, scales proportionally, and preserves GIF bytes", async () => {
  // Canvas boundary mock: verify upload orchestration independently of the browser encoder.
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const originalBitmap = Object.getOwnPropertyDescriptor(globalThis, "createImageBitmap");
  let closed = 0;
  let encoded = 0;
  const draws: number[][] = [];
  const canvas = {
    width: 0, height: 0,
    getContext: () => ({ drawImage: (...args: unknown[]) => { draws.push(args.slice(3) as number[]); } }),
    toBlob: (callback: (blob: Blob) => void) => {
      encoded++;
      callback(new Blob([new Uint8Array(encoded <= 6 ? MAX_IMAGE_BYTES : MAX_IMAGE_BYTES - 1)], { type: "image/webp" }));
    }
  };
  Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: () => canvas } });
  Object.defineProperty(globalThis, "createImageBitmap", {
    configurable: true, value: async () => ({ width: 1600, height: 1000, close: () => { closed++; } })
  });
  try {
    const gifFile = new File([new Uint8Array(animatedGif)], "animation.gif", { type: "image/gif" });
    const preserved = await prepareImageUpload(gifFile, "markdown");
    assert.deepEqual(Buffer.from(await preserved.arrayBuffer()), animatedGif);
    assert.equal(encoded, 0);
    const compressed = await prepareImageUpload(new File([new Uint8Array(stillGif)], "still.gif"), "markdown");
    assert.ok(compressed.size < MAX_IMAGE_BYTES);
    assert.equal(compressed.type, "image/webp");
    assert.deepEqual(draws, [[1600, 1000], [1360, 850]]);
    assert.equal(closed, 1);
    const cover = await prepareImageUpload(gifFile, "cover");
    assert.equal(cover.type, "image/webp");
    assert.ok(cover.size < MAX_IMAGE_BYTES);
    assert.equal(closed, 2);
  } finally {
    if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
    else Reflect.deleteProperty(globalThis, "document");
    if (originalBitmap) Object.defineProperty(globalThis, "createImageBitmap", originalBitmap);
    else Reflect.deleteProperty(globalThis, "createImageBitmap");
  }
});
