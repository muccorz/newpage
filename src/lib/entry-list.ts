import type { Category, Entry, Prisma, Review } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const ENTRY_PAGE_SIZE = 15;
export const entrySorts = ["desc", "asc", "score"] as const;
export type EntrySort = (typeof entrySorts)[number];
export type EntryWithReviews = Entry & { reviews: Review[] };

export function parseEntrySort(value: string | null | undefined): EntrySort {
  return entrySorts.includes(value as EntrySort) ? (value as EntrySort) : "desc";
}

function entryWhere(category: Category, query: string, tag: string): Prisma.EntryWhereInput {
  return {
    category,
    ...(tag ? { tags: { has: tag } } : {}),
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

function collectedTimestamp(entry: Entry) {
  if (entry.info && typeof entry.info === "object" && !Array.isArray(entry.info)) {
    const info = entry.info as Record<string, unknown>;
    const dateValue = info.collectedAt ?? info.collectionUpdatedAt;
    if (dateValue) {
      const timestamp = new Date(String(dateValue)).getTime();
      if (!Number.isNaN(timestamp)) {
        return timestamp;
      }
    }

    if (typeof info.collectedAtUnix === "number") {
      return info.collectedAtUnix * 1000;
    }
  }

  return entry.createdAt.getTime();
}

function rating(entry: EntryWithReviews) {
  return entry.reviews[0]?.rating ?? 0;
}

export async function getEntryPage({
  category,
  query,
  tag,
  sort,
  requestedPage
}: {
  category: Category;
  query: string;
  tag: string;
  sort: EntrySort;
  requestedPage: number;
}) {
  const allEntries = await prisma.entry.findMany({
    where: entryWhere(category, query, tag),
    include: {
      reviews: {
        where: { user: { isAdmin: true } },
        orderBy: { updatedAt: "desc" },
        take: 1
      }
    }
  });

  allEntries.sort((left, right) => {
    if (sort === "score") {
      const scoreDifference = rating(right) - rating(left);
      if (scoreDifference !== 0) {
        return scoreDifference;
      }
    }

    const difference = collectedTimestamp(right) - collectedTimestamp(left);
    return sort === "asc" ? -difference : difference;
  });

  const total = allEntries.length;
  const totalPages = Math.max(1, Math.ceil(total / ENTRY_PAGE_SIZE));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const offset = (page - 1) * ENTRY_PAGE_SIZE;

  return {
    entries: allEntries.slice(offset, offset + ENTRY_PAGE_SIZE),
    page,
    total,
    totalPages
  };
}

export async function getCategoryTags(category: Category) {
  const entries = await prisma.entry.findMany({
    where: { category, tags: { isEmpty: false } },
    select: { tags: true }
  });
  const counts = new Map<string, number>();
  for (const entry of entries) {
    for (const tag of entry.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-CN"));
}
