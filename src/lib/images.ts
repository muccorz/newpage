import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";

const MAX_IMAGE_BYTES = 80 * 1024;
const MAX_IMAGE_SIDE = 300;

const extensionByMime: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif"
};

async function encodeWebp(input: Buffer, size: number, quality: number) {
  return sharp(input, { animated: false })
    .rotate()
    .resize({
      width: size,
      height: size,
      fit: "inside",
      withoutEnlargement: true
    })
    .webp({ quality, effort: 6 })
    .toBuffer();
}

export async function processImage(input: Buffer) {
  for (const size of [MAX_IMAGE_SIDE, 260, 220, 180, 150]) {
    for (const quality of [82, 72, 62, 52, 42, 34]) {
      const output = await encodeWebp(input, size, quality);
      if (output.byteLength <= MAX_IMAGE_BYTES || (size === 150 && quality === 34)) {
        return output;
      }
    }
  }

  return encodeWebp(input, 150, 34);
}

export async function saveProcessedImage(input: Buffer, prefix = "upload") {
  const output = await processImage(input);
  const uploadDir = path.join(process.cwd(), "public", "uploads");
  const fileName = `${prefix}-${randomUUID()}.webp`;

  await mkdir(uploadDir, { recursive: true, mode: 0o700 });
  await writeFile(path.join(uploadDir, fileName), output, { mode: 0o600 });

  return `/uploads/${fileName}`;
}

export async function saveOriginalImage(input: Buffer, mimeType: string, originalName: string, prefix = "md") {
  const uploadDir = path.join(process.cwd(), "public", "uploads");
  const extension = extensionByMime[mimeType] ?? (path.extname(originalName).toLowerCase() || ".jpg");
  const fileName = `${prefix}-${randomUUID()}${extension}`;

  await mkdir(uploadDir, { recursive: true, mode: 0o700 });
  await writeFile(path.join(uploadDir, fileName), input, { mode: 0o600 });

  return `/uploads/${fileName}`;
}

export async function saveCoverImage(input: Buffer, entryTitle: string) {
  const uploadDir = path.join(process.cwd(), "public", "uploads");
  // 用条目名做文件名，去掉特殊字符
  const safeName = entryTitle
    .replace(/[<>:"/\\|?*]/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 100) || "cover";
  const fileName = `cover-${safeName}.webp`;

  await mkdir(uploadDir, { recursive: true, mode: 0o700 });

  // 只做 resize 不做格式转换，保留原始格式
  const metadata = await sharp(input).metadata();
  const ext = (metadata.format === "jpeg" ? ".jpg" : metadata.format === "png" ? ".png" : ".webp") as string;
  const finalName = `cover-${safeName}${ext}`;

  // 长边不超过 600px，不放大
  const output = await sharp(input)
    .rotate()
    .resize({ width: 600, height: 600, fit: "inside", withoutEnlargement: true })
    .toBuffer();

  await writeFile(path.join(uploadDir, finalName), output, { mode: 0o600 });

  return `/uploads/${finalName}`;
}

