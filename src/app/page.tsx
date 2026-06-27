import type { Category } from "@prisma/client";
import { CollectionBrowser } from "@/components/CollectionBrowser";
import { categories } from "@/lib/categories";
import { prisma } from "@/lib/prisma";

export default async function Home({
  searchParams
}: {
  searchParams?: { category?: string; q?: string };
}) {
  const selected =
    categories.find((item) => item.value === searchParams?.category)?.value ?? categories[0].value;
  const query = searchParams?.q?.trim() ?? "";

  const entries = await prisma.entry.findMany({
    where: {
      category: selected as Category,
      ...(query
        ? {
            OR: [
              { title: { contains: query, mode: "insensitive" as const } },
              { titleOrig: { contains: query, mode: "insensitive" as const } },
              {
                reviews: {
                  some: {
                    shortReview: { contains: query, mode: "insensitive" as const }
                  }
                }
              }
            ]
          }
        : {})
    },
    include: {
      reviews: {
        orderBy: { updatedAt: "desc" },
        take: 1
      }
    },
    orderBy: { updatedAt: "desc" }
  });

  return (
    <CollectionBrowser
      initialCategory={selected as Category}
      initialQuery={query}
      initialEntries={entries}
    />
  );
}
