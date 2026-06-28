import { notFound } from "next/navigation";
import { MarkdownViewer } from "@/components/MarkdownViewer";
import { SmileText } from "@/components/SmileText";
import { categoryLabel } from "@/lib/categories";
import { prisma } from "@/lib/prisma";

export default async function EntryDetail({ params }: { params: { id: string } }) {
  const entry = await prisma.entry.findUnique({
    where: { id: params.id },
    include: {
      reviews: {
        orderBy: { updatedAt: "desc" },
        take: 1
      }
    }
  });

  if (!entry) {
    notFound();
  }

  const review = entry.reviews[0];
  const info = entry.info && typeof entry.info === "object" && !Array.isArray(entry.info) ? entry.info : {};

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="grid gap-8 md:grid-cols-[240px_1fr]">
        <aside>
          <div className="aspect-[3/4] overflow-hidden rounded-lg bg-stone-100 shadow-sm">
            {entry.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={entry.coverUrl} alt={entry.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-stone-400">无封面</div>
            )}
          </div>
        </aside>

        <section>
          <span className="rounded bg-stone-200 px-2 py-1 text-xs text-stone-700">
            {categoryLabel(entry.category)}
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">{entry.title}</h1>
          {entry.titleOrig ? <p className="mt-2 text-stone-500">{entry.titleOrig}</p> : null}

          <dl className="mt-6 grid gap-3 rounded-lg border border-stone-200 bg-white p-4 sm:grid-cols-2">
            {Object.entries(info as Record<string, unknown>).map(([key, value]) => (
              <div key={key}>
                <dt className="text-xs uppercase text-stone-400">{key}</dt>
                <dd className="mt-1 text-sm text-stone-700">
                  {Array.isArray(value) ? value.join(", ") : String(value)}
                </dd>
              </div>
            ))}
          </dl>

          <section className="mt-8 rounded-lg border border-stone-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">评价</h2>
              {review?.rating ? (
                <span className="text-lg font-bold text-amber-700">{review.rating}/10</span>
              ) : null}
            </div>
            {review ? (
              <>
                {review.shortReview ? (
                  <p className="leading-7 text-stone-700">
                    <SmileText value={review.shortReview} />
                  </p>
                ) : null}
                {review.longReview ? (
                  <details className="mt-6">
                    <summary className="cursor-pointer text-sm font-medium text-stone-700">
                      展开长评
                    </summary>
                    <div className="mt-4 border-t border-stone-100 pt-4">
                      <MarkdownViewer value={review.longReview} />
                    </div>
                  </details>
                ) : null}
              </>
            ) : (
              <p className="text-stone-500">暂无评价。</p>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}
