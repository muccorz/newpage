import type { Category } from "@prisma/client";
import { CollectionBrowser } from "@/components/CollectionBrowser";
import { categories } from "@/lib/categories";
import { prisma } from "@/lib/prisma";

export default async function Home({
  searchParams
}: {
  searchParams?: { category?: string; q?: string; page?: string };
}) {
  const selected =
    categories.find((item) => item.value === searchParams?.category)?.value ?? categories[0].value;
  const query = searchParams?.q?.trim() ?? "";
  const requestedPage = Math.max(1, Number.parseInt(searchParams?.page ?? "1", 10) || 1);
  const where = {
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
  };
  const total = await prisma.entry.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / 20));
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
    skip: (page - 1) * 20,
    take: 20
  });

  return (
    <CollectionBrowser
      initialCategory={selected as Category}
      initialQuery={query}
      initialPage={page}
      initialTotal={total}
      initialTotalPages={totalPages}
      initialEntries={entries}
    />
  );
}
