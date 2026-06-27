import type { Category } from "@prisma/client";

export const categories: Array<{ value: Category; label: string }> = [
  { value: "ANIME", label: "动画" },
  { value: "MOVIE", label: "电影" },
  { value: "BOOK", label: "书籍" },
  { value: "MUSIC", label: "音乐" },
  { value: "GAME", label: "游戏" }
];

export function categoryLabel(category: Category) {
  return categories.find((item) => item.value === category)?.label ?? category;
}
