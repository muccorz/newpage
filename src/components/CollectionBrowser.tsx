"use client";

import type { Category, Entry, Review } from "@prisma/client";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { EntryCard } from "@/components/EntryCard";
import { categories } from "@/lib/categories";

type EntryWithReviews = Entry & { reviews: Review[] };

export function CollectionBrowser({
  initialCategory,
  initialQuery,
  initialPage,
  initialTotal,
  initialTotalPages,
  initialEntries
}: {
  initialCategory: Category;
  initialQuery: string;
  initialPage: number;
  initialTotal: number;
  initialTotalPages: number;
  initialEntries: EntryWithReviews[];
}) {
  const [category, setCategory] = useState(initialCategory);
  const [query, setQuery] = useState(initialQuery);
  const [input, setInput] = useState(initialQuery);
  const [page, setPage] = useState(initialPage);
  const [jumpPage, setJumpPage] = useState(String(initialPage));
  const [total, setTotal] = useState(initialTotal);
  const [totalPages, setTotalPages] = useState(initialTotalPages);
  const [entries, setEntries] = useState(initialEntries);
  const [loading, setLoading] = useState(false);
  const requestRef = useRef<AbortController | null>(null);

  const visiblePages = useMemo(() => {
    const start = Math.max(1, Math.min(page - 2, totalPages - 4));
    return Array.from({ length: Math.min(5, totalPages) }, (_, index) => start + index);
  }, [page, totalPages]);

  async function load(
    nextCategory: Category,
    nextQuery: string,
    nextPage = 1,
    updateHistory = true
  ) {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);

    const params = new URLSearchParams({ category: nextCategory });
    if (nextQuery) {
      params.set("q", nextQuery);
    }
    if (nextPage > 1) {
      params.set("page", String(nextPage));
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
        page: number;
        total: number;
        totalPages: number;
        entries: EntryWithReviews[];
      };
      setCategory(data.category);
      setQuery(data.query);
      setInput(data.query);
      setPage(data.page);
      setJumpPage(String(data.page));
      setTotal(data.total);
      setTotalPages(data.totalPages);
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
      void load(
        nextCategory,
        params.get("q")?.trim() ?? "",
        Number.parseInt(params.get("page") ?? "1", 10) || 1,
        false
      );
    }

    window.addEventListener("popstate", handlePopState);
    return () => {
      requestRef.current?.abort();
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void load(category, input.trim(), 1);
  }

  function submitJump(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = Math.min(totalPages, Math.max(1, Number.parseInt(jumpPage, 10) || page));
    void load(category, query, target);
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
              onClick={() => void load(item.value, query, 1)}
            >
              {item.value[0] + item.value.slice(1).toLowerCase()}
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
              onClick={() => void load(category, "", 1)}
            >
              ×
            </button>
          ) : null}
        </form>

        <div className="collection-status" aria-live="polite">
          {loading ? "Loading..." : `${total} items`}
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

        {totalPages > 1 ? (
          <nav className="collection-pagination" aria-label="分页">
            <button type="button" disabled={page === 1} onClick={() => void load(category, query, 1)}>
              首页
            </button>
            <button
              type="button"
              disabled={page === 1}
              onClick={() => void load(category, query, page - 1)}
            >
              上一页
            </button>
            <div className="pagination-pages">
              {visiblePages.map((pageNumber) => (
                <button
                  key={pageNumber}
                  type="button"
                  aria-current={pageNumber === page ? "page" : undefined}
                  onClick={() => void load(category, query, pageNumber)}
                >
                  {pageNumber}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={page === totalPages}
              onClick={() => void load(category, query, page + 1)}
            >
              下一页
            </button>
            <button
              type="button"
              disabled={page === totalPages}
              onClick={() => void load(category, query, totalPages)}
            >
              尾页
            </button>
            <span className="pagination-count">
              {page} / {totalPages}
            </span>
            <form className="pagination-jump" onSubmit={submitJump}>
              <input
                type="number"
                min={1}
                max={totalPages}
                value={jumpPage}
                onChange={(event) => setJumpPage(event.target.value)}
                aria-label="跳转页码"
              />
              <button type="submit">跳转</button>
            </form>
          </nav>
        ) : null}
      </main>
    </>
  );
}
