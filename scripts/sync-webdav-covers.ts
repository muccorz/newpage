import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { Category, PrismaClient } from "@prisma/client";
import { processImage } from "../src/lib/images";

const prisma = new PrismaClient();
const baseUrl = (process.env.WEBDAV_URL ?? "https://wani.teracloud.jp/dav").replace(/\/+$/, "");
const username = process.env.WEBDAV_USERNAME;
const password = process.env.WEBDAV_PASSWORD;
const concurrency = Math.max(1, Number.parseInt(process.env.WEBDAV_CONCURRENCY ?? "6", 10) || 6);

const folders: Record<Category, string> = {
  ANIME: "bgmanime",
  MOVIE: "doubanimg",
  BOOK: "bookimg",
  GAME: "gameimg",
  MUSIC: "musicimg"
};

type LegacyEntry = {
  id: string;
  category: Category;
  sourceId: string;
};

function legacySourceId(info: unknown) {
  if (!info || typeof info !== "object" || Array.isArray(info)) {
    return null;
  }

  const value = (info as Record<string, unknown>).legacySrc;
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }

  const normalized = String(value).trim();
  return normalized && !normalized.includes("/") ? normalized : null;
}

async function main() {
  if (!username || !password) {
    throw new Error("WEBDAV_USERNAME and WEBDAV_PASSWORD are required.");
  }

  const entries = await prisma.entry.findMany({
    select: {
      id: true,
      category: true,
      info: true
    }
  });
  const legacyEntries: LegacyEntry[] = entries.flatMap((entry) => {
    const sourceId = legacySourceId(entry.info);
    return sourceId ? [{ id: entry.id, category: entry.category, sourceId }] : [];
  });

  const uploadDir = path.join(process.cwd(), "public", "uploads");
  await mkdir(uploadDir, { recursive: true, mode: 0o700 });

  const authorization = `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
  let processed = 0;
  let downloaded = 0;
  let reused = 0;
  let missing = 0;
  let failed = 0;
  let cursor = 0;

  async function syncEntry(entry: LegacyEntry) {
    const safeSourceId = entry.sourceId.replace(/[^a-zA-Z0-9._-]/g, "_");
    const fileName = `legacy-${entry.category.toLowerCase()}-${safeSourceId}.webp`;
    const filePath = path.join(uploadDir, fileName);
    const coverUrl = `/uploads/${fileName}`;

    try {
      try {
        await readFile(filePath);
        reused += 1;
      } catch {
        const remoteUrl = `${baseUrl}/${folders[entry.category]}/${encodeURIComponent(entry.sourceId)}.jpg`;
        const response = await fetch(remoteUrl, {
          headers: {
            Authorization: authorization,
            Accept: "image/*"
          }
        });

        if (response.status === 404) {
          missing += 1;
          console.warn(`[missing] ${entry.category}/${entry.sourceId}.jpg`);
          return;
        }
        if (!response.ok) {
          throw new Error(`${response.status} ${response.statusText}`);
        }

        const image = await processImage(Buffer.from(await response.arrayBuffer()));
        await writeFile(filePath, image, { mode: 0o600 });
        downloaded += 1;
      }

      await prisma.entry.update({
        where: { id: entry.id },
        data: { coverUrl }
      });
    } catch (error) {
      failed += 1;
      console.error(`[failed] ${entry.category}/${entry.sourceId}:`, error);
    } finally {
      processed += 1;
      if (processed % 100 === 0 || processed === legacyEntries.length) {
        console.log(
          `Processed ${processed}/${legacyEntries.length} ` +
            `(downloaded ${downloaded}, reused ${reused}, missing ${missing}, failed ${failed})`
        );
      }
    }
  }

  async function worker() {
    while (cursor < legacyEntries.length) {
      const index = cursor;
      cursor += 1;
      await syncEntry(legacyEntries[index]);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  console.log({ matchedEntries: legacyEntries.length, downloaded, reused, missing, failed });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
