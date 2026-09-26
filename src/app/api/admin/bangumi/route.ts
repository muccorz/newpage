import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { fetchBangumiImportPayload } from "@/lib/bangumi";
import { prisma } from "@/lib/prisma";
import { progressResponse } from "@/lib/progress-response";
import type { ReportImageProgress } from "@/lib/image-progress";

export const runtime = "nodejs";
export const maxDuration = 300;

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

  const run = async (report: ReportImageProgress = () => {}) => {
    const payload = await fetchBangumiImportPayload(subjectId, report);
    report({ stage: "saving", status: "正在保存 Bangumi 条目和评价" });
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

    report({ stage: "complete", percent: 100, status: "Bangumi 数据已导入" });
    return { entry, review };
  };
  if (request.headers.get("accept")?.includes("application/x-ndjson")) return progressResponse(run);
  try {
    return NextResponse.json(await run());
  } catch {
    return NextResponse.json({ error: "Bangumi 导入失败" }, { status: 422 });
  }
}
