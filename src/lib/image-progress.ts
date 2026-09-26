export type ImageProgress = {
  stage: "client-compress" | "client-ready" | "fallback" | "upload" | "server-check" |
    "server-compress" | "download" | "saving" | "complete" | "error";
  status: string;
  percent?: number;
  round?: number;
  loaded?: number;
  totalBytes?: number;
  fileName?: string;
  index?: number;
  count?: number;
};

export type ReportImageProgress = (progress: ImageProgress) => void;
export type ProgressEvent<T> =
  | { type: "progress"; progress: ImageProgress }
  | { type: "result"; data: T }
  | { type: "error"; error: string };

export function formatImageBytes(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(2)}MB` : `${(bytes / 1024).toFixed(1)}KB`;
}
