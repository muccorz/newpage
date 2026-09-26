import { IMAGE_QUALITIES, isAnimatedGif, MAX_IMAGE_BYTES } from "./image-policy";
import { formatImageBytes, type ReportImageProgress } from "./image-progress";
import { requestWithProgress } from "./progress-request";

function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("图片压缩失败，请换一张图片重试")),
      "image/webp",
      quality / 100
    );
  });
}

export async function prepareImageUpload(file: File, purpose: string, report: ReportImageProgress = () => {}): Promise<File> {
  report({ stage: "client-compress", status: "前端压缩中：正在读取和解码图片" });
  if (purpose === "markdown" && isAnimatedGif(new Uint8Array(await file.arrayBuffer()))) {
    report({ stage: "client-ready", status: "正文 GIF 动图，保留原图，无需压缩", percent: 100 });
    return new File([file], file.name, { type: "image/gif", lastModified: file.lastModified });
  }
  const source = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("当前浏览器无法压缩图片");
    // WebP's encoding limit, not a display-size limit.
    let side = Math.min(16383, Math.max(source.width, source.height));
    let round = 0;
    while (true) {
      round++;
      const scale = Math.min(1, side / Math.max(source.width, source.height));
      canvas.width = Math.max(1, Math.round(source.width * scale));
      canvas.height = Math.max(1, Math.round(source.height * scale));
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      let output: Blob | undefined;
      for (const [index, quality] of IMAGE_QUALITIES.entries()) {
        report({ stage: "client-compress", round, percent: index / IMAGE_QUALITIES.length * 100,
          status: `前端压缩中：第 ${round} 轮，已完成 ${index}/${IMAGE_QUALITIES.length} 次尝试` });
        output = await encode(canvas, quality);
        if (output.size < MAX_IMAGE_BYTES) {
          report({ stage: "client-ready", percent: 100, status: `前端压缩成功：${formatImageBytes(file.size)} → ${formatImageBytes(output.size)}` });
          const extension = output.type === "image/webp" ? "webp" : "png";
          return new File([output], `${file.name.replace(/\.[^.]+$/, "")}.${extension}`, {
            type: output.type,
            lastModified: file.lastModified
          });
        }
        report({ stage: "client-compress", round, percent: (index + 1) / IMAGE_QUALITIES.length * 100,
          status: `前端压缩第 ${round} 轮：已完成 ${index + 1}/${IMAGE_QUALITIES.length} 次尝试，当前 ${formatImageBytes(output.size)}，继续压缩` });
      }
      if (side === 1) throw new Error("图片无法压缩到 80KB 以下");
      const ratio = Math.min(0.85, Math.sqrt(MAX_IMAGE_BYTES / output!.size) * 0.9);
      side = Math.max(1, Math.floor(side * ratio));
    }
  } finally {
    source.close();
    canvas.width = canvas.height = 1;
  }
}

export async function uploadImageFile(file: File, purpose: string, report: ReportImageProgress, entryTitle?: string) {
  let prepared = file;
  let fallback = false;
  try {
    try {
      prepared = await prepareImageUpload(file, purpose, report);
    } catch {
      fallback = true;
      report({ stage: "fallback", status: "前端压缩失败，将上传原图交由后端压缩" });
    }
    const formData = new FormData();
    formData.append("file", prepared);
    formData.append("purpose", purpose);
    if (entryTitle?.trim()) formData.append("entryTitle", entryTitle.trim());
    report({ stage: "upload", percent: 0, status: fallback ? "正在上传原图，等待后端兜底压缩" : "前端处理完成，开始上传" });
    const data = await requestWithProgress<{ url: string }>("/api/upload", formData, (progress) => {
      report(fallback && progress.stage === "server-compress"
        ? { ...progress, status: `前端压缩失败，${progress.status}` } : progress);
    });
    if (!data.url) throw new Error("服务器未返回已保存的图片地址");
    report({ stage: "complete", percent: 100, status: "图片已保存" });
    return data.url;
  } catch (error) {
    const message = error instanceof Error ? error.message : "图片上传失败";
    report({ stage: "error", status: message });
    throw error;
  }
}
