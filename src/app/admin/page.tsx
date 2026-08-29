import { redirect } from "next/navigation";
import { AdminEditor } from "@/components/AdminEditor";
import { ThemeToggle } from "@/components/ThemeToggle";
import { requireAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export default async function AdminPage() {
  const user = await requireAdmin();
  if (!user) {
    redirect("/api/auth/signin");
  }

  const entries = await prisma.entry.findMany({
    include: {
      reviews: {
        where: { userId: user.id },
        take: 1
      }
    },
    orderBy: { updatedAt: "desc" },
    take: 30
  });

  const serializableEntries = entries.map((entry) => ({
    ...entry,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
    reviews: entry.reviews.map((review) => ({
      ...review,
      createdAt: review.createdAt.toISOString(),
      updatedAt: review.updatedAt.toISOString()
    }))
  }));

  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <nav>
            <a href="/">首页</a>
            <ThemeToggle className="admin-theme-toggle" />
          </nav>
        </div>
      </header>
      <main className="admin-page mx-auto max-w-6xl px-4 py-8">
        <AdminEditor initialEntries={serializableEntries} />
      </main>
    </>
  );
}
