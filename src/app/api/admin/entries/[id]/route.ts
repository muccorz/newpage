import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";
import { categories } from "@/lib/categories";
import type { Category } from "@prisma/client";

export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } }
) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = params;

  if (!id) {
    return NextResponse.json({ error: "Missing entry id" }, { status: 400 });
  }

  try {
    // 级联删除关联的 reviews
    await prisma.review.deleteMany({ where: { entryId: id } });
    await prisma.entry.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to delete entry" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = params;
  if (!id) {
    return NextResponse.json({ error: "Missing entry id" }, { status: 400 });
  }

  const body = await request.json();
  const updateData: Record<string, unknown> = {};

  // 允许修改的字段
  if (body.category) {
    const validCategory = categories.some((item) => item.value === body.category);
    if (!validCategory) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }
    updateData.category = body.category as Category;
  }
  if (body.title !== undefined) updateData.title = String(body.title);
  if (body.titleOrig !== undefined) updateData.titleOrig = body.titleOrig ? String(body.titleOrig) : null;
  if (body.coverUrl !== undefined) updateData.coverUrl = body.coverUrl ? String(body.coverUrl) : null;
  if (body.info !== undefined) updateData.info = body.info;

  try {
    const entry = await prisma.entry.update({
      where: { id },
      data: updateData
    });
    return NextResponse.json({ entry });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to update entry" },
      { status: 500 }
    );
  }
}
