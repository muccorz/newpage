import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { saveCoverImage, saveOriginalImage, saveProcessedImage } from "@/lib/images";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  const purpose = formData.get("purpose");
  const batch = formData.get("batch") === "true";

  // 批量上传模式
  if (batch) {
    const files: File[] = [];
    const names: string[] = [];
    for (let i = 0; ; i++) {
      const f = formData.get(`file_${i}`);
      const n = formData.get(`name_${i}`);
      if (!(f instanceof File)) break;
      files.push(f);
      names.push(typeof n === "string" ? n : f.name);
    }

    const results: { name: string; url?: string; error?: string }[] = [];

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const originalName = names[i];
      try {
        if (!allowedTypes.has(f.type)) {
          results.push({ name: originalName, error: "不支持的文件类型" });
          continue;
        }
        const bytes = Buffer.from(await f.arrayBuffer());
        const url = await saveOriginalImage(bytes, f.type, f.name);
        results.push({ name: originalName, url });
      } catch (err) {
        results.push({ name: originalName, error: String(err) });
      }
    }

    return NextResponse.json({ results });
  }

  // 单文件上传（原有逻辑）
  if (!(file instanceof File) || !allowedTypes.has(file.type)) {
    return NextResponse.json({ error: "Invalid image file" }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const url =
    purpose === "markdown"
      ? await saveOriginalImage(bytes, file.type, file.name)
      : purpose === "cover" && formData.get("entryTitle")
        ? await saveCoverImage(bytes, String(formData.get("entryTitle")))
        : await saveProcessedImage(bytes, "cover");

  return NextResponse.json({ url });
}

