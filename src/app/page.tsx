import { CollectionBrowser } from "@/components/CollectionBrowser";
import { categories } from "@/lib/categories";
import { getCategoryTags, getEntryPage, parseEntrySort } from "@/lib/entry-list";

export default async function Home({
  searchParams
}: {
  searchParams?: { category?: string; q?: string; tag?: string; page?: string; sort?: string };
}) {
  const selected =
    categories.find((item) => item.value === searchParams?.category)?.value ?? categories[0].value;
  const query = searchParams?.q?.trim() ?? "";
  const tag = searchParams?.tag?.trim() ?? "";
  const sort = parseEntrySort(searchParams?.sort);
  const requestedPage = Math.max(1, Number.parseInt(searchParams?.page ?? "1", 10) || 1);
  const [result, tags] = await Promise.all([
    getEntryPage({ category: selected, query, tag, sort, requestedPage }),
    getCategoryTags(selected)
  ]);

  return (
    <CollectionBrowser
      initialCategory={selected}
      initialQuery={query}
      initialTag={tag}
      initialTags={tags}
      initialSort={sort}
      initialPage={result.page}
      initialTotalPages={result.totalPages}
      initialEntries={result.entries}
    />
  );
}
