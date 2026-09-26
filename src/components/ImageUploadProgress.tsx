import type { ImageProgress } from "@/lib/image-progress";

export type UploadProgress = ImageProgress & {
  type: "image" | "cover" | "folder" | "bangumi";
  current: number;
  total: number;
  history: string[];
  finished?: boolean;
};

export function ImageUploadProgress({ progress, onClose }: { progress: UploadProgress; onClose: () => void }) {
  const titles = { image: "正文图片上传", cover: "封面上传", folder: "文件夹导入", bangumi: "Bangumi 导入" };
  return (
    <aside className="fixed bottom-4 right-4 z-50 w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-[#24B1B1]/30 bg-white p-4 shadow-xl" aria-label="图片处理进度">
      <div className="mb-2 flex items-center justify-between gap-3">
        <strong className="text-sm text-[#168989]">{titles[progress.type]}</strong>
        {progress.finished && <button type="button" onClick={onClose} className="text-sm text-stone-500">关闭</button>}
      </div>
      {progress.fileName && <p className="mb-2 truncate text-xs text-stone-500" title={progress.fileName}>{progress.fileName}</p>}
      {progress.type === "folder" && <p className="mb-2 text-xs text-stone-500">已处理 {progress.current}/{progress.total} 个文件</p>}
      <div aria-live="polite" role="status">
        <p className={`text-sm ${progress.stage === "error" ? "text-red-600" : "text-stone-700"}`}>{progress.status}</p>
        {progress.stage !== "error" && <>
          <progress className="my-2 h-2 w-full accent-[#24B1B1]" max={100} value={progress.percent} aria-label={progress.status} />
          <p className="text-xs text-stone-500">
            {progress.round ? `第 ${progress.round} 轮尝试进度：` : "当前阶段："}
            {progress.percent === undefined ? "处理中" : `${Math.round(progress.percent)}%`}
          </p>
        </>}
      </div>
      {(progress.stage === "client-compress" || progress.stage === "server-compress") && <p className="mt-1 text-xs text-stone-400">未达标会继续下一轮；保存完成后才算上传成功。</p>}
      {progress.history.length > 0 && <ul className="mt-3 space-y-1 border-t border-stone-100 pt-2 text-xs text-stone-500">
        {progress.history.slice(-5).map((line, index) => <li key={index}>{line}</li>)}
      </ul>}
    </aside>
  );
}
