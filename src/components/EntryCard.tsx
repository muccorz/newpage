import type { Entry, Review } from "@prisma/client";
import Link from "next/link";
import { categoryLabel } from "@/lib/categories";

type EntryWithReviews = Entry & { reviews: Review[] };

export function EntryCard({ entry }: { entry: EntryWithReviews }) {
  const review = entry.reviews[0];

  return (
    <Link
      href={`/entries/${entry.id}`}
      className="grid grid-cols-[88px_1fr] gap-4 rounded-lg border border-stone-200 bg-white p-3 shadow-sm transition hover:border-stone-300 hover:shadow"
    >
      <div className="aspect-[3/4] overflow-hidden rounded-md bg-stone-100">
        {entry.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={entry.coverUrl} alt={entry.title} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-stone-400">
            无封面
          </div>
        )}
      </div>
      <div className="min-w-0">
        <div className="mb-2 flex items-center gap-2">
          <span className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-600">
            {categoryLabel(entry.category)}
          </span>
          {review ? <span className="text-sm font-semibold text-amber-700">{review.rating}/10</span> : null}
        </div>
        <h3 className="truncate font-semibold">{entry.title}</h3>
        {entry.titleOrig ? <p className="truncate text-sm text-stone-500">{entry.titleOrig}</p> : null}
        {review?.shortReview ? (
          <p className="mt-3 line-clamp-3 text-sm leading-6 text-stone-700">{review.shortReview}</p>
        ) : (
          <p className="mt-3 text-sm text-stone-400">暂无评价</p>
        )}
      </div>
    </Link>
  );
}
