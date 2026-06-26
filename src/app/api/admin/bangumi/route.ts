import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { fetchBangumiImportPayload } from "@/lib/bangumi";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const subjectId = Number(body.subjectId);

  if (!Number.isInteger(subjectId) || subjectId <= 0) {
    return NextResponse.json({ error: "Invalid Bangumi subject id" }, { status: 400 });
  }

  const payload = await fetchBangumiImportPayload(subjectId);
  const entry = await prisma.entry.upsert({
    where: {
      category_bangumiId: {
        category: payload.entry.category,
        bangumiId: payload.entry.bangumiId
      }
    },
    update: {
      title: payload.entry.title,
      titleOrig: payload.entry.titleOrig,
      coverUrl: payload.entry.coverUrl,
      info: payload.entry.info
    },
    create: payload.entry
  });

  const review = await prisma.review.upsert({
    where: {
      userId_entryId: {
        userId: user.id,
        entryId: entry.id
      }
    },
    update: payload.review,
    create: {
      userId: user.id,
      entryId: entry.id,
      ...payload.review
    }
  });

  return NextResponse.json({ entry, review });
}
