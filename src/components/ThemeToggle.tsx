"use client";

import { useEffect, useState } from "react";

type Theme = "light" | "night";

const storageKey = "collection-theme";

function preferredTheme(): Theme {
  const savedTheme = window.localStorage.getItem(storageKey);
  if (savedTheme === "light" || savedTheme === "night") return savedTheme;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "light";
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const nextTheme = preferredTheme();
      setTheme(nextTheme);
      document.documentElement.dataset.theme = nextTheme;
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === storageKey) applyTheme();
    };

    applyTheme();
    media.addEventListener("change", applyTheme);
    window.addEventListener("storage", handleStorage);
    return () => {
      media.removeEventListener("change", applyTheme);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  function toggleTheme() {
    const nextTheme: Theme = theme === "light" ? "night" : "light";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem(storageKey, nextTheme);
  }

  return (
    <button
      type="button"
      className={`theme-toggle ${className}`.trim()}
      aria-label={theme === "light" ? "切换到夜间主题" : "切换到日间主题"}
      title={theme === "light" ? "夜间主题" : "日间主题"}
      onClick={toggleTheme}
    >
      <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span>
    </button>
  );
}
