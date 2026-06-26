import { Category, PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const categoryFixtures: Record<
  Category,
  {
    titlePrefix: string;
    origPrefix: string;
    coverSeed: string;
    info: (index: number) => Record<string, string | number | string[]>;
    short: string[];
  }
> = {
  ANIME: {
    titlePrefix: "动画记录",
    origPrefix: "Anime Note",
    coverSeed: "anime",
    info: (index) => ({
      episodes: 8 + (index % 18),
      director: `导演 ${index}`,
      studio: `Studio ${String.fromCharCode(64 + ((index % 5) + 1))}`,
      year: 2010 + (index % 15)
    }),
    short: ["节奏舒服，角色关系有记忆点。", "作画表现稳定，后半段更有张力。", "设定很完整，适合慢慢看。"]
  },
  MOVIE: {
    titlePrefix: "电影记录",
    origPrefix: "Movie Note",
    coverSeed: "movie",
    info: (index) => ({
      director: `导演 ${index}`,
      runtime: 90 + index * 4,
      country: ["日本", "美国", "法国", "韩国"][index % 4],
      year: 2000 + (index % 24)
    }),
    short: ["镜头语言克制，结尾余味不错。", "类型完成度高，适合重看。", "表演扎实，情绪推进自然。"]
  },
  BOOK: {
    titlePrefix: "书籍记录",
    origPrefix: "Book Note",
    coverSeed: "book",
    info: (index) => ({
      isbn: `978-7-0000-${String(index).padStart(4, "0")}`,
      pages: 180 + index * 23,
      author: `作者 ${index}`,
      publisher: `出版社 ${index}`
    }),
    short: ["观点清楚，适合做摘录。", "结构完整，读起来不费力。", "有几处段落值得反复看。"]
  },
  GAME: {
    titlePrefix: "游戏记录",
    origPrefix: "Game Note",
    coverSeed: "game",
    info: (index) => ({
      platform: ["Steam", "Switch", "PS5", "iOS"][index % 4],
      developer: `开发组 ${index}`,
      playtimeHours: 6 + index * 3,
      releaseYear: 2005 + (index % 18)
    }),
    short: ["系统循环清晰，反馈很及时。", "关卡设计有亮点，节奏紧。", "美术和音乐很加分。"]
  },
  MUSIC: {
    titlePrefix: "音乐记录",
    origPrefix: "Music Note",
    coverSeed: "music",
    info: (index) => ({
      artist: `音乐人 ${index}`,
      tracks: 6 + (index % 10),
      label: `厂牌 ${index}`,
      genre: ["Rock", "Pop", "Jazz", "Electronic"][index % 4]
    }),
    short: ["旋律线耐听，编曲层次不错。", "适合通勤时循环。", "整体氛围统一，有几首很突出。"]
  }
};

function randomRating(index: number) {
  return 6 + (index % 5);
}

function longReview(title: string, category: Category, index: number) {
  return `## ${title}

这是一条自动生成的测试长评，用来检查 Markdown 渲染、GFM 表格和排版效果。

- 分类：${category}
- 序号：${index}
- 记录目的：测试条目详情页与管理后台编辑流程

| 项目 | 评价 |
| --- | --- |
| 完成度 | 良好 |
| 重看/重玩/重读价值 | ${index % 2 === 0 ? "较高" : "中等"} |

> 后续可以在管理后台直接覆盖这段 Markdown，或导入本地 .md 文件。`;
}

async function main() {
  const username = process.env.ADMIN_USERNAME ?? "admin";
  const password = process.env.ADMIN_PASSWORD ?? "change-me";
  const passwordHash = await bcrypt.hash(password, 12);

  await prisma.user.updateMany({
    where: {
      username: {
        not: username
      }
    },
    data: {
      isAdmin: false
    }
  });

  const admin = await prisma.user.upsert({
    where: { username },
    update: { passwordHash, isAdmin: true },
    create: { username, passwordHash, isAdmin: true }
  });

  const entryCount = await prisma.entry.count();
  if (entryCount > 0) {
    return;
  }

  for (const category of Object.values(Category)) {
    const fixture = categoryFixtures[category];

    for (let index = 1; index <= 10; index += 1) {
      const title = `${fixture.titlePrefix} ${index}`;
      const entry = await prisma.entry.create({
        data: {
          category,
          title,
          titleOrig: `${fixture.origPrefix} ${index}`,
          coverUrl: `https://picsum.photos/seed/${fixture.coverSeed}-${index}/360/480`,
          info: fixture.info(index)
        }
      });

      await prisma.review.create({
        data: {
          userId: admin.id,
          entryId: entry.id,
          rating: randomRating(index),
          shortReview: fixture.short[index % fixture.short.length],
          longReview: longReview(title, category, index),
          images: [`/uploads/sample-${fixture.coverSeed}-${index}.jpg`]
        }
      });
    }
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
