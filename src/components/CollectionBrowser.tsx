"use client";

import type { Category, Entry, Review } from "@prisma/client";
import { FormEvent, useEffect, useRef, useState } from "react";
import { EntryCard } from "@/components/EntryCard";
import { categories } from "@/lib/categories";

type EntryWithReviews = Entry & { reviews: Review[] };

export function CollectionBrowser({
  initialCategory,
  initialQuery,
  initialEntries
}: {
  initialCategory: Category;
  initialQuery: string;
  initialEntries: EntryWithReviews[];
}) {
  const [category, setCategory] = useState(initialCategory);
  const [query, setQuery] = useState(initialQuery);
  const [input, setInput] = useState(initialQuery);
  const [entries, setEntries] = useState(initialEntries);
  const [loading, setLoading] = useState(false);
  const requestRef = useRef<AbortController | null>(null);

  async function load(nextCategory: Category, nextQuery: string, updateHistory = true) {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);

    const params = new URLSearchParams({ category: nextCategory });
    if (nextQuery) {
      params.set("q", nextQuery);
    }

    try {
      const response = await fetch(`/api/entries?${params}`, {
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });
      if (!response.ok) {
        throw new Error("加载收藏数据失败");
      }

      const data = (await response.json()) as {
        category: Category;
        query: string;
        entries: EntryWithReviews[];
      };
      setCategory(data.category);
      setQuery(data.query);
      setInput(data.query);
      setEntries(data.entries);

      if (updateHistory) {
        window.history.pushState({}, "", `/?${params}`);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        console.error(error);
      }
    } finally {
      if (requestRef.current === controller) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    function handlePopState() {
      const params = new URLSearchParams(window.location.search);
      const nextCategory =
        categories.find((item) => item.value === params.get("category"))?.value ??
        categories[0].value;
      void load(nextCategory, params.get("q")?.trim() ?? "", false);
    }

    window.addEventListener("popstate", handlePopState);
    return () => {
      requestRef.current?.abort();
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void load(category, input.trim());
  }

  return (
    <>
      <section className="collection-tabs" aria-label="收藏分类">
        <nav>
          {categories.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-current={category === item.value ? "page" : undefined}
              onClick={() => void load(item.value, query)}
            >
              <span className="tab-en">{item.value[0] + item.value.slice(1).toLowerCase()}</span>
              <span className="tab-cn">{item.label}</span>
            </button>
          ))}
        </nav>
      </section>

      <div className="collection-rule" />

      <main className="collection-container">
        <form className="collection-search" onSubmit={submitSearch}>
          <input
            type="search"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Search..."
            aria-label="搜索标题或短评"
          />
          <button type="submit" aria-label="搜索" title="搜索">
            ↵
          </button>
          {query ? (
            <button
              type="button"
              className="search-clear"
              aria-label="清除搜索"
              title="清除搜索"
              onClick={() => void load(category, "")}
            >
              ×
            </button>
          ) : null}
        </form>

        <div className="collection-status" aria-live="polite">
          {loading ? "Loading..." : `${entries.length} items`}
        </div>

        <div className={`collection-list ${loading ? "is-loading" : ""}`}>
          {entries.length > 0 ? (
            entries.map((entry) => (
              <EntryCard key={entry.id} entry={entry} searchQuery={query} />
            ))
          ) : (
            <div className="collection-empty">暂无数据</div>
          )}
        </div>
      </main>
    </>
  );
}

