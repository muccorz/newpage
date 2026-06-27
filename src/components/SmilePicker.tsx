"use client";

import { useMemo, useState } from "react";
import { smiles } from "@/lib/smiles";

const PAGE_SIZE = 40;

export function SmilePicker({ onSelect }: { onSelect: (code: string) => void }) {
  const [page, setPage] = useState(0);
  const totalPages = Math.ceil(smiles.length / PAGE_SIZE);
  const pageSmiles = useMemo(
    () => smiles.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    [page]
  );

  return (
    <div className="admin-smile-picker">
      <div className="admin-smile-grid">
        {pageSmiles.map((smile) => (
          <button
            key={smile.code}
            type="button"
            title={smile.code}
            aria-label={`插入表情 ${smile.code}`}
            onClick={() => onSelect(smile.code)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={smile.url} alt="" />
          </button>
        ))}
      </div>
      <div className="admin-smile-pages">
        <button type="button" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>
          上一页
        </button>
        <span>
          {page + 1} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page === totalPages - 1}
          onClick={() => setPage((value) => value + 1)}
        >
          下一页
        </button>
      </div>
    </div>
  );
}
