import type { Entry, Review } from "@prisma/client";
import type { ReactNode } from "react";
import { LongReviewToggle } from "@/components/LongReviewToggle";
import { SmileText } from "@/components/SmileText";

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

function formatInfo(info: Entry["info"], createdAt: Entry["createdAt"]) {
  if (!info || typeof info !== "object" || Array.isArray(info)) {
    return [formatDateOnly(createdAt)].filter((value): value is string => Boolean(value));
  }

  const data = info as Record<string, unknown>;
  const collectedAt = formatDateOnly(
    data.collectedAt ?? data.collectionUpdatedAt ?? createdAt
  );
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
      <strong key={`${part}-${index}`} className="search-highlight">
        {part}
      </strong>
    ) : (
      part
    )
  );
}

function stars(rating?: number | null) {
  if (!rating || rating <= 0) {
    return null;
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

export function EntryCard({ entry, searchQuery = "", onTagClick }: { entry: EntryWithReviews; searchQuery?: string; onTagClick?: (tag: string) => void }) {
  const review = entry.reviews[0];
  const infoItems = formatInfo(entry.info, entry.createdAt);
  const mainTitle = entry.category === "ANIME" && entry.titleOrig ? entry.titleOrig : entry.title;
  const subTitle = entry.category === "ANIME" && entry.titleOrig ? entry.title : entry.titleOrig;
  const highlightedTitle = highlight(mainTitle, searchQuery);
  const highlightedSubTitle = highlight(subTitle, searchQuery);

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
            {subTitle ? <span className="collection-subtitle">{highlightedSubTitle}</span> : null}
          </h3>
        )}

        {entry.tags.length > 0 ? (
          <div className="collection-entry-tags" aria-label="标签">
            {entry.tags.map((tag) => <button type="button" key={tag} onClick={() => onTagClick?.(tag)}>{tag}</button>)}
          </div>
        ) : null}

        {infoItems.length > 0 ? (
          <p className="collection-time">{infoItems.join(" / ")}</p>
        ) : null}

        <div className="collection-score">
          {review?.rating ? (
            <span>{stars(review.rating)}</span>
          ) : null}
        </div>

        <div className="collection-review">
          {review?.shortReview ? (
            <p>
              <SmileText value={review.shortReview} searchQuery={searchQuery} />
            </p>
          ) : (
            <p className="text-center text-stone-400">暂无短评</p>
          )}
        </div>
      </div>
    </article>
  );
}
