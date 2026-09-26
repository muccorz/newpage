import { randomUUID } from "crypto";
import { mkdir, writeFile, rename, rm } from "fs/promises";
import path from "path";
import sharp from "sharp";
import { IMAGE_QUALITIES, MAX_IMAGE_BYTES } from "./image-policy";
import { formatImageBytes, type ReportImageProgress } from "./image-progress";

export async function processImage(input: Buffer, report: ReportImageProgress = () => {}) {
  report({ stage: "server-check", status: "后端正在校验图片格式和大小" });
  const metadata = await sharp(input).metadata();
  // Save frontend-compressed WebP without a second lossy encoding.
  if (metadata.format === "webp" && (metadata.pages ?? 1) === 1 &&
      (!metadata.orientation || metadata.orientation === 1) && input.byteLength < MAX_IMAGE_BYTES) {
    report({ stage: "server-check", percent: 100, status: "后端校验通过，无需重复压缩" });
    return input;
  }
  let side = Math.min(16383, Math.max(metadata.width ?? 1, metadata.pageHeight ?? metadata.height ?? 1));
  let round = 0;
  while (true) {
    round++;
    let output: Buffer | undefined;
    for (const [index, quality] of IMAGE_QUALITIES.entries()) {
      report({ stage: "server-compress", round, percent: index / IMAGE_QUALITIES.length * 100,
        status: `后端压缩中：第 ${round} 轮，已完成 ${index}/${IMAGE_QUALITIES.length} 次尝试` });
      output = await sharp(input, { animated: false })
        .rotate()
        .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true })
        .webp({ quality, effort: 4 })
        .toBuffer();
      if (output.byteLength < MAX_IMAGE_BYTES) {
        report({ stage: "server-compress", percent: 100, status: `后端压缩成功：${formatImageBytes(output.byteLength)}` });
        return output;
      }
      report({ stage: "server-compress", round, percent: (index + 1) / IMAGE_QUALITIES.length * 100,
        status: `后端压缩第 ${round} 轮：已完成 ${index + 1}/${IMAGE_QUALITIES.length} 次尝试，当前 ${formatImageBytes(output.byteLength)}，继续压缩` });
    }
    // Never save an oversized fallback.
    if (side === 1) throw new Error("图片无法压缩到 80KB 以下");
    const ratio = Math.min(0.85, Math.sqrt(MAX_IMAGE_BYTES / output!.byteLength) * 0.9);
    side = Math.max(1, Math.floor(side * ratio));
  }
}

async function saveImage(output: Buffer, fileName: string, report: ReportImageProgress) {
  report({ stage: "saving", status: "正在保存已达标图片" });
  const uploadDir = path.join(process.cwd(), "public", "uploads");
  await mkdir(uploadDir, { recursive: true, mode: 0o700 });
  const temporaryPath = path.join(uploadDir, `.${randomUUID()}.tmp`);
  try {
    await writeFile(temporaryPath, output, { mode: 0o644 });
    await rename(temporaryPath, path.join(uploadDir, fileName));
  } finally {
    await rm(temporaryPath, { force: true });
  }
  return `/uploads/${fileName}`;
}

export async function saveProcessedImage(input: Buffer, prefix = "upload", report: ReportImageProgress = () => {}) {
  return saveImage(await processImage(input, report), `${prefix}-${randomUUID()}.webp`, report);
}

export async function saveMarkdownImage(input: Buffer, report: ReportImageProgress = () => {}) {
  report({ stage: "server-check", status: "后端正在校验图片和 GIF 动画帧" });
  const metadata = await sharp(input).metadata();
  if (metadata.format === "gif" && (metadata.pages ?? 1) > 1) {
    report({ stage: "server-check", percent: 100, status: "正文 GIF 动图，原样保存" });
    return saveImage(input, `md-${randomUUID()}.gif`, report);
  }
  return saveProcessedImage(input, "md", report);
}

export async function saveCoverImage(input: Buffer, entryTitle: string, report: ReportImageProgress = () => {}) {
  const safeName = entryTitle
    .replace(/[<>:"/\\|?*]/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 100) || "cover";
  return saveImage(await processImage(input, report), `cover-${safeName}.webp`, report);
}
