"use client";

import "@uiw/react-md-editor/markdown-editor.css";
import "@uiw/react-markdown-preview/markdown.css";

import type { Category } from "@prisma/client";
import dynamic from "next/dynamic";
import { signOut } from "next-auth/react";
import { useMemo, useState } from "react";
import { categories } from "@/lib/categories";

const MDEditor = dynamic(() => import("@uiw/react-md-editor"), { ssr: false });

type ReviewData = {
  id: string;
  rating: number;
  shortReview: string | null;
  longReview: string | null;
  images: unknown;
};

type EntryData = {
  id: string;
  category: Category;
  title: string;
  titleOrig: string | null;
  coverUrl: string | null;
  info: unknown;
  reviews: ReviewData[];
};

export function AdminEditor({ initialEntries }: { initialEntries: EntryData[] }) {
  const [entries, setEntries] = useState(initialEntries);
  const [selectedEntryId, setSelectedEntryId] = useState(initialEntries[0]?.id ?? "");
  const selectedEntry = useMemo(
    () => entries.find((entry) => entry.id === selectedEntryId),
    [entries, selectedEntryId]
  );
  const selectedReview = selectedEntry?.reviews[0];

  const [entryForm, setEntryForm] = useState({
    category: "ANIME" as Category,
    title: "",
    titleOrig: "",
    coverUrl: "",
    infoText: "{}"
  });
  const [reviewForm, setReviewForm] = useState({
    rating: selectedReview?.rating ?? 8,
    shortReview: selectedReview?.shortReview ?? "",
    longReview: selectedReview?.longReview ?? "",
    imagesText: Array.isArray(selectedReview?.images) ? selectedReview.images.join("\n") : ""
  });
  const [status, setStatus] = useState("");

  function loadReview(entryId: string) {
    setSelectedEntryId(entryId);
    const entry = entries.find((item) => item.id === entryId);
    const review = entry?.reviews[0];
    setReviewForm({
      rating: review?.rating ?? 8,
      shortReview: review?.shortReview ?? "",
      longReview: review?.longReview ?? "",
      imagesText: Array.isArray(review?.images) ? review.images.join("\n") : ""
    });
  }

  async function createEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("正在保存条目...");

    let info: unknown;
    try {
      info = JSON.parse(entryForm.infoText || "{}");
    } catch {
      setStatus("info 必须是合法 JSON。");
      return;
    }

    const response = await fetch("/api/admin/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: entryForm.category,
        title: entryForm.title,
        titleOrig: entryForm.titleOrig,
        coverUrl: entryForm.coverUrl,
        info
      })
    });

    if (!response.ok) {
      setStatus("条目保存失败。");
      return;
    }

    const data = await response.json();
    const nextEntry = { ...data.entry, reviews: [] } as EntryData;
    setEntries([nextEntry, ...entries]);
    setEntryForm({ category: "ANIME", title: "", titleOrig: "", coverUrl: "", infoText: "{}" });
    loadReview(nextEntry.id);
    setStatus("条目已保存。");
  }

  async function saveReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedEntryId) {
      setStatus("请先选择一个条目。");
      return;
    }

    setStatus("正在保存评价...");
    const images = reviewForm.imagesText
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean);

    const response = await fetch("/api/admin/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entryId: selectedEntryId,
        rating: Number(reviewForm.rating),
        shortReview: reviewForm.shortReview,
        longReview: reviewForm.longReview,
        images
      })
    });

    if (!response.ok) {
      setStatus("评价保存失败。");
      return;
    }

    const data = await response.json();
    setEntries((current) =>
      current.map((entry) => (entry.id === selectedEntryId ? { ...entry, reviews: [data.review] } : entry))
    );
    setStatus("评价已保存。");
  }

  async function importMarkdown(file: File | undefined) {
    if (!file) {
      return;
    }
    const text = await file.text();
    setReviewForm((current) => ({ ...current, longReview: text }));
  }

  async function uploadImage(file: File | undefined) {
    if (!file) {
      return;
    }

    const body = new FormData();
    body.append("file", file);
    const response = await fetch("/api/upload", { method: "POST", body });

    if (!response.ok) {
      setStatus("图片上传失败。");
      return;
    }

    const data = await response.json();
    setReviewForm((current) => ({
      ...current,
      longReview: `${current.longReview}\n\n![image](${data.url})`,
      imagesText: `${current.imagesText}${current.imagesText ? "\n" : ""}${data.url}`
    }));
    setStatus(`图片已上传：${data.url}`);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <section className="rounded-lg border border-stone-200 bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-xl font-semibold">管理后台</h1>
          <button type="button" onClick={() => signOut()} className="text-sm text-stone-500 hover:text-stone-950">
            退出
          </button>
        </div>

        <form onSubmit={createEntry} className="space-y-3">
          <h2 className="font-medium">新增条目</h2>
          <select
            value={entryForm.category}
            onChange={(event) => setEntryForm({ ...entryForm, category: event.target.value as Category })}
            className="w-full rounded-md border border-stone-300 px-3 py-2"
          >
            {categories.map((category) => (
              <option key={category.value} value={category.value}>
                {category.label}
              </option>
            ))}
          </select>
          <input
            required
            value={entryForm.title}
            onChange={(event) => setEntryForm({ ...entryForm, title: event.target.value })}
            placeholder="标题"
            className="w-full rounded-md border border-stone-300 px-3 py-2"
          />
          <input
            value={entryForm.titleOrig}
            onChange={(event) => setEntryForm({ ...entryForm, titleOrig: event.target.value })}
            placeholder="原始标题"
            className="w-full rounded-md border border-stone-300 px-3 py-2"
          />
          <input
            value={entryForm.coverUrl}
            onChange={(event) => setEntryForm({ ...entryForm, coverUrl: event.target.value })}
            placeholder="封面图 URL"
            className="w-full rounded-md border border-stone-300 px-3 py-2"
          />
          <textarea
            value={entryForm.infoText}
            onChange={(event) => setEntryForm({ ...entryForm, infoText: event.target.value })}
            rows={6}
            placeholder='{"episodes": 12, "director": "导演名"}'
            className="w-full rounded-md border border-stone-300 px-3 py-2 font-mono text-sm"
          />
          <button className="w-full rounded-md bg-stone-950 px-4 py-2 font-medium text-white hover:bg-stone-800">
            保存条目
          </button>
        </form>
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-5">
        <form onSubmit={saveReview} className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedEntryId}
              onChange={(event) => loadReview(event.target.value)}
              className="min-w-64 rounded-md border border-stone-300 px-3 py-2"
            >
              {entries.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.title}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={10}
              value={reviewForm.rating}
              onChange={(event) => setReviewForm({ ...reviewForm, rating: Number(event.target.value) })}
              className="w-24 rounded-md border border-stone-300 px-3 py-2"
            />
          </div>

          <textarea
            value={reviewForm.shortReview}
            onChange={(event) => setReviewForm({ ...reviewForm, shortReview: event.target.value })}
            rows={3}
            placeholder="简评"
            className="w-full rounded-md border border-stone-300 px-3 py-2"
          />

          <div className="flex flex-wrap gap-3">
            <label className="cursor-pointer rounded-md border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50">
              导入 .md
              <input
                type="file"
                accept=".md,text/markdown,text/plain"
                onChange={(event) => importMarkdown(event.target.files?.[0])}
                className="hidden"
              />
            </label>
            <label className="cursor-pointer rounded-md border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50">
              上传图片
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(event) => uploadImage(event.target.files?.[0])}
                className="hidden"
              />
            </label>
          </div>

          <div data-color-mode="light">
            <MDEditor
              value={reviewForm.longReview}
              onChange={(value) => setReviewForm({ ...reviewForm, longReview: value ?? "" })}
              preview="live"
              height={520}
            />
          </div>

          <textarea
            value={reviewForm.imagesText}
            onChange={(event) => setReviewForm({ ...reviewForm, imagesText: event.target.value })}
            rows={3}
            placeholder="images JSONB 数组来源：每行一个图片 URL"
            className="w-full rounded-md border border-stone-300 px-3 py-2 font-mono text-sm"
          />

          <div className="flex items-center gap-4">
            <button className="rounded-md bg-stone-950 px-5 py-2 font-medium text-white hover:bg-stone-800">
              保存评价
            </button>
            {status ? <p className="text-sm text-stone-500">{status}</p> : null}
          </div>
        </form>
      </section>
    </div>
  );
}
