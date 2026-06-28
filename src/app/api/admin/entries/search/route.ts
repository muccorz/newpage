import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() ?? "";

  if (!query) {
    return NextResponse.json({ entries: [] });
  }

  const entries = await prisma.entry.findMany({
    where: {
      OR: [
        { title: { contains: query, mode: "insensitive" } },
        { titleOrig: { contains: query, mode: "insensitive" } }
      ]
    },
    include: {
      reviews: {
        where: { userId: user.id },
        take: 1
      }
    },
    orderBy: { updatedAt: "desc" },
    take: 20
  });

  const serializable = entries.map((entry) => ({
    ...entry,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
    reviews: entry.reviews.map((review) => ({
      ...review,
      createdAt: review.createdAt.toISOString(),
      updatedAt: review.updatedAt.toISOString()
    }))
  }));

  return NextResponse.json({ entries: serializable });
}
