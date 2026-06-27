import type { Category, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { categories } from "@/lib/categories";
import { prisma } from "@/lib/prisma";

const PAGE_SIZE = 20;

function entryWhere(category: Category, query: string): Prisma.EntryWhereInput {
  return {
    category,
    ...(query
      ? {
          OR: [
            { title: { contains: query, mode: "insensitive" } },
            { titleOrig: { contains: query, mode: "insensitive" } },
            {
              reviews: {
                some: {
                  shortReview: { contains: query, mode: "insensitive" }
                }
              }
            }
          ]
        }
      : {})
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category =
    categories.find((item) => item.value === searchParams.get("category"))?.value ??
    categories[0].value;
  const query = searchParams.get("q")?.trim() ?? "";
  const requestedPage = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const where = entryWhere(category, query);
  const total = await prisma.entry.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);

  const entries = await prisma.entry.findMany({
    where,
    include: {
      reviews: {
        where: { user: { isAdmin: true } },
        orderBy: { updatedAt: "desc" },
        take: 1
      }
    },
    orderBy: { updatedAt: "desc" },
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE
  });

  return NextResponse.json({ category, query, page, total, totalPages, entries });
}
