import type { Category, Prisma } from "@prisma/client";
import { saveProcessedImage } from "@/lib/images";
import { formatImageBytes, type ReportImageProgress } from "./image-progress";

const BANGUMI_API_BASE = "https://api.bgm.tv/v0";

type BangumiImageMap = {
  large?: string;
  common?: string;
  medium?: string;
  small?: string;
  grid?: string;
};

type BangumiSubject = {
  id: number;
  type: number;
  name: string;
  name_cn?: string;
  summary?: string;
  date?: string;
  eps?: number;
  volumes?: number;
  images?: BangumiImageMap;
  infobox?: Array<{
    key: string;
    value: unknown;
  }>;
  rating?: {
    score?: number;
    total?: number;
  };
};

type BangumiCollection = {
  rate?: number;
  comment?: string;
  type?: number;
  updated_at?: string;
  ep_status?: number;
  vol_status?: number;
};

export type BangumiImportPayload = {
  entry: {
    category: Category;
    bangumiId: number;
    title: string;
    titleOrig: string | null;
    coverUrl: string | null;
    info: Prisma.InputJsonObject;
  };
  review: {
    rating: number | null;
    shortReview: string | null;
    longReview: string | null;
    images: string[];
  };
};

function categoryFromSubjectType(type: number): Category {
  switch (type) {
    case 1:
      return "BOOK";
    case 2:
      return "ANIME";
    case 3:
      return "MUSIC";
    case 4:
      return "GAME";
    case 6:
      return "MOVIE";
    default:
      return "ANIME";
  }
}

function authHeaders() {
  const token = process.env.BANGUMI_API_TOKEN;
  const userAgent =
    process.env.BANGUMI_USER_AGENT ?? "muccorz/newpage (https://github.com/muccorz/newpage)";

  if (!token) {
    throw new Error("Missing BANGUMI_API_TOKEN");
  }

  return {
    Authorization: `Bearer ${token}`,
    "User-Agent": userAgent,
    Accept: "application/json"
  };
}

function requestUserAgent() {
  return process.env.BANGUMI_USER_AGENT ?? "muccorz/newpage (https://github.com/muccorz/newpage)";
}

async function getJson<T>(path: string, allowNotFound = false): Promise<T | null> {
  const response = await fetch(`${BANGUMI_API_BASE}${path}`, {
    headers: authHeaders(),
    next: { revalidate: 0 }
  });

  if (allowNotFound && response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Bangumi API ${path} failed: ${response.status}`);
  }

  return (await response.json()) as T;
}

function buildInfo(subject: BangumiSubject, collection: BangumiCollection | null): Prisma.InputJsonObject {
  const collectedAt = collection?.updated_at ?? new Date().toISOString();

  return {
    source: "bangumi",
    bangumiId: subject.id,
    bangumiType: subject.type,
    collectedAt,
    fetchedAt: new Date().toISOString()
  };
}

async function saveBangumiImage(subjectId: number, imageUrl: string | null, report: ReportImageProgress) {
  if (!imageUrl) {
    return null;
  }

  report({ stage: "download", status: "后端正在下载 Bangumi 封面" });
  const response = await fetch(imageUrl, {
    headers: {
      "User-Agent": requestUserAgent(),
      Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8"
    }
  });

  if (!response.ok) {
    throw new Error(`Bangumi image download failed: ${response.status}`);
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error("无法读取 Bangumi 封面");
  const chunks: Buffer[] = [];
  let loaded = 0;
  const total = Number(response.headers.get("content-length")) || undefined;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
    loaded += value.length;
    report({ stage: "download", loaded, totalBytes: total,
      percent: total ? Math.min(100, loaded / total * 100) : undefined,
      status: `后端下载封面中 ${formatImageBytes(loaded)} / ${total ? formatImageBytes(total) : "未知大小"}` });
  }
  return saveProcessedImage(Buffer.concat(chunks), `bangumi-${subjectId}`, report);
}

export async function fetchBangumiImportPayload(subjectId: number, report: ReportImageProgress = () => {}): Promise<BangumiImportPayload> {
  report({ stage: "download", status: "正在获取 Bangumi 条目信息" });
  const username = process.env.BANGUMI_USERNAME ?? "mucc";
  const subject = await getJson<BangumiSubject>(`/subjects/${subjectId}`);

  if (!subject) {
    throw new Error("Subject not found");
  }

  const collection = await getJson<BangumiCollection>(
    `/users/${encodeURIComponent(username)}/collections/${subjectId}`,
    true
  );
  const title = subject.name_cn || subject.name;
  const titleOrig = subject.name_cn && subject.name_cn !== subject.name ? subject.name : null;
  const remoteCoverUrl =
    subject.images?.large ??
    subject.images?.common ??
    subject.images?.medium ??
    subject.images?.grid ??
    subject.images?.small ??
    null;
  const coverUrl = await saveBangumiImage(subject.id, remoteCoverUrl, report);

  return {
    entry: {
      category: categoryFromSubjectType(subject.type),
      bangumiId: subject.id,
      title,
      titleOrig,
      coverUrl,
      info: buildInfo(subject, collection)
    },
    review: {
      rating: collection?.rate ? collection.rate : null,
      shortReview: collection?.comment || subject.summary || null,
      longReview: null,
      images: coverUrl ? [coverUrl] : []
    }
  };
}
