import { execFileSync } from "child_process";
import { Category, PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

type LegacyRow = {
  id: number;
  src: string | null;
  title: string | null;
  namech: string | null;
  date: number | null;
  intro: string | null;
  score: number | null;
  bool: number | null;
};

const tables: Array<{ table: string; category: Category }> = [
  { table: "anime", category: "ANIME" },
  { table: "movie", category: "MOVIE" },
  { table: "book", category: "BOOK" },
  { table: "game", category: "GAME" },
  { table: "music", category: "MUSIC" }
];

function sqlitePath() {
  const argPath = process.argv[2];
  return argPath || "/Users/mucc/Downloads/db (1).sqlite3";
}

function readRows(path: string, table: string): LegacyRow[] {
  const output = execFileSync("sqlite3", ["-json", path, `select * from ${table};`], {
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 64
  });

  return JSON.parse(output || "[]") as LegacyRow[];
}

function bangumiId(src: string | null) {
  if (!src || !/^\d+$/.test(src)) {
    return null;
  }

  const value = Number(src);
  return value <= 2147483647 ? value : null;
}

function collectedAt(date: number | null) {
  if (!date) {
    return null;
  }

  return new Date(date * 1000).toISOString();
}

async function main() {
  const user = await prisma.user.findFirst({
    where: { isAdmin: true },
    orderBy: { username: "asc" }
  });

  if (!user) {
    throw new Error("No admin user found. Run npm run seed first.");
  }

  let imported = 0;
  const path = sqlitePath();

  for (const { table, category } of tables) {
    const rows = readRows(path, table);

    for (const row of rows) {
      const id = bangumiId(row.src);
      const title = row.namech || row.title || `${table}-${row.id}`;
      const titleOrig = row.namech && row.title && row.namech !== row.title ? row.title : null;
      const hasLongReview = row.bool === 1;
      const info = {
        source: "legacy-sqlite",
        legacyTable: table,
        legacyId: row.id,
        legacySrc: row.src,
        bangumiId: id,
        collectedAt: collectedAt(row.date),
        collectedAtUnix: row.date,
        legacyScore: row.score ?? 0,
        legacyHasLongReview: hasLongReview
      };

      let entry = id
        ? await prisma.entry.upsert({
            where: {
              category_bangumiId: {
                category,
                bangumiId: id
              }
            },
            update: {
              title,
              titleOrig,
              info
            },
            create: {
              category,
              bangumiId: id,
              title,
              titleOrig,
              info
            }
          })
        : await prisma.entry.findFirst({
            where: {
              category,
              AND: [
                { info: { path: ["legacyTable"], equals: table } },
                { info: { path: ["legacyId"], equals: row.id } }
              ]
            }
          });

      if (!entry) {
        entry = await prisma.entry.create({
            data: {
              category,
              title,
              titleOrig,
              info
            }
          });
      } else if (!id) {
        entry = await prisma.entry.update({
          where: { id: entry.id },
          data: {
            title,
            titleOrig,
            info
          }
        });
      }

      await prisma.review.upsert({
        where: {
          userId_entryId: {
            userId: user.id,
            entryId: entry.id
          }
        },
        update: {
          rating: row.score && row.score > 0 ? row.score : null,
          shortReview: row.intro || null,
          longReview: hasLongReview ? row.intro || null : null,
          images: []
        },
        create: {
          userId: user.id,
          entryId: entry.id,
          rating: row.score && row.score > 0 ? row.score : null,
          shortReview: row.intro || null,
          longReview: hasLongReview ? row.intro || null : null,
          images: []
        }
      });

      imported += 1;
    }

    console.log(`Imported ${rows.length} rows from ${table}`);
  }

  console.log(`Imported or updated ${imported} legacy rows.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
