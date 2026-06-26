import type { Category, Prisma } from "@prisma/client";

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
    rating: number;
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

function normalizeInfoboxValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (item && typeof item === "object" && "v" in item) {
          return String((item as { v: unknown }).v);
        }
        return String(item);
      })
      .join("、");
  }

  if (value && typeof value === "object" && "v" in value) {
    return String((value as { v: unknown }).v);
  }

  return String(value ?? "");
}

function collectionTypeLabel(type?: number) {
  switch (type) {
    case 1:
      return "想看";
    case 2:
      return "看过";
    case 3:
      return "在看";
    case 4:
      return "搁置";
    case 5:
      return "抛弃";
    default:
      return undefined;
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
  const infobox = Object.fromEntries(
    (subject.infobox ?? []).map((item) => [item.key, normalizeInfoboxValue(item.value)])
  ) as Record<string, string>;

  return {
    source: "bangumi",
    bangumiId: subject.id,
    bangumiType: subject.type,
    releaseDate: subject.date ?? null,
    eps: subject.eps ?? null,
    volumes: subject.volumes ?? null,
    collectionType: collectionTypeLabel(collection?.type) ?? null,
    collectionUpdatedAt: collection?.updated_at ?? null,
    epStatus: collection?.ep_status ?? null,
    volStatus: collection?.vol_status ?? null,
    bangumiRating: subject.rating?.score ?? null,
    bangumiRatingTotal: subject.rating?.total ?? null,
    infobox
  };
}

function buildLongReview(subject: BangumiSubject, collection: BangumiCollection | null) {
  const lines = [`## ${subject.name_cn || subject.name}`];

  if (collection?.comment) {
    lines.push("", collection.comment);
  }

  if (subject.summary) {
    lines.push("", "### Bangumi 简介", subject.summary);
  }

  return lines.join("\n");
}

export async function fetchBangumiImportPayload(subjectId: number): Promise<BangumiImportPayload> {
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
  const coverUrl =
    subject.images?.large ??
    subject.images?.common ??
    subject.images?.medium ??
    subject.images?.grid ??
    subject.images?.small ??
    null;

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
      rating: collection?.rate ?? 0,
      shortReview: collection?.comment ?? null,
      longReview: buildLongReview(subject, collection),
      images: coverUrl ? [coverUrl] : []
    }
  };
}
