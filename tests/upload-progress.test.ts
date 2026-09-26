import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";
import { uploadImageFile } from "../src/lib/image-upload";
import { handleImageUpload } from "../src/lib/image-upload-server";
import { progressResponse } from "../src/lib/progress-response";
import { requestWithProgress } from "../src/lib/progress-request";
import { MAX_IMAGE_BYTES } from "../src/lib/image-policy";
import type { ImageProgress } from "../src/lib/image-progress";

test("progress response emits before completion and reports failure without a result", async () => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => { finish = resolve; });
  const response = progressResponse(async (report) => {
    report({ stage: "server-compress", status: "compressing", percent: 0 });
    await pending;
    throw new Error("cannot compress");
  });
  assert.equal(response.headers.get("X-Accel-Buffering"), "no");
  const reader = response.body!.getReader();
  const first = await reader.read();
  assert.equal(JSON.parse(new TextDecoder().decode(first.value)).type, "progress");
  finish();
  const last = await reader.read();
  assert.deepEqual(JSON.parse(new TextDecoder().decode(last.value)), { type: "error", error: "cannot compress" });
  assert.equal((await reader.read()).done, true);
});

// Exercise the real client/handler/Sharp/storage flow with an in-process XHR transport.
// Deliberately fragment each NDJSON event to test incremental parsing.
class LocalXHR {
  static sentFiles: File[] = [];
  static truncate = false;
  status = 200;
  responseText = "";
  timeout = 0;
  upload: { onprogress?: (event: { loaded: number; total: number; lengthComputable: boolean }) => void; onload?: () => void } = {};
  onprogress?: () => void;
  onload?: () => void;
  onerror?: () => void;
  open() {}
  setRequestHeader() {}
  getResponseHeader() { return "application/x-ndjson"; }
  send(body: FormData) {
    void this.run(body).catch(() => this.onerror?.());
  }
  async run(body: FormData) {
    const file = body.get("file") as File;
    LocalXHR.sentFiles.push(file);
    this.upload.onprogress?.({ loaded: file.size / 2, total: file.size, lengthComputable: true });
    this.upload.onload?.();
    const response = progressResponse((report) => handleImageUpload(body, report));
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      if (LocalXHR.truncate && chunk.includes('"type":"result"')) continue;
      const middle = Math.floor(chunk.length / 2);
      this.responseText += chunk.slice(0, middle);
      this.onprogress?.();
      this.responseText += chunk.slice(middle);
      this.onprogress?.();
    }
    this.onload?.();
  }
}

test("frontend failure falls back for body and cover; both failures save nothing; missing result rejects", async () => {
  const cwd = process.cwd();
  const temp = await mkdtemp(path.join(os.tmpdir(), "newpage-fallback-test-"));
  const oldBitmap = Object.getOwnPropertyDescriptor(globalThis, "createImageBitmap");
  const oldXHR = Object.getOwnPropertyDescriptor(globalThis, "XMLHttpRequest");
  Object.defineProperty(globalThis, "createImageBitmap", { configurable: true, value: async () => { throw new Error("browser decode failed"); } });
  Object.defineProperty(globalThis, "XMLHttpRequest", { configurable: true, value: LocalXHR });
  process.chdir(temp);
  try {
    const png = await sharp({ create: { width: 1200, height: 800, channels: 3, background: "blue" } }).png().toBuffer();
    const file = new File([new Uint8Array(png)], "image.png", { type: "image/png" });
    for (const purpose of ["markdown", "cover"]) {
      const events: ImageProgress[] = [];
      const url = await uploadImageFile(file, purpose, (progress) => events.push(progress), "cover title");
      const saved = await readFile(path.join(temp, "public", url));
      assert.ok(saved.length < MAX_IMAGE_BYTES);
      assert.equal((await sharp(saved).metadata()).format, "webp");
      assert.deepEqual(Buffer.from(await LocalXHR.sentFiles.at(-1)!.arrayBuffer()), png, "fallback transmits original bytes");
      const stages = events.map((event) => event.stage);
      assert.ok(stages.indexOf("fallback") < stages.indexOf("upload"));
      assert.ok(stages.includes("server-compress"));
      assert.ok(stages.includes("saving"));
      assert.equal(stages.at(-1), "complete");
      assert.ok(events.some((event) => event.stage === "upload" && event.percent === 50));
      assert.ok(events.some((event) => event.stage === "server-compress" && event.round === 1));
      assert.ok(events.some((event) => event.status.startsWith("前端压缩失败，后端压缩")));
    }
    const before = await readdir(path.join(temp, "public", "uploads"));
    const badFile = new File(["corrupt"], "broken.png", { type: "image/png" });
    const failedEvents: ImageProgress[] = [];
    await assert.rejects(uploadImageFile(badFile, "markdown", (event) => failedEvents.push(event)), /未保存/);
    assert.equal(failedEvents.at(-1)?.stage, "error");
    assert.deepEqual(await readdir(path.join(temp, "public", "uploads")), before);
    assert.ok(before.every((name) => name.endsWith(".webp")), "no original or temporary files left behind");

    LocalXHR.truncate = true;
    const body = new FormData();
    body.append("file", file);
    await assert.rejects(requestWithProgress("/api/upload", body, () => {}), /未确认保存成功/);
  } finally {
    LocalXHR.truncate = false;
    process.chdir(cwd);
    if (oldBitmap) Object.defineProperty(globalThis, "createImageBitmap", oldBitmap);
    else Reflect.deleteProperty(globalThis, "createImageBitmap");
    if (oldXHR) Object.defineProperty(globalThis, "XMLHttpRequest", oldXHR);
    else Reflect.deleteProperty(globalThis, "XMLHttpRequest");
    await rm(temp, { recursive: true, force: true });
  }
});

test("batch reports each file, keeps valid results, and rejects invalid files without saving them", async () => {
  const cwd = process.cwd();
  const temp = await mkdtemp(path.join(os.tmpdir(), "newpage-batch-test-"));
  process.chdir(temp);
  try {
    const png = await sharp({ create: { width: 20, height: 30, channels: 3, background: "red" } }).png().toBuffer();
    const body = new FormData();
    body.append("batch", "true");
    body.append("purpose", "markdown");
    body.append("file_0", new File([new Uint8Array(png)], "valid.png"));
    body.append("file_1", new File(["broken"], "broken.png", { type: "image/png" }));
    const events: ImageProgress[] = [];
    const result = await handleImageUpload(body, (event) => events.push(event));
    assert.equal(result.results?.length, 2);
    assert.ok(result.results?.[0].url);
    assert.ok(result.results?.[1].error);
    assert.equal((await readdir(path.join(temp, "public", "uploads"))).length, 1);
    assert.ok(events.some((event) => event.index === 0 && event.stage === "complete"));
    assert.ok(events.some((event) => event.index === 1 && event.stage === "error"));
    assert.ok(events.every((event) => event.count === 2));
  } finally {
    process.chdir(cwd);
    await rm(temp, { recursive: true, force: true });
  }
});
