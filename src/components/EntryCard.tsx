import type { Entry, Review } from "@prisma/client";
import { categoryLabel } from "@/lib/categories";
import { MarkdownViewer } from "@/components/MarkdownViewer";

type EntryWithReviews = Entry & { reviews: Review[] };

const infoLabels: Record<string, string> = {
  releaseDate: "发售日",
  collectedAt: "收藏时间",
  collectionType: "状态",
  eps: "话数",
  volumes: "卷数",
  epStatus: "进度",
  volStatus: "卷进度",
  legacyDone: "已完成",
  legacyScore: "旧评分",
  bangumiRating: "Bangumi",
  bangumiRatingTotal: "评分人数"
};

const infoOrder = [
  "releaseDate",
  "collectedAt",
  "collectionType",
  "eps",
  "volumes",
  "epStatus",
  "volStatus",
  "bangumiRating",
  "bangumiRatingTotal"
];

function formatInfo(info: Entry["info"]) {
  if (!info || typeof info !== "object" || Array.isArray(info)) {
    return [];
  }

  const data = info as Record<string, unknown>;
  const infobox = data.infobox && typeof data.infobox === "object" && !Array.isArray(data.infobox)
    ? (data.infobox as Record<string, unknown>)
    : {};
  const merged = { ...infobox, ...data };

  return [...infoOrder, "导演", "作者", "出版社", "平台", "艺术家", "厂牌", "类型"]
    .filter((key, index, items) => items.indexOf(key) === index)
    .filter((key) => merged[key] !== undefined && merged[key] !== null && merged[key] !== "")
    .slice(0, 6)
    .map((key) => {
      const value = merged[key];
      const rendered = Array.isArray(value) ? value.join(", ") : String(value);
      const label = infoLabels[key] ?? key;
      return `${label}: ${rendered}`;
    });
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
    <span className="font-semibold tracking-wide text-[#ff9f43]" title={`${rating}/10`}>
      {value}
    </span>
  );
}

export function EntryCard({ entry }: { entry: EntryWithReviews }) {
  const review = entry.reviews[0];
  const infoItems = formatInfo(entry.info);

  return (
    <article className="group mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-5 rounded-2xl border border-[#24B1B1]/15 bg-white/95 p-5 shadow-[0_12px_34px_rgba(36,177,177,0.09)] transition duration-300 hover:-translate-y-0.5 hover:border-[#24B1B1]/45 hover:shadow-[0_18px_48px_rgba(36,177,177,0.18)] sm:grid-cols-[150px_1fr]">
      <div className="flex h-full items-center justify-center">
        <div className="aspect-[3/4] w-32 overflow-hidden rounded-xl border border-[#24B1B1]/20 bg-[#e8fbfb] shadow-md shadow-[#24B1B1]/10 transition duration-300 group-hover:scale-[1.02] group-hover:shadow-lg sm:w-36">
          {entry.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={entry.coverUrl} alt={entry.title} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-[#168989]">无封面</div>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col items-center text-center sm:items-start sm:text-left">
        <div className="mb-2 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
          <span className="rounded-full bg-[#dff7f7] px-3 py-1 text-xs font-semibold text-[#168989] ring-1 ring-[#24B1B1]/20">
            {categoryLabel(entry.category)}
          </span>
        </div>

        <h3 className="text-xl font-bold leading-tight text-[#138f8f] transition group-hover:text-[#0e7373]">
          {entry.title}
          {entry.titleOrig ? (
            <span className="ml-2 align-middle text-sm font-medium text-stone-400">{entry.titleOrig}</span>
          ) : null}
        </h3>

        {infoItems.length > 0 ? (
          <p className="mt-2 max-w-3xl text-sm leading-6 text-stone-500">{infoItems.join(" / ")}</p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm text-stone-500 sm:justify-start">
          {review ? (
            <>
              <span className="text-base leading-none">{stars(review.rating)}</span>
            </>
          ) : (
            <span>暂无评分</span>
          )}
        </div>

        {review?.longReview ? (
          <details className="mt-3 w-full max-w-3xl">
            <summary className="mx-auto inline-flex cursor-pointer select-none items-center rounded-full border border-[#24B1B1]/30 bg-[#f2ffff] px-4 py-1.5 text-sm font-semibold text-[#168989] transition hover:border-[#24B1B1]/70 hover:bg-[#dff7f7] sm:mx-0">
              展开长评
            </summary>
            <div className="mt-4 rounded-2xl border border-[#24B1B1]/15 bg-[#fbffff] p-5 text-left shadow-inner">
              <MarkdownViewer value={review.longReview} />
            </div>
          </details>
        ) : null}

        <div className="mt-4 w-full max-w-3xl rounded-2xl border border-stone-200 bg-white px-5 py-4 text-left text-[15px] leading-8 text-stone-700 shadow-sm transition group-hover:border-[#24B1B1]/25">
          {review?.shortReview ? (
            <p>{review.shortReview}</p>
          ) : (
            <p className="text-center text-stone-400">暂无短评</p>
          )}
        </div>
      </div>
    </article>
  );
}
