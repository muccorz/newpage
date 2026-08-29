import { CollectionBrowser } from "@/components/CollectionBrowser";
import { categories } from "@/lib/categories";
import { getEntryPage, parseEntrySort } from "@/lib/entry-list";

export default async function Home({
  searchParams
}: {
  searchParams?: { category?: string; q?: string; page?: string; sort?: string };
}) {
  const selected =
    categories.find((item) => item.value === searchParams?.category)?.value ?? categories[0].value;
  const query = searchParams?.q?.trim() ?? "";
  const sort = parseEntrySort(searchParams?.sort);
  const requestedPage = Math.max(1, Number.parseInt(searchParams?.page ?? "1", 10) || 1);
  const result = await getEntryPage({
    category: selected,
    query,
    sort,
    requestedPage
  });

  return (
    <CollectionBrowser
      initialCategory={selected}
      initialQuery={query}
      initialSort={sort}
      initialPage={result.page}
      initialTotalPages={result.totalPages}
      initialEntries={result.entries}
    />
  );
}
