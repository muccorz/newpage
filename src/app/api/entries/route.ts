import { NextResponse } from "next/server";
import { categories } from "@/lib/categories";
import { getEntryPage, parseEntrySort } from "@/lib/entry-list";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category =
    categories.find((item) => item.value === searchParams.get("category"))?.value ??
    categories[0].value;
  const query = searchParams.get("q")?.trim() ?? "";
  const sort = parseEntrySort(searchParams.get("sort"));
  const requestedPage = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const result = await getEntryPage({ category, query, sort, requestedPage });

  return NextResponse.json({ category, query, sort, ...result });
}
