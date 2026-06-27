"use client";

import { useId, useState } from "react";
import { MarkdownViewer } from "@/components/MarkdownViewer";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlight(value: string | null, query: string) {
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

export function LongReviewToggle({
  title,
  subtitle,
  longReview,
  searchQuery = ""
}: {
  title: string;
  subtitle: string | null;
  longReview: string;
  searchQuery?: string;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="collection-long-review">
      <a
        href={`#${panelId}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={(event) => {
          event.preventDefault();
          setOpen((current) => !current);
        }}
        className="collection-title collection-title-link"
      >
        {highlight(title, searchQuery)}
        <span className={`review-caret ${open ? "is-open" : ""}`} aria-hidden="true">
          ▶
        </span>
        {subtitle ? (
          <span className="collection-subtitle">
            {highlight(subtitle, searchQuery)}
          </span>
        ) : null}
      </a>
      <div id={panelId} data-open={open} className="review-slide mt-4 grid">
        <div className="min-h-0 overflow-hidden">
          <div className="collection-markdown">
            <MarkdownViewer value={longReview} />
          </div>
        </div>
      </div>
    </div>
  );
}
