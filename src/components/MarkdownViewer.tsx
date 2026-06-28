"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import { smileCodePattern, smileUrlByCode } from "@/lib/smiles";

function replaceSmiles(value: string) {
  return value.replace(smileCodePattern, (code) => {
    const url = smileUrlByCode.get(code.toLowerCase());
    return url ? `![${code}](${url} "${code}")` : code;
  });
}

export function MarkdownViewer({ value }: { value: string }) {
  return (
    <article className="prose prose-stone max-w-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw]}
        components={{
          img({ alt, className, ...props }) {
            const isSmile = Boolean(alt && smileUrlByCode.has(alt.toLowerCase()));
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                {...props}
                alt={alt ?? ""}
                className={isSmile ? "inline-smile markdown-smile" : className}
              />
            );
          }
        }}
      >
        {replaceSmiles(value)}
      </ReactMarkdown>
    </article>
  );
}
