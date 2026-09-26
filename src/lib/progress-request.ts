import { formatImageBytes, type ProgressEvent, type ReportImageProgress } from "./image-progress";

export function requestWithProgress<T>(url: string, body: FormData | string, report: ReportImageProgress): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let offset = 0;
    let result: T;
    let hasResult = false;
    let hasServerProgress = false;
    let streamError: string | undefined;
    const parse = (final = false) => {
      if (!xhr.getResponseHeader("Content-Type")?.includes("application/x-ndjson")) return;
      const text = xhr.responseText;
      let end: number;
      while ((end = text.indexOf("\n", offset)) !== -1 || (final && offset < text.length)) {
        if (end === -1) end = text.length;
        const line = text.slice(offset, end).trim();
        offset = end + 1;
        if (!line) continue;
        const event = JSON.parse(line) as ProgressEvent<T>;
        hasServerProgress = true;
        if (event.type === "progress") report(event.progress);
        if (event.type === "result") { result = event.data; hasResult = true; }
        if (event.type === "error") streamError = event.error;
      }
    };
    xhr.upload.onprogress = (event) => {
      if (hasServerProgress || typeof body === "string") return;
      report({
        stage: "upload", loaded: event.loaded, totalBytes: event.lengthComputable ? event.total : undefined,
        percent: event.lengthComputable ? Math.round(event.loaded / event.total * 100) : undefined,
        status: `前端上传中 ${formatImageBytes(event.loaded)} / ${event.lengthComputable ? formatImageBytes(event.total) : "未知大小"}（含表单数据）`
      });
    };
    xhr.upload.onload = () => {
      if (!hasServerProgress) report({ stage: "server-check", status: "上传完成，等待后端校验和处理" });
    };
    xhr.onprogress = () => {
      try { parse(); } catch { streamError = "无法解析服务器进度"; }
    };
    xhr.onload = () => {
      try {
        if (xhr.status < 200 || xhr.status >= 300) {
          let message = xhr.status === 413 ? "原图超过服务器接收上限，上传被拒绝" : `请求失败（${xhr.status}）`;
          try { message = JSON.parse(xhr.responseText).error || message; } catch { /* Proxy errors may be HTML. */ }
          throw new Error(message);
        }
        parse(true);
        if (streamError) throw new Error(streamError);
        if (!hasResult) throw new Error("服务器未确认保存成功，连接可能已中断");
        resolve(result!);
      } catch (error) { reject(error); }
    };
    xhr.onerror = () => reject(new Error("网络错误，未收到服务器保存确认"));
    xhr.onabort = () => reject(new Error("上传已取消"));
    xhr.ontimeout = () => reject(new Error("图片处理超时，未收到服务器保存确认"));
    xhr.open("POST", url);
    xhr.timeout = 330000;
    xhr.setRequestHeader("Accept", "application/x-ndjson");
    if (typeof body === "string") xhr.setRequestHeader("Content-Type", "application/json");
    xhr.send(body);
  });
}
