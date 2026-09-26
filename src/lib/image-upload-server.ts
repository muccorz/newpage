import { saveCoverImage, saveMarkdownImage, saveProcessedImage } from "./images";
import type { ReportImageProgress } from "./image-progress";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export async function handleImageUpload(formData: FormData, report: ReportImageProgress = () => {}) {
  const purpose = formData.get("purpose");
  const batch = formData.get("batch") === "true";
  const save = async (file: File, markdown: boolean, progress: ReportImageProgress) => {
    // Folder uploads can have an empty browser MIME type; Sharp still verifies the actual bytes.
    if (!allowedTypes.has(file.type) && !((!file.type || file.type === "application/octet-stream") && /\.(jpe?g|png|webp|gif)$/i.test(file.name))) {
      throw new Error("不支持的图片类型，拒绝保存");
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    try {
      const title = formData.get("entryTitle");
      return markdown ? await saveMarkdownImage(bytes, progress)
        : !batch && purpose === "cover" && typeof title === "string" && title.trim()
          ? await saveCoverImage(bytes, title, progress)
          : await saveProcessedImage(bytes, "cover", progress);
    } catch {
      throw new Error("后端无法完成图片压缩或保存，本次图片未保存；请更换图片后重试");
    }
  };
  if (batch) {
    const files: { file: File; name: string }[] = [];
    for (let i = 0; ; i++) {
      const file = formData.get(`file_${i}`);
      if (!(file instanceof File)) break;
      const name = formData.get(`name_${i}`);
      files.push({ file, name: typeof name === "string" ? name : file.name });
    }
    if (!files.length) throw new Error("请选择要上传的图片");
    const results: { name: string; url?: string; error?: string }[] = [];
    for (const [index, { file, name }] of files.entries()) {
      const progress: ReportImageProgress = (event) => report({ ...event, index, count: files.length, fileName: name });
      try {
        const url = await save(file, purpose !== "cover", progress);
        results.push({ name, url });
        progress({ stage: "complete", percent: 100, status: "图片已保存" });
      } catch (error) {
        const message = error instanceof Error ? error.message : "图片处理失败，拒绝保存";
        results.push({ name, error: message });
        progress({ stage: "error", status: message });
      }
    }
    return { results };
  }
  const file = formData.get("file");
  if (!(file instanceof File)) throw new Error("请选择要上传的图片");
  const url = await save(file, purpose === "markdown", report);
  report({ stage: "complete", percent: 100, status: "图片已保存" });
  return { url };
}
