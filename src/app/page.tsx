import type { Category } from "@prisma/client";
import { EntryCard } from "@/components/EntryCard";
import { categories } from "@/lib/categories";
import { prisma } from "@/lib/prisma";

export default async function Home({
  searchParams
}: {
  searchParams?: { category?: string };
}) {
  const selected =
    categories.find((item) => item.value === searchParams?.category)?.value ?? categories[0].value;

  const entries = await prisma.entry.findMany({
    where: { category: selected as Category },
    include: {
      reviews: {
        orderBy: { updatedAt: "desc" },
        take: 1
      }
    },
    orderBy: { updatedAt: "desc" }
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap gap-2">
        {categories.map((category) => (
          <a
            key={category.value}
            href={`/?category=${category.value}`}
            className={`rounded-md px-4 py-2 text-sm font-medium ${
              selected === category.value
                ? "bg-stone-950 text-white"
                : "bg-white text-stone-600 hover:bg-stone-100"
            }`}
          >
            {category.label}
          </a>
        ))}
      </div>

      {entries.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {entries.map((entry) => (
            <EntryCard key={entry.id} entry={entry} />
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-stone-300 bg-white p-10 text-center text-stone-500">
          当前分类还没有条目。
        </div>
      )}
    </main>
  );
}
