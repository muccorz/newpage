"use client";

import type { Category, Entry, Review } from "@prisma/client";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EntryCard } from "@/components/EntryCard";
import { categories } from "@/lib/categories";

type EntryWithReviews = Entry & { reviews: Review[] };
type EntrySort = "desc" | "asc" | "score";
type Theme = "light" | "night";

const sortOptions: Array<{ value: EntrySort; label: string; icon: string }> = [
  { value: "desc", label: "按时间从新到旧", icon: "↓" },
  { value: "asc", label: "按时间从旧到新", icon: "↑" },
  { value: "score", label: "按评分从高到低", icon: "★" }
];

function entrySort(value: string | null): EntrySort {
  return value === "asc" || value === "score" ? value : "desc";
}

export function CollectionBrowser({
  initialCategory,
  initialQuery,
  initialTag,
  initialTags,
  initialSort,
  initialPage,
  initialTotalPages,
  initialEntries
}: {
  initialCategory: Category;
  initialQuery: string;
  initialTag: string;
  initialTags: Array<{ name: string; count: number }>;
  initialSort: EntrySort;
  initialPage: number;
  initialTotalPages: number;
  initialEntries: EntryWithReviews[];
}) {
  const [category, setCategory] = useState(initialCategory);
  const [query, setQuery] = useState(initialQuery);
  const [tag, setTag] = useState(initialTag);
  const [tags, setTags] = useState(initialTags);
  const [showAllTags, setShowAllTags] = useState(false);
  const [sort, setSort] = useState<EntrySort>(initialSort);
  const [input, setInput] = useState(initialQuery);
  const [page, setPage] = useState(initialPage);
  const [jumpPage, setJumpPage] = useState(String(initialPage));
  const [totalPages, setTotalPages] = useState(initialTotalPages);
  const [entries, setEntries] = useState(initialEntries);
  const [loading, setLoading] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [theme, setTheme] = useState<Theme>("light");
  const requestRef = useRef<AbortController | null>(null);

  const visiblePages = useMemo(() => {
    const count = isMobile ? 3 : 5;
    const offset = Math.floor(count / 2);
    const start = Math.max(1, Math.min(page - offset, totalPages - count + 1));
    return Array.from({ length: Math.min(count, totalPages) }, (_, index) => start + index);
  }, [isMobile, page, totalPages]);

  const load = useCallback(
    async (
      nextCategory: Category,
      nextQuery: string,
      nextPage = 1,
      nextSort: EntrySort = sort,
      nextTag = tag,
      updateHistory = true
    ) => {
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
      if (nextSort !== "desc") {
        params.set("sort", nextSort);
      }
      if (nextTag) params.set("tag", nextTag);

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
          sort: EntrySort;
          tag: string;
          tags: Array<{ name: string; count: number }>;
          page: number;
          total: number;
          totalPages: number;
          entries: EntryWithReviews[];
        };
        setCategory(data.category);
        setQuery(data.query);
        setSort(data.sort);
        setTag(data.tag);
        setTags(data.tags);
        if (data.category !== category) setShowAllTags(false);
        setInput(data.query);
        setPage(data.page);
        setJumpPage(String(data.page));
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
    },
    [category, sort, tag]
  );

  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const updateMobile = () => setIsMobile(media.matches);
    updateMobile();
    media.addEventListener("change", updateMobile);

    function handlePopState() {
      const params = new URLSearchParams(window.location.search);
      const nextCategory =
        categories.find((item) => item.value === params.get("category"))?.value ??
        categories[0].value;
      void load(
        nextCategory,
        params.get("q")?.trim() ?? "",
        Number.parseInt(params.get("page") ?? "1", 10) || 1,
        entrySort(params.get("sort")),
        params.get("tag")?.trim() ?? "",
        false
      );
    }

    window.addEventListener("popstate", handlePopState);
    return () => {
      requestRef.current?.abort();
      media.removeEventListener("change", updateMobile);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [load]);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("collection-theme");
    const nextTheme: Theme = savedTheme === "night" ? "night" : "light";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
  }, []);

  function toggleTheme() {
    const nextTheme = theme === "light" ? "night" : "light";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem("collection-theme", nextTheme);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void load(category, input.trim(), 1, sort);
  }

  function submitJump(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = Math.min(totalPages, Math.max(1, Number.parseInt(jumpPage, 10) || page));
    void load(category, query, target, sort);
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
              onClick={() => void load(item.value, query, 1, sort, "")}
            >
              {item.value[0] + item.value.slice(1).toLowerCase()}
            </button>
          ))}
        </nav>
      </section>

      <a className="collection-rule" href="/admin" aria-label="进入后台管理" />

      <main className="collection-container">
        <div className="collection-sort" aria-label="排序方式">
          {sortOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              className={sort === option.value ? "is-active" : ""}
              aria-pressed={sort === option.value}
              aria-label={option.label}
              title={option.label}
              onClick={() => void load(category, query, 1, option.value)}
            >
              <span aria-hidden="true">{option.icon}</span>
            </button>
          ))}
        </div>

        <form className="collection-search" onSubmit={submitSearch}>
          <div className="collection-search-field">
            <input
              type="search"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Search..."
              aria-label="搜索标题或短评"
            />
            <button type="submit" className="search-submit" aria-label="搜索" title="搜索">
              ↵
            </button>
            {query ? (
              <button
                type="button"
                className="search-clear"
                aria-label="清除搜索"
                title="清除搜索"
                onClick={() => void load(category, "", 1, sort)}
              >
                ×
              </button>
            ) : null}
          </div>
        </form>

        {tags.length > 0 ? (
          <div className="collection-tag-filter" aria-label="按标签筛选">
            <button type="button" className={!tag ? "is-active" : ""} onClick={() => void load(category, query, 1, sort, "")}>全部</button>
            {tags.slice(0, showAllTags ? tags.length : 4).map((item) => (
              <button key={item.name} type="button" className={tag === item.name ? "is-active" : ""} onClick={() => void load(category, query, 1, sort, item.name)}>
                <span>{item.name}</span><small>{item.count}</small>
              </button>
            ))}
            {tags.length > 4 ? (
              <button type="button" className="tag-expand" aria-expanded={showAllTags} onClick={() => setShowAllTags((value) => !value)}>
                {showAllTags ? "收起" : `更多 +${tags.length - 4}`}
              </button>
            ) : null}
          </div>
        ) : null}

        <button
          type="button"
          className="theme-toggle"
          aria-label={theme === "light" ? "切换到夜间主题" : "切换到日间主题"}
          title={theme === "light" ? "夜间主题" : "日间主题"}
          onClick={toggleTheme}
        >
          <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span>
        </button>

        <div
          className={`collection-list ${loading ? "is-loading" : ""}`}
          aria-busy={loading}
        >
          {entries.length > 0 ? (
            entries.map((entry) => (
              <EntryCard key={entry.id} entry={entry} searchQuery={query} onTagClick={(nextTag) => void load(category, query, 1, sort, nextTag)} />
            ))
          ) : (
            <div className="collection-empty">暂无数据</div>
          )}
        </div>

        {totalPages > 1 ? (
          <nav className="collection-pagination" aria-label="分页">
            <button
              type="button"
              disabled={page === 1}
              onClick={() => void load(category, query, 1, sort)}
            >
              首页
            </button>
            <button
              type="button"
              disabled={page === 1}
              onClick={() => void load(category, query, page - 1, sort)}
            >
              上一页
            </button>
            <div className="pagination-pages">
              {visiblePages.map((pageNumber) => (
                <button
                  key={pageNumber}
                  type="button"
                  aria-current={pageNumber === page ? "page" : undefined}
                  onClick={() => void load(category, query, pageNumber, sort)}
                >
                  {pageNumber}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={page === totalPages}
              onClick={() => void load(category, query, page + 1, sort)}
            >
              下一页
            </button>
            <button
              type="button"
              disabled={page === totalPages}
              onClick={() => void load(category, query, totalPages, sort)}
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
