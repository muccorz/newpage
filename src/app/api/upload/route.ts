import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { saveProcessedImage } from "@/lib/images";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export async function POST(request: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File) || !allowedTypes.has(file.type)) {
    return NextResponse.json({ error: "Invalid image file" }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const url = await saveProcessedImage(bytes);

  return NextResponse.json({ url });
}
