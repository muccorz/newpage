import type { Category, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { categories } from "@/lib/categories";
import { prisma } from "@/lib/prisma";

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

  const entries = await prisma.entry.findMany({
    where: entryWhere(category, query),
    include: {
      reviews: {
        orderBy: { updatedAt: "desc" },
        take: 1
      }
    },
    orderBy: { updatedAt: "desc" }
  });

  return NextResponse.json({ category, query, entries });
}

