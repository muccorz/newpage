import { Category, PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const apiKey = process.env.DEEPSEEK_API_KEY;
const model = process.env.DEEPSEEK_MODEL ?? "deepseek-v4-flash";
const batchSize = Math.max(1, Number(process.env.AI_TAG_BATCH_SIZE ?? 20));
const concurrency = Math.max(1, Number(process.env.AI_TAG_CONCURRENCY ?? 4));

if (!apiKey) throw new Error("DEEPSEEK_API_KEY is required");

const allowedFixed: Record<Category, Set<string>> = {
  ANIME: new Set(["TV", "剧场版", "短片", "国产", "欧美", "其他"]),
  MOVIE: new Set(["日韩", "国产", "英美剧", "其他", "短剧"]),
  BOOK: new Set(["日韩", "国产", "欧美", "其他"]),
  GAME: new Set(["日韩", "国产", "欧美", "其他", "PC", "NS", "PSP", "PSV", "PS1", "PS2", "PS3", "PS4", "PS5", "Xbox", "Wii", "NDS", "3DS", "iOS", "Android", "街机"]),
  MUSIC: new Set()
};

const prompt = `你是收藏媒体资料标注器。仅根据常识和标题判断，不确定时选择“其他”或留空，绝不编造人名/公司。返回严格 JSON：{"items":[{"id":"...","tags":["..."]}]}。
规则：
1. ANIME：形态必须且只能有 TV/剧场版/短片 之一。TV 包括所有非剧场版、非单集短片的动画（OVA/系列短动画也归 TV）；日本作品不加地区标签，并尽量加常用动画制作公司简称（如 A-1 Pictures、京阿尼、MAPPA）；中国作品加“国产”，欧美作品加“欧美”，其余非日本作品加“其他”，地区三者最多一个。
2. MOVIE：必须且只能有 日韩/国产/英美剧/其他 之一；电视剧和真人影视也按制作地区归类。如果作品是网络短剧、竖屏短剧、微短剧或单集很短的短剧系列，额外加“短剧”；普通短片电影、动画短片、标准电视剧不要加“短剧”。
3. BOOK：必须且只能有 日韩/国产/欧美/其他 之一，按作者来源地区。
4. GAME：必须且只能有 日韩/国产/欧美/其他 之一，按主要制作方来源地区；另外尽量输出作品实际发行过或明显对应的平台，只能使用 PC/NS/PSP/PSV/PS1/PS2/PS3/PS4/PS5/Xbox/Wii/NDS/3DS/iOS/Android/街机，可多选；NS 指 Nintendo Switch。
5. MUSIC：本分类绝大部分是广播剧。只输出能高置信确认的声优姓名，不加“CV:”前缀，能确认多少写多少；无法确认则空数组。不要输出地区、广播剧或音乐标签。
6. 除 ANIME 的日本制作公司、MOVIE 的短剧、GAME 的平台和 MUSIC 的声优姓名外，不要增加其他自由标签。公司使用公认简称，不要输出发行商、电视台或原作者公司。`;

type InputEntry = { id: string; category: Category; title: string; titleOrig: string | null; bangumiId: number | null };

const canonicalTags = new Map<string, string>([
  ["madhouse", "Madhouse"], ["bones", "BONES"], ["j.c.staff", "J.C.STAFF"],
  ["studio deen", "Studio DEEN"], ["gonzo", "GONZO"], ["shaft", "SHAFT"],
  ["sunrise", "SUNRISE"], ["日升", "SUNRISE"], ["tms", "TMS Entertainment"],
  ["pierrot", "Studio Pierrot"], ["wit studio", "WIT Studio"]
]);

function canonicalize(tag: string) {
  return canonicalTags.get(tag.toLowerCase()) ?? tag;
}

function validate(entry: InputEntry, raw: unknown) {
  if (!Array.isArray(raw)) throw new Error(`tags is not an array: ${entry.id}`);
  const tags = [...new Set(raw.filter((tag): tag is string => typeof tag === "string").map((tag) => canonicalize(tag.trim())).filter(Boolean))];
  if (entry.category === "MUSIC") return tags.map((tag) => tag.replace(/^CV[：:]/i, "")).filter(Boolean).slice(0, 20);
  const fixed = allowedFixed[entry.category];
  const free = entry.category === "ANIME" ? tags.filter((tag) => !fixed.has(tag)).slice(0, 3) : [];
  if (entry.category === "ANIME") {
    const formats = tags.filter((tag) => ["TV", "剧场版", "短片"].includes(tag));
    if (formats.length !== 1) throw new Error(`invalid anime format: ${entry.id}`);
    const regions = tags.filter((tag) => ["国产", "欧美", "其他"].includes(tag));
    if (regions.length > 1) throw new Error(`invalid anime region: ${entry.id}`);
    return [...formats, ...regions, ...free];
  }
  if (entry.category === "MOVIE") {
    const regions = tags.filter((tag) => ["日韩", "国产", "英美剧", "其他"].includes(tag));
    if (regions.length !== 1) throw new Error(`invalid movie region: ${entry.id}`);
    return [...regions, ...(tags.includes("短剧") ? ["短剧"] : [])];
  }
  if (entry.category === "GAME") {
    const regions = tags.filter((tag) => ["日韩", "国产", "欧美", "其他"].includes(tag));
    if (regions.length !== 1) throw new Error(`invalid game region: ${entry.id}`);
    return [...regions, ...tags.filter((tag) => !regions.includes(tag) && fixed.has(tag))];
  }
  const regions = tags.filter((tag) => fixed.has(tag));
  if (regions.length !== 1) throw new Error(`invalid region: ${entry.id}`);
  return regions;
}

async function classify(entries: InputEntry[], attempt = 1): Promise<Map<string, string[]>> {
  const response = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: prompt }, { role: "user", content: `请输出这些条目的 JSON 标签：\n${JSON.stringify(entries)}` }],
      response_format: { type: "json_object" },
      temperature: 0,
      max_tokens: 4000
    })
  });
  if (!response.ok) {
    const detail = await response.text();
    if ((response.status === 429 || response.status >= 500) && attempt < 4) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 3000));
      return classify(entries, attempt + 1);
    }
    throw new Error(`DeepSeek ${response.status}: ${detail.slice(0, 500)}`);
  }
  const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    if (attempt < 4) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
      return classify(entries, attempt + 1);
    }
    throw new Error("DeepSeek returned empty content after retries");
  }
  try {
    const parsed = JSON.parse(content) as { items?: Array<{ id?: unknown; tags?: unknown }> };
    if (!Array.isArray(parsed.items)) throw new Error("DeepSeek JSON has no items array");
    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    const result = new Map<string, string[]>();
    for (const item of parsed.items) {
      if (typeof item.id !== "string" || !byId.has(item.id)) continue;
      result.set(item.id, validate(byId.get(item.id)!, item.tags));
    }
    if (result.size !== entries.length) {
      if (attempt < 4) throw new Error(`DeepSeek returned ${result.size}/${entries.length} items`);
      const missing = entries.filter((entry) => !result.has(entry.id));
      for (const entry of missing) {
        const fallback = await classify([entry]);
        result.set(entry.id, fallback.get(entry.id)!);
      }
    }
    return result;
  } catch (error) {
    if (attempt < 4) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
      return classify(entries, attempt + 1);
    }
    throw error;
  }
}

