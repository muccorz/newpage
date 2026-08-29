import type { Category, Entry, Prisma, Review } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const ENTRY_PAGE_SIZE = 15;
export const entrySorts = ["desc", "asc", "score"] as const;
export type EntrySort = (typeof entrySorts)[number];
export type EntryWithReviews = Entry & { reviews: Review[] };

export function parseEntrySort(value: string | null | undefined): EntrySort {
  return entrySorts.includes(value as EntrySort) ? (value as EntrySort) : "desc";
}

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
  sort,
  requestedPage
}: {
  category: Category;
  query: string;
  sort: EntrySort;
  requestedPage: number;
}) {
  const allEntries = await prisma.entry.findMany({
    where: entryWhere(category, query),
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
