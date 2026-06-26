import { NextResponse } from "next/server";
import type { Category } from "@prisma/client";
import { categories } from "@/lib/categories";
import { requireAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const category = body.category as Category;
  const validCategory = categories.some((item) => item.value === category);

  if (!validCategory || !body.title) {
    return NextResponse.json({ error: "Invalid entry payload" }, { status: 400 });
  }

  const entry = await prisma.entry.create({
    data: {
      category,
      bangumiId: body.bangumiId ? Number(body.bangumiId) : null,
      title: String(body.title),
      titleOrig: body.titleOrig ? String(body.titleOrig) : null,
      coverUrl: body.coverUrl ? String(body.coverUrl) : null,
      info: body.info ?? {}
    }
  });

  return NextResponse.json({ entry });
}
