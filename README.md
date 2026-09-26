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
  - 正文和封面在浏览器中先压缩，保持比例，优先调整质量，必要时等比例缩小，输出严格小于 80 KiB（81,920 字节）；仅正文中的 GIF 动图保留原始字节。
  - 服务端校验并兜底压缩，合规的静态 WebP 直接保存，避免重复有损编码；批量上传、Bangumi 和 WebDAV 封面导入同样执行大小限制。不会自动重写历史图片或处理手动粘贴的外部 URL。
  - 前端压缩失败时自动上传原图，后端在内存中处理，只将达标结果落盘；后端处理失败则拒绝保存。正文、封面、文件夹及 Bangumi 导入共用进度面板，显示压缩轮次、每轮已完成尝试、真实上传字节及保存结果。压缩轮次进度不是整体完成百分比。
  - `/api/upload`（包括 `batch=true`）和 `/api/admin/bangumi` 接受 `Accept: application/x-ndjson`，实时返回 `progress`、`result` 或 `error` 事件；未指定时保留 JSON 响应。仅收到 `result` 才确认成功。响应使用 `X-Accel-Buffering: no` 关闭 Nginx 响应缓冲。
  - `deploy/nginx.conf` 是部署示例（请求上限 50 MiB、代理超时 330 秒）。更新已有服务器时只合并所需配置，保留现有端口、上传上限和静态文件映射，不整份覆盖线上配置；超出接收上限会显示上传被拒绝。
  - Docker 容器启动仅运行应用，不自动执行数据库迁移。应用更新使用现有 Compose 项目，仅重建 app 服务；数据库迁移须另行明确安排。
- `src/app/api/admin/entries/route.ts`：新增条目。
- `src/app/api/admin/reviews/route.ts`：按 `user_id + entry_id` upsert 评价。
- `src/app/api/admin/bangumi/route.ts`：输入 Bangumi 作品 ID 后拉取作品、封面和指定用户收藏评价。
- `prisma/import-legacy.ts`：把旧 SQLite 的 `anime/movie/book/game/music` 表导入当前数据库。
