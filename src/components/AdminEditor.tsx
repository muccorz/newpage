"use client";

import "@uiw/react-md-editor/markdown-editor.css";
import "@uiw/react-markdown-preview/markdown.css";

import type { Category } from "@prisma/client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useMemo, useRef, useState } from "react";
import { SmilePicker } from "@/components/SmilePicker";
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
  bangumiId?: number | null;
  title: string;
  titleOrig: string | null;
  coverUrl: string | null;
  info: unknown;
  reviews: ReviewData[];
};

export function AdminEditor({ initialEntries }: { initialEntries: EntryData[] }) {
  const router = useRouter();
  const shortReviewRef = useRef<HTMLTextAreaElement>(null);
  const [entries, setEntries] = useState(initialEntries);
  const [selectedEntryId, setSelectedEntryId] = useState(initialEntries[0]?.id ?? "");
  const [reviewEntryQuery, setReviewEntryQuery] = useState(initialEntries[0]?.title ?? "");
  const selectedEntry = useMemo(
    () => entries.find((entry) => entry.id === selectedEntryId),
    [entries, selectedEntryId]
  );
  const selectedReview = selectedEntry?.reviews[0];
  const filteredReviewEntries = useMemo(() => {
    const query = reviewEntryQuery.trim().toLowerCase();

    if (!query) {
      return entries.slice(0, 8);
    }

    return entries
      .filter((entry) =>
        [entry.title, entry.titleOrig ?? ""].some((value) => value.toLowerCase().includes(query))
      )
      .slice(0, 8);
  }, [entries, reviewEntryQuery]);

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
  const [bangumiSubjectId, setBangumiSubjectId] = useState("");
  const [status, setStatus] = useState("");

  function insertSmile(code: string) {
    const textarea = shortReviewRef.current;
    const start = textarea?.selectionStart ?? reviewForm.shortReview.length;
    const end = textarea?.selectionEnd ?? start;
    const shortReview =
      reviewForm.shortReview.slice(0, start) + code + reviewForm.shortReview.slice(end);

    setReviewForm((current) => ({ ...current, shortReview }));
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + code.length, start + code.length);
    });
  }

  function loadReview(entryId: string) {
    setSelectedEntryId(entryId);
    const entry = entries.find((item) => item.id === entryId);
    const review = entry?.reviews[0];
    setReviewEntryQuery(entry?.title ?? "");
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
    setSelectedEntryId(nextEntry.id);
    setReviewEntryQuery(nextEntry.title);
    setReviewForm({ rating: 8, shortReview: "", longReview: "", imagesText: "" });
    setStatus("条目已保存。");
    router.push(`/?category=${nextEntry.category}`);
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
    body.append("purpose", "markdown");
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

  async function uploadCoverImage(file: File | undefined) {
    if (!file) {
      return;
    }

    const body = new FormData();
    body.append("file", file);
    body.append("purpose", "cover");
    const response = await fetch("/api/upload", { method: "POST", body });

    if (!response.ok) {
      setStatus("封面上传失败。");
      return;
    }

    const data = await response.json();
    setEntryForm((current) => ({ ...current, coverUrl: data.url }));
    setStatus(`封面已上传：${data.url}`);
  }

  async function importBangumiSubject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subjectId = Number(bangumiSubjectId);

    if (!Number.isInteger(subjectId) || subjectId <= 0) {
      setStatus("请输入有效的 Bangumi 作品 ID。");
      return;
    }

    setStatus("正在从 Bangumi 拉取数据...");
    const response = await fetch("/api/admin/bangumi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subjectId })
    });

    if (!response.ok) {
      setStatus("Bangumi 导入失败。");
      return;
    }

    const data = await response.json();
    const nextEntry = { ...data.entry, reviews: [data.review] } as EntryData;
    setEntries((current) => {
      const exists = current.some((entry) => entry.id === nextEntry.id);
      return exists
        ? current.map((entry) => (entry.id === nextEntry.id ? nextEntry : entry))
        : [nextEntry, ...current];
    });
    setSelectedEntryId(nextEntry.id);
    setReviewEntryQuery(nextEntry.title);
    setReviewForm({
      rating: data.review.rating ?? 8,
      shortReview: data.review.shortReview ?? "",
      longReview: data.review.longReview ?? "",
      imagesText: Array.isArray(data.review.images) ? data.review.images.join("\n") : ""
    });
    setBangumiSubjectId("");
    setStatus("Bangumi 数据已导入。");
    router.push(`/?category=${nextEntry.category}`);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <section className="rounded-2xl border border-[#24B1B1]/20 bg-white p-5 shadow-sm shadow-[#24B1B1]/10">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-xl font-semibold text-[#168989]">管理后台</h1>
          <button type="button" onClick={() => signOut()} className="text-sm text-stone-500 hover:text-[#168989]">
            退出
          </button>
        </div>

        <form onSubmit={importBangumiSubject} className="mb-5 rounded-2xl border border-[#24B1B1]/15 bg-[#f7ffff] p-3">
          <h2 className="mb-3 font-medium text-[#168989]">从 Bangumi 导入</h2>
          <div className="flex gap-2">
            <input
              value={bangumiSubjectId}
              onChange={(event) => setBangumiSubjectId(event.target.value)}
              inputMode="numeric"
              placeholder="作品 ID"
              className="min-w-0 flex-1 rounded-xl border border-[#24B1B1]/25 px-3 py-2 outline-none transition focus:border-[#24B1B1] focus:ring-2 focus:ring-[#24B1B1]/15"
            />
            <button className="rounded-xl bg-[#24B1B1] px-4 py-2 font-medium text-white shadow-md shadow-[#24B1B1]/20 transition hover:bg-[#168989]">
              拉取
            </button>
          </div>
        </form>

        <form onSubmit={createEntry} className="space-y-3">
          <h2 className="font-medium text-stone-700">新增条目</h2>
          <select
            value={entryForm.category}
            onChange={(event) => setEntryForm({ ...entryForm, category: event.target.value as Category })}
            className="w-full rounded-xl border border-[#24B1B1]/25 px-3 py-2 outline-none transition focus:border-[#24B1B1] focus:ring-2 focus:ring-[#24B1B1]/15"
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
            className="w-full rounded-xl border border-[#24B1B1]/25 px-3 py-2 outline-none transition focus:border-[#24B1B1] focus:ring-2 focus:ring-[#24B1B1]/15"
          />
          <input
            value={entryForm.titleOrig}
            onChange={(event) => setEntryForm({ ...entryForm, titleOrig: event.target.value })}
            placeholder="原始标题"
            className="w-full rounded-xl border border-[#24B1B1]/25 px-3 py-2 outline-none transition focus:border-[#24B1B1] focus:ring-2 focus:ring-[#24B1B1]/15"
          />
          <div className="rounded-2xl border border-[#24B1B1]/15 bg-[#f7ffff] p-3">
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-[#168989]">封面图</span>
              <label className="cursor-pointer rounded-full bg-[#24B1B1] px-3 py-1.5 text-sm font-semibold text-white shadow-sm shadow-[#24B1B1]/25 transition hover:bg-[#168989]">
                上传封面
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(event) => uploadCoverImage(event.target.files?.[0])}
                  className="hidden"
                />
              </label>
            </div>
            {entryForm.coverUrl ? (
              <div className="mb-3 flex justify-center">
                <div className="aspect-[3/4] w-28 overflow-hidden rounded-xl border border-[#24B1B1]/20 bg-white shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={entryForm.coverUrl} alt="封面预览" className="h-full w-full object-cover" />
                </div>
              </div>
            ) : null}
            <input
              value={entryForm.coverUrl}
              onChange={(event) => setEntryForm({ ...entryForm, coverUrl: event.target.value })}
              placeholder="上传后自动生成路径，也可手动粘贴 URL"
              className="w-full rounded-xl border border-[#24B1B1]/25 px-3 py-2 outline-none transition focus:border-[#24B1B1] focus:ring-2 focus:ring-[#24B1B1]/15"
            />
          </div>
          <textarea
            value={entryForm.infoText}
            onChange={(event) => setEntryForm({ ...entryForm, infoText: event.target.value })}
            rows={6}
            placeholder='{"episodes": 12, "director": "导演名"}'
            className="w-full rounded-xl border border-[#24B1B1]/25 px-3 py-2 font-mono text-sm outline-none transition focus:border-[#24B1B1] focus:ring-2 focus:ring-[#24B1B1]/15"
          />
          <button className="w-full rounded-xl bg-[#24B1B1] px-4 py-2 font-medium text-white shadow-md shadow-[#24B1B1]/20 transition hover:bg-[#168989]">
            保存条目
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-[#24B1B1]/20 bg-white p-5 shadow-sm shadow-[#24B1B1]/10">
        <form onSubmit={saveReview} className="space-y-4">
          <div className="space-y-3">
            <input
              value={reviewEntryQuery}
              onChange={(event) => setReviewEntryQuery(event.target.value)}
              placeholder="搜索条目后选择"
              className="w-full rounded-xl border border-[#24B1B1]/25 px-3 py-2 outline-none transition focus:border-[#24B1B1] focus:ring-2 focus:ring-[#24B1B1]/15"
            />
            <div className="grid max-h-56 gap-2 overflow-y-auto rounded-2xl border border-[#24B1B1]/10 bg-[#f7ffff] p-2">
              {filteredReviewEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => loadReview(entry.id)}
                  className={`rounded-xl px-3 py-2 text-left text-sm transition ${
                    selectedEntryId === entry.id
                      ? "bg-[#24B1B1] text-white shadow-sm"
                      : "bg-white text-stone-700 hover:bg-[#dff7f7] hover:text-[#168989]"
                  }`}
                >
                  <span className="block font-medium">{entry.title}</span>
                  {entry.titleOrig ? <span className="block text-xs opacity-75">{entry.titleOrig}</span> : null}
                </button>
              ))}
              {filteredReviewEntries.length === 0 ? (
                <p className="px-3 py-4 text-center text-sm text-stone-400">没有匹配条目</p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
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
            ref={shortReviewRef}
            value={reviewForm.shortReview}
            onChange={(event) => setReviewForm({ ...reviewForm, shortReview: event.target.value })}
            rows={3}
            placeholder="简评"
            className="w-full rounded-md border border-stone-300 px-3 py-2"
          />
          <SmilePicker onSelect={insertSmile} />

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
