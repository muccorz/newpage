import { NextResponse } from "next/server";
import { categories } from "@/lib/categories";
import { getCategoryTags, getEntryPage, parseEntrySort } from "@/lib/entry-list";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category =
    categories.find((item) => item.value === searchParams.get("category"))?.value ??
    categories[0].value;
  const query = searchParams.get("q")?.trim() ?? "";
  const tag = searchParams.get("tag")?.trim() ?? "";
  const sort = parseEntrySort(searchParams.get("sort"));
  const requestedPage = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const [result, tags] = await Promise.all([
    getEntryPage({ category, query, tag, sort, requestedPage }),
    getCategoryTags(category)
  ]);

  return NextResponse.json({ category, query, tag, sort, tags, ...result });
}
