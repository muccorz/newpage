import { readdir, stat, unlink } from "fs/promises";
import path from "path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const uploadDir = path.join(process.cwd(), "public", "uploads");
const shouldDelete = process.argv.includes("--delete");
const daysArg = process.argv.find((arg) => arg.startsWith("--min-age-days="));
const minAgeDays = Math.max(0, Number(daysArg?.split("=")[1] ?? "7") || 7);
const oldestAllowedMtime = Date.now() - minAgeDays * 24 * 60 * 60 * 1000;

type UploadFile = {
  absolutePath: string;
  relativePath: string;
  size: number;
  mtimeMs: number;
};

async function listFiles(directory: string, relativeDirectory = ""): Promise<UploadFile[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry): Promise<UploadFile[]> => {
      const relativePath = path.posix.join(relativeDirectory, entry.name);
      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) return listFiles(absolutePath, relativePath);
      if (!entry.isFile()) return [];

      const fileStat = await stat(absolutePath);
      return [{ absolutePath, relativePath, size: fileStat.size, mtimeMs: fileStat.mtimeMs }];
    })
  );
  return files.flat();
}

function formatBytes(bytes: number) {
  const units = ["B", "KiB", "MiB", "GiB"];
  let value = bytes;
  let unit = units[0];
  for (let index = 1; index < units.length && value >= 1024; index += 1) {
    value /= 1024;
    unit = units[index];
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${unit}`;
}

async function main() {
  const [entries, reviews, files] = await Promise.all([
    prisma.entry.findMany({ select: { coverUrl: true, info: true } }),
    prisma.review.findMany({ select: { shortReview: true, longReview: true, images: true } }),
    listFiles(uploadDir)
  ]);
  const databaseContent = JSON.stringify({ entries, reviews });
  const candidates = files.filter((file) => {
    if (file.mtimeMs > oldestAllowedMtime) return false;
    const publicUrl = `/uploads/${file.relativePath}`;
    return !databaseContent.includes(publicUrl) && !databaseContent.includes(encodeURI(publicUrl));
  });
  const totalBytes = candidates.reduce((sum, file) => sum + file.size, 0);

  console.log(
    `${shouldDelete ? "Deleting" : "Dry run:"} ${candidates.length}/${files.length} unreferenced upload files ` +
      `older than ${minAgeDays} day(s), ${formatBytes(totalBytes)} total.`
  );
  for (const file of candidates) console.log(file.relativePath);

  if (!shouldDelete) {
    console.log("No files changed. Re-run with --delete after reviewing this list.");
    return;
  }

  for (const file of candidates) await unlink(file.absolutePath);
  console.log(`Deleted ${candidates.length} file(s), freeing ${formatBytes(totalBytes)}.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