async function main() {
  const force = process.argv.includes("--force");
  const categoryArg = process.argv.find((arg) => arg.startsWith("--category="));
  const category = categoryArg?.split("=")[1] as Category | undefined;
  if (category && !Object.values(Category).includes(category)) throw new Error(`Invalid category: ${category}`);
  const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
  const limit = limitArg ? Math.max(1, Number(limitArg.split("=")[1])) : undefined;
  const entries = await prisma.entry.findMany({
    where: { ...(category ? { category } : {}), ...(force ? {} : { aiTaggedAt: null }) },
    select: { id: true, category: true, title: true, titleOrig: true, bangumiId: true },
    orderBy: [{ category: "asc" }, { id: "asc" }],
    take: limit
  });
  console.log(`Tagging ${entries.length} entries with ${model}, batch size ${batchSize}, concurrency ${concurrency}`);
  const batches = Array.from({ length: Math.ceil(entries.length / batchSize) }, (_, index) => entries.slice(index * batchSize, (index + 1) * batchSize));
  let nextBatch = 0;
  let completed = 0;
  async function worker() {
    while (true) {
      const index = nextBatch++;
      const batch = batches[index];
      if (!batch) return;
      const tagged = await classify(batch);
      await prisma.$transaction(batch.map((entry) => prisma.entry.update({ where: { id: entry.id }, data: { tags: tagged.get(entry.id)!, aiTaggedAt: new Date() } })));
      completed += batch.length;
      console.log(`${completed}/${entries.length}`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, batches.length) }, worker));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
