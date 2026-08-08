"use client";

import "@uiw/react-md-editor/markdown-editor.css";
import "@uiw/react-markdown-preview/markdown.css";

import type { Category } from "@prisma/client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useCallback, useRef, useState } from "react";
import { SmilePicker } from "@/components/SmilePicker";
import { categories } from "@/lib/categories";

const MDEditor = dynamic(() => import("@uiw/react-md-editor"), { ssr: false });

type ReviewData = {
  id: string;
  rating: number | null;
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

// 上传进度状态
type UploadProgress = {
  type: "image" | "folder";
  fileName?: string;
  current: number;
  total: number;
  status: string;
};

type InfoRow = {
  key: string;
  value: string;
};

function parseInfoValue(value: string): unknown {
  const trimmed = value.trim();
  if (!trimmed) return "";

  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

export function AdminEditor({ initialEntries }: { initialEntries: EntryData[] }) {
  const router = useRouter();
  const shortReviewRef = useRef<HTMLTextAreaElement>(null);
  const [entries, setEntries] = useState(initialEntries);
  const [selectedEntryId, setSelectedEntryId] = useState("");
  const [reviewEntryQuery, setReviewEntryQuery] = useState("");
  const [filteredReviewEntries, setFilteredReviewEntries] = useState<EntryData[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // 搜索条目：先查本地缓存，再调用 API 查全库
  const searchEntries = useCallback(async (query: string) => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      setFilteredReviewEntries([]);
      return;
    }

    // 先展示本地结果（快速响应）
    const localResults = entries
      .filter((entry) =>
        [entry.title, entry.titleOrig ?? ""].some((value) => value.toLowerCase().includes(trimmed))
      )
      .slice(0, 8);

    if (localResults.length > 0) {
      setFilteredReviewEntries(localResults);
    }

    // 同时从服务端搜索全部数据
    setIsSearching(true);
    try {
      const response = await fetch(`/api/admin/entries/search?q=${encodeURIComponent(trimmed)}`);
      if (response.ok) {
        const data = await response.json();
        if (data.entries && data.entries.length > 0) {
          setFilteredReviewEntries(data.entries);
          // 合并到本地 entries 缓存
          setEntries((prev) => {
            const merged = [...prev];
            for (const apiEntry of data.entries) {
              if (!merged.some((e) => e.id === apiEntry.id)) {
                merged.push(apiEntry);
              }
            }
            return merged;
          });
        }
      }
    } catch {
      // 静默失败，本地结果已展示
    } finally {
      setIsSearching(false);
    }
  }, [entries]);

  function handleSearchChange(value: string) {
    setReviewEntryQuery(value);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => searchEntries(value), 250);
  }

  const [entryForm, setEntryForm] = useState({
    category: "ANIME" as Category,
    title: "",
    titleOrig: "",
    coverUrl: ""
  });
  const [infoRows, setInfoRows] = useState<InfoRow[]>([{ key: "", value: "" }]);
  const [reviewForm, setReviewForm] = useState({
    rating: "",
    shortReview: "",
    longReview: "",
    imagesText: ""
  });
  const [selectedEntryCategory, setSelectedEntryCategory] = useState<Category | null>(null);
  const [bangumiSubjectId, setBangumiSubjectId] = useState("");
  const [status, setStatus] = useState("");
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);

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
    setSelectedEntryCategory(entry?.category ?? null);
    setReviewForm({
      rating: review?.rating?.toString() ?? "",
      shortReview: review?.shortReview ?? "",
      longReview: review?.longReview ?? "",
      imagesText: Array.isArray(review?.images) ? review.images.join("\n") : ""
    });
  }

  // 统一保存：创建新条目时连带保存评价；已选条目时只保存评价
  async function saveAll(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // 如果已选中一个条目，只保存评价
    if (selectedEntryId) {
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
          rating: reviewForm.rating === "" ? null : Number(reviewForm.rating),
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
      return;
    }

    // 否则创建新条目
    setStatus("正在保存条目...");

    const filledInfoRows = infoRows.filter(({ key, value }) => key.trim() || value.trim());
    if (filledInfoRows.some(({ key }) => !key.trim())) {
      setStatus("其他信息中有一行缺少键名。");
      return;
    }

    const infoKeys = filledInfoRows.map(({ key }) => key.trim());
    if (new Set(infoKeys).size !== infoKeys.length) {
      setStatus("其他信息的键名不能重复。");
      return;
    }

    const info = Object.fromEntries(
      filledInfoRows.map(({ key, value }) => [key.trim(), parseInfoValue(value)])
    );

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

    // 如果写了评价，一同保存
    if (reviewForm.longReview || reviewForm.shortReview) {
      setStatus("正在保存条目和评价...");
      const images = reviewForm.imagesText
        .split("\n")
        .map((item) => item.trim())
        .filter(Boolean);

      const reviewRes = await fetch("/api/admin/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryId: nextEntry.id,
          rating: reviewForm.rating === "" ? null : Number(reviewForm.rating),
          shortReview: reviewForm.shortReview,
          longReview: reviewForm.longReview,
          images
        })
      });

      if (reviewRes.ok) {
        const reviewData = await reviewRes.json();
        nextEntry.reviews = [reviewData.review];
      }
    }

    setEntries([nextEntry, ...entries]);
    setEntryForm({ category: "ANIME", title: "", titleOrig: "", coverUrl: "" });
    setInfoRows([{ key: "", value: "" }]);
    setSelectedEntryId(nextEntry.id);
    setReviewEntryQuery(nextEntry.title);
    setReviewForm({ rating: "", shortReview: "", longReview: "", imagesText: "" });
    setStatus("条目已保存。");
    router.push(`/?category=${nextEntry.category}`);
  }

  async function importMarkdown(file: File | undefined) {
    if (!file) {
      return;
    }
    const text = await file.text();
    setReviewForm((current) => ({ ...current, longReview: text }));
  }

  // 用 XMLHttpRequest 上传单个文件，支持真实进度
  function uploadFileWithProgress(file: File, purpose: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const formData = new FormData();
      formData.append("file", file);
      formData.append("purpose", purpose);

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          const pct = Math.round((e.loaded / e.total) * 100);
          setUploadProgress((prev) =>
            prev ? { ...prev, status: `上传中 ${pct}% (${(e.loaded / 1024 / 1024).toFixed(1)}MB)` } : prev
          );
        }
      };

      xhr.onload = () => {
        if (xhr.status === 200) {
          try {
            const data = JSON.parse(xhr.responseText);
            resolve(data.url);
          } catch {
            reject(new Error("解析响应失败"));
          }
        } else {
          reject(new Error(`上传失败 (${xhr.status})`));
        }
      };

      xhr.onerror = () => reject(new Error("网络错误"));
      xhr.onabort = () => reject(new Error("上传已取消"));

      xhr.open("POST", "/api/upload");
      xhr.send(formData);
    });
  }

  async function uploadImage(file: File | undefined) {
    if (!file) {
      return;
    }

    setUploadProgress({ type: "image", fileName: file.name, current: 0, total: 1, status: "准备上传..." });

    try {
      const url = await uploadFileWithProgress(file, "markdown");
      setReviewForm((current) => ({
        ...current,
        longReview: `${current.longReview}\n\n![image](${url})`,
        imagesText: `${current.imagesText}${current.imagesText ? "\n" : ""}${url}`
      }));
      setUploadProgress(null);
      setStatus(`图片已上传：${url}`);
    } catch (err) {
      setUploadProgress(null);
      setStatus(`上传失败：${err instanceof Error ? err.message : "未知错误"}`);
    }
  }

  async function uploadCoverImage(file: File | undefined) {
    if (!file) {
      return;
    }

    setStatus("正在上传封面...");
    const body = new FormData();
    body.append("file", file);
    body.append("purpose", "cover");
    // 如果已填标题，用标题做封面文件名
    if (entryForm.title.trim()) {
      body.append("entryTitle", entryForm.title.trim());
    }
    const response = await fetch("/api/upload", { method: "POST", body });

    if (!response.ok) {
      setStatus("封面上传失败。");
      return;
    }

    const data = await response.json();
    setEntryForm((current) => ({ ...current, coverUrl: data.url }));
    setStatus(`封面已上传：${data.url}`);
  }

  // 上传整个文件夹：自动处理 markdown 文件及其引用的图片
  async function uploadFolder(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;

    // 将 FileList 转为数组并按类型分类
    const files = Array.from(fileList);
    const mdFiles = files.filter((f) => f.name.endsWith(".md") || f.name.endsWith(".markdown"));
    const imageFiles = files.filter((f) => {
      const ext = f.name.split(".").pop()?.toLowerCase() || "";
      return (
        ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(f.type) ||
        ["jpg", "jpeg", "png", "webp", "gif"].includes(ext)
      );
    });

    if (mdFiles.length === 0 && imageFiles.length === 0) {
      setStatus("文件夹中未找到 markdown 文件或图片文件。");
      return;
    }

    // 上传所有图片
    setUploadProgress({
      type: "folder",
      current: 0,
      total: imageFiles.length,
      status: `正在上传图片 (0/${imageFiles.length})...`
    });

    // 建立文件名到 URL 的映射
    const imageUrlMap = new Map<string, string>();

    for (let i = 0; i < imageFiles.length; i++) {
      const imgFile = imageFiles[i];
      setUploadProgress({
        type: "folder",
        fileName: imgFile.name,
        current: i + 1,
        total: imageFiles.length,
        status: `正在上传图片 (${i + 1}/${imageFiles.length}): ${imgFile.name}`
      });

      try {
        const url = await uploadFileWithProgress(imgFile, "markdown");
        imageUrlMap.set(imgFile.name, url);
        imageUrlMap.set(decodeURIComponent(imgFile.name), url);
      } catch {
        // 单个图片失败继续
      }
    }

    // 处理每一个 markdown 文件
    for (const mdFile of mdFiles) {
      setUploadProgress({
        type: "folder",
        fileName: mdFile.name,
        current: imageFiles.length + 1,
        total: imageFiles.length + mdFiles.length,
        status: `处理 markdown: ${mdFile.name}`
      });

      let content = await mdFile.text();

      // 替换 markdown 中的图片引用
      // 匹配 ![alt](filename) 或 ![](filename) 或 <img src="filename">
      const imageRefRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
      content = content.replace(imageRefRegex, (match, alt, filename) => {
        // 如果是 URL 则不变
        if (filename.startsWith("http://") || filename.startsWith("https://") || filename.startsWith("/")) {
          return match;
        }
        // 提取纯文件名（去掉路径）
        const basename = filename.split("/").pop()?.split("\\").pop() || filename;
        const uploadedUrl = imageUrlMap.get(basename) || imageUrlMap.get(decodeURIComponent(basename));
        if (uploadedUrl) {
          return `![${alt}](${uploadedUrl})`;
        }
        return match;
      });

      // 也处理 HTML img 标签
      const htmlImgRegex = /<img\s+[^>]*src="([^"]+)"[^>]*\/?>/gi;
      content = content.replace(htmlImgRegex, (match, src) => {
        if (src.startsWith("http://") || src.startsWith("https://") || src.startsWith("/")) {
          return match;
        }
        const basename = src.split("/").pop()?.split("\\").pop() || src;
        const uploadedUrl = imageUrlMap.get(basename) || imageUrlMap.get(decodeURIComponent(basename));
        if (uploadedUrl) {
          return match.replace(src, uploadedUrl);
        }
        return match;
      });

      // 将处理后的内容填入 longReview（最后一个 md 文件）
      setReviewForm((current) => ({ ...current, longReview: content }));
    }

    setUploadProgress(null);
    const uploadedCount = imageUrlMap.size;
    setStatus(`文件夹导入完成：上传了 ${uploadedCount} 张图片，处理了 ${mdFiles.length} 个 markdown 文件`);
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
      rating: data.review.rating?.toString() ?? "",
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

        <form onSubmit={saveAll} className="space-y-3">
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
          <div className="rounded-2xl border border-[#24B1B1]/15 bg-[#f7ffff] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-[#168989]">其他信息</span>
              <button
                type="button"
                onClick={() => setInfoRows((rows) => [...rows, { key: "", value: "" }])}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-[#24B1B1] text-lg leading-none text-white transition hover:bg-[#168989]"
                aria-label="新增一行键值对"
                title="新增一行"
              >
                +
              </button>
            </div>
            <div className="space-y-2">
              {infoRows.map((row, index) => (
                <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_32px] gap-2">
                  <input
                    value={row.key}
                    onChange={(event) =>
                      setInfoRows((rows) =>
                        rows.map((item, rowIndex) =>
                          rowIndex === index ? { ...item, key: event.target.value } : item
                        )
                      )
                    }
                    placeholder="键"
                    className="min-w-0 rounded-lg border border-[#24B1B1]/25 px-3 py-2 text-sm outline-none transition focus:border-[#24B1B1] focus:ring-2 focus:ring-[#24B1B1]/15"
                  />
                  <input
                    value={row.value}
                    onChange={(event) =>
                      setInfoRows((rows) =>
                        rows.map((item, rowIndex) =>
                          rowIndex === index ? { ...item, value: event.target.value } : item
                        )
                      )
                    }
                    placeholder="值"
                    className="min-w-0 rounded-lg border border-[#24B1B1]/25 px-3 py-2 text-sm outline-none transition focus:border-[#24B1B1] focus:ring-2 focus:ring-[#24B1B1]/15"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setInfoRows((rows) =>
                        rows.length === 1
                          ? [{ key: "", value: "" }]
                          : rows.filter((_, rowIndex) => rowIndex !== index)
                      )
                    }
                    className="rounded-lg text-stone-400 transition hover:bg-red-50 hover:text-red-500"
                    aria-label={`删除第 ${index + 1} 行`}
                    title="删除此行"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
          <button className="w-full rounded-xl bg-[#24B1B1] px-4 py-2 font-medium text-white shadow-md shadow-[#24B1B1]/20 transition hover:bg-[#168989]">
            保存
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-[#24B1B1]/20 bg-white p-5 shadow-sm shadow-[#24B1B1]/10">
        <form onSubmit={saveAll} className="space-y-4">
          <div className="space-y-3">
            <input
              value={reviewEntryQuery}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="搜索条目后选择"
              className="w-full rounded-xl border border-[#24B1B1]/25 px-3 py-2 outline-none transition focus:border-[#24B1B1] focus:ring-2 focus:ring-[#24B1B1]/15"
            />
            <div className="grid max-h-56 gap-2 overflow-y-auto rounded-2xl border border-[#24B1B1]/10 bg-[#f7ffff] p-2">
              {filteredReviewEntries.map((entry) => (
                <div key={entry.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => loadReview(entry.id)}
                    className={`flex-1 rounded-xl px-3 py-2 text-left text-sm transition ${selectedEntryId === entry.id
                      ? "bg-[#24B1B1] text-white shadow-sm"
                      : "bg-white text-stone-700 hover:bg-[#dff7f7] hover:text-[#168989]"
                      }`}
                  >
                    <span className="block font-medium">{entry.title}</span>
                    {entry.titleOrig ? <span className="block text-xs opacity-75">{entry.titleOrig}</span> : null}
                  </button>
                  {selectedEntryId === entry.id && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm(`确认删除「${entry.title}」及其所有评价？`)) return;
                        setStatus("正在删除...");
                        try {
                          const res = await fetch(`/api/admin/entries/${entry.id}`, { method: "DELETE" });
                          if (res.ok) {
                            setEntries((prev) => prev.filter((e) => e.id !== entry.id));
                            setSelectedEntryId("");
                            setReviewEntryQuery("");
                            setReviewForm({ rating: "", shortReview: "", longReview: "", imagesText: "" });
                            setStatus("已删除");
                          } else {
                            setStatus("删除失败");
                          }
                        } catch {
                          setStatus("删除失败");
                        }
                      }}
                      className="rounded-xl bg-red-500 px-2.5 py-2 text-xs font-medium text-white shadow-sm hover:bg-red-600"
                      title="删除条目"
                    >
                      删除
                    </button>
                  )}
                </div>
              ))}
              {filteredReviewEntries.length === 0 ? (
                <p className="px-3 py-4 text-center text-sm text-stone-400">
                  {reviewEntryQuery.trim() ? "没有匹配条目" : "输入标题开始搜索"}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="number"
              min={1}
              max={10}
              value={reviewForm.rating}
              onChange={(event) => setReviewForm({ ...reviewForm, rating: event.target.value })}
              placeholder="可留空"
              className="w-24 rounded-md border border-stone-300 px-3 py-2"
            />
            {selectedEntryCategory && (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-stone-400">分类</span>
                <select
                  value={selectedEntryCategory}
                  onChange={async (event) => {
                    const newCategory = event.target.value as Category;
                    setSelectedEntryCategory(newCategory);
                    setStatus("正在更新分类...");
                    try {
                      const res = await fetch(`/api/admin/entries/${selectedEntryId}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ category: newCategory })
                      });
                      if (res.ok) {
                        const data = await res.json();
                        setEntries((prev) =>
                          prev.map((e) => (e.id === selectedEntryId ? { ...e, category: data.entry.category } : e))
                        );
                        setStatus("分类已更新");
                      } else {
                        setStatus("分类更新失败");
                      }
                    } catch {
                      setStatus("分类更新失败");
                    }
                  }}
                  className="rounded-md border border-stone-300 px-2 py-1.5 text-sm outline-none"
                >
                  {categories.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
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
            <label className="cursor-pointer rounded-md bg-[#24B1B1] px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-[#168989]">
              上传文件夹
              <input
                type="file"
                // @ts-ignore - webkitdirectory 是浏览器支持的属性
                webkitdirectory=""
                // @ts-ignore
                directory=""
                multiple
                onChange={(event) => uploadFolder(event.target.files)}
                className="hidden"
              />
            </label>
          </div>

          {/* 进度条 */}
          {uploadProgress && (
            <div className="rounded-xl border border-[#24B1B1]/20 bg-[#f7ffff] p-3">
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="font-medium text-[#168989]">
                  {uploadProgress.type === "folder" ? "文件夹导入" : "上传图片"}
                </span>
                <span className="text-stone-500">
                  {uploadProgress.current}/{uploadProgress.total}
                </span>
              </div>
              {uploadProgress.total > 0 && (
                <div className="mb-2 h-2 overflow-hidden rounded-full bg-[#24B1B1]/15">
                  <div
                    className="h-full rounded-full bg-[#24B1B1] transition-all duration-300"
                    style={{ width: `${(uploadProgress.current / uploadProgress.total) * 100}%` }}
                  />
                </div>
              )}
              <p className="text-xs text-stone-500">{uploadProgress.status}</p>
            </div>
          )}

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
              保存
            </button>
            {status ? <p className="text-sm text-stone-500">{status}</p> : null}
          </div>
        </form>
      </section>
    </div>
  );
}
