import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { handleImageUpload } from "@/lib/image-upload-server";
import { progressResponse } from "@/lib/progress-response";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  const user = await requireAdmin();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "无法读取上传内容" }, { status: 400 });
  }
  if (request.headers.get("accept")?.includes("application/x-ndjson")) {
    return progressResponse((report) => handleImageUpload(formData, report));
  }
  // Preserve JSON responses for existing non-streaming API clients.
  try {
    return NextResponse.json(await handleImageUpload(formData));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "图片处理失败，拒绝保存" }, { status: 422 });
  }
}
