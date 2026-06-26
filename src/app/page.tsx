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
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#dffafa_0,#f7ffff_38%,#f6f5ef_100%)] px-4 py-8">
      <div className="mx-auto flex max-w-5xl flex-col items-center">
        <div className="mb-7 flex flex-wrap justify-center gap-2 rounded-2xl border border-[#24B1B1]/15 bg-white/80 p-2 shadow-sm backdrop-blur">
          {categories.map((category) => (
            <a
              key={category.value}
              href={`/?category=${category.value}`}
              className={`rounded-xl px-5 py-2 text-sm font-semibold transition duration-200 ${
                selected === category.value
                  ? "bg-[#24B1B1] text-white shadow-md shadow-[#24B1B1]/25"
                  : "text-[#168989] hover:bg-[#dff7f7] hover:text-[#0e7373]"
              }`}
            >
              {category.label}
            </a>
          ))}
        </div>

        {entries.length > 0 ? (
          <div className="flex w-full flex-col items-center gap-5">
            {entries.map((entry) => (
              <EntryCard key={entry.id} entry={entry} />
            ))}
          </div>
        ) : (
          <div className="w-full max-w-3xl rounded-2xl border border-dashed border-[#24B1B1]/35 bg-white/90 p-12 text-center text-[#168989] shadow-sm">
            当前分类还没有条目。
          </div>
        )}
      </div>
    </main>
  );
}
