# 个人收藏记录

一个受 Bangumi 启发的个人收藏记录网站，使用 Next.js App Router、PostgreSQL、Prisma、NextAuth Credentials、Tailwind CSS 和 Markdown 长评编辑器。

## 启动

1. 安装依赖：

```bash
npm install
```

2. 启动 PostgreSQL：

```bash
docker compose up -d
```

3. 配置 `.env`，至少修改 `NEXTAUTH_SECRET`、`ADMIN_USERNAME` 和 `ADMIN_PASSWORD`。

4. 创建数据表并生成管理员：

```bash
npm run prisma:migrate -- --name init
npm run seed
```

5. 导入旧 SQLite 数据：

```bash
npm run import:legacy -- "/Users/mucc/Downloads/db (1).sqlite3"
```

6. 在 `.env` 配置 Bangumi 导入：

```bash
BANGUMI_API_TOKEN="your-token"
BANGUMI_USERNAME="mucc"
BANGUMI_USER_AGENT="muccorz/newpage (https://github.com/muccorz/newpage)"
```

7. 启动开发服务器：

```bash
npm run dev
```

默认访问 `http://localhost:3000`。如果端口被占用，Next.js 会自动使用其他端口，例如 `http://localhost:3001`。

## 主要结构

- `prisma/schema.prisma`：`users`、`entries`、`reviews` 表设计，`entries.info` 和 `reviews.images` 使用 JSONB。
- `src/app/page.tsx`：首页分类 Tab 和条目卡片。
- `src/app/entries/[id]/page.tsx`：详情页、简评和可展开 Markdown 长评。
- `src/app/admin/page.tsx`：管理员后台。
- `src/app/api/upload/route.ts`：图片上传到 `public/uploads/`，返回 `/uploads/...` 路径。
- `src/app/api/admin/entries/route.ts`：新增条目。
- `src/app/api/admin/reviews/route.ts`：按 `user_id + entry_id` upsert 评价。
- `src/app/api/admin/bangumi/route.ts`：输入 Bangumi 作品 ID 后拉取作品、封面和指定用户收藏评价。
- `prisma/import-legacy.ts`：把旧 SQLite 的 `anime/movie/book/game/music` 表导入当前数据库。
