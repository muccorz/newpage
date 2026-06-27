import type { Entry, Review } from "@prisma/client";
import type { ReactNode } from "react";
import { LongReviewToggle } from "@/components/LongReviewToggle";

type EntryWithReviews = Entry & { reviews: Review[] };

function formatDateOnly(value: unknown) {
  if (!value) {
    return null;
  }

  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    return String(value).split("T")[0] || null;
  }

  return date.toISOString().slice(0, 10);
}

function formatInfo(info: Entry["info"]) {
  if (!info || typeof info !== "object" || Array.isArray(info)) {
    return [];
  }

  const data = info as Record<string, unknown>;
  const collectedAt = formatDateOnly(data.collectedAt ?? data.collectionUpdatedAt);
  return collectedAt ? [collectedAt] : [];
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlight(value: string | null | undefined, query: string): ReactNode {
  if (!value) {
    return null;
  }

  if (!query) {
    return value;
  }

  const parts = value.split(new RegExp(`(${escapeRegExp(query)})`, "ig"));
  return parts.map((part, index) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <mark key={`${part}-${index}`} className="rounded bg-[#dff7f7] px-0.5 text-[#0e7373]">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

function stars(rating?: number | null) {
  if (!rating || rating <= 0) {
    return <span className="text-stone-400">未评分</span>;
  }

  const normalized = Math.max(1, Math.min(10, Math.round(rating)));
  const full = Math.floor(normalized / 2);
  const half = normalized % 2 === 1;
  const value = `${"★".repeat(full)}${half ? "☆" : ""}`;

  return (
    <span className="font-semibold tracking-wide text-[#24B1B1]" title={`${rating}/10`}>
      {value}
    </span>
  );
}

export function EntryCard({ entry, searchQuery = "" }: { entry: EntryWithReviews; searchQuery?: string }) {
  const review = entry.reviews[0];
  const infoItems = formatInfo(entry.info);
  const mainTitle = entry.category === "ANIME" && entry.titleOrig ? entry.titleOrig : entry.title;
  const subTitle = entry.category === "ANIME" && entry.titleOrig ? entry.title : entry.titleOrig;
  const highlightedTitle = highlight(mainTitle, searchQuery);
  const highlightedSubTitle = highlight(subTitle, searchQuery);
  const highlightedShortReview = highlight(review?.shortReview, searchQuery);

  return (
    <article className="collection-item">
      <div className="collection-cover-wrap">
        <div className="collection-cover">
          {entry.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={entry.coverUrl} alt={entry.title} className="h-full w-full object-cover" />
          ) : (
            <div className="cover-empty">无封面</div>
          )}
        </div>
      </div>

      <div className="collection-copy">
        {review?.longReview ? (
          <LongReviewToggle
            title={mainTitle}
            subtitle={subTitle}
            longReview={review.longReview}
            searchQuery={searchQuery}
          />
        ) : (
          <h3 className="collection-title">
            {highlightedTitle}
            {subTitle ? (
              <span className="collection-subtitle">{highlightedSubTitle}</span>
            ) : null}
          </h3>
        )}

        {infoItems.length > 0 ? (
          <p className="collection-time">{infoItems.join(" / ")}</p>
        ) : null}

        <div className="collection-score">
          {review ? (
            <span>{stars(review.rating)}</span>
          ) : (
            <span>暂无评分</span>
          )}
        </div>

        <div className="collection-review">
          {review?.shortReview ? (
            <p>{highlightedShortReview}</p>
          ) : (
            <p className="text-center text-stone-400">暂无短评</p>
          )}
        </div>
      </div>
    </article>
  );
}
