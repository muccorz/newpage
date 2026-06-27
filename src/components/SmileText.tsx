import type { ReactNode } from "react";
import { smileCodePattern, smileUrlByCode } from "@/lib/smiles";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlightedText(value: string, query: string): ReactNode {
  if (!query) {
    return value;
  }

  return value.split(new RegExp(`(${escapeRegExp(query)})`, "ig")).map((part, index) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <strong key={`${part}-${index}`} className="search-highlight">
        {part}
      </strong>
    ) : (
      part
    )
  );
}

export function SmileText({ value, searchQuery = "" }: { value: string; searchQuery?: string }) {
  return value.split(smileCodePattern).map((part, index) => {
    const url = smileUrlByCode.get(part.toLowerCase());

    if (url) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={`${part}-${index}`} src={url} alt={part} title={part} className="inline-smile" />
      );
    }

    return <span key={`${part}-${index}`}>{highlightedText(part, searchQuery)}</span>;
  });
}
