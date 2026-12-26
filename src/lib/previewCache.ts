/**
 * Bounded in-memory LRU cache for rendered homepage sticker previews +
 * frame-paced render scheduler so scrolling and typing stay at 60fps.
 */

const MAX_CACHE_ENTRIES = 64;
const previewLru = new Map<string, HTMLCanvasElement>();

export function buildPreviewCacheKey(
  presetId: string,
  text: string,
  width: number,
  height: number
): string {
  return `${presetId}|${text}|${width}x${height}`;
}

export function getCachedPreview(key: string): HTMLCanvasElement | null {
  const hit = previewLru.get(key);
  if (!hit) return null;
  // Promote to most-recently-used
  previewLru.delete(key);
  previewLru.set(key, hit);
  return hit;
}

export function setCachedPreview(
  key: string,
  source: HTMLCanvasElement
): void {
  const copy = document.createElement("canvas");
  copy.width = source.width;
  copy.height = source.height;
  copy.getContext("2d")!.drawImage(source, 0, 0);

  if (previewLru.has(key)) {
    previewLru.delete(key);
  }
  previewLru.set(key, copy);

  if (previewLru.size > MAX_CACHE_ENTRIES) {
    const oldestKey = previewLru.keys().next().value;
    if (oldestKey !== undefined) {
      previewLru.delete(oldestKey);
    }
  }
}

interface QueuedTask {
  id: string;
  run: () => void;
}

const renderQueue: QueuedTask[] = [];
let rafScheduled = false;
const MAX_CARDS_PER_FRAME = 3;
const FRAME_BUDGET_MS = 8;

function flushRenderQueue() {
  rafScheduled = false;
  const start = performance.now();
  let processed = 0;
  while (processed < MAX_CARDS_PER_FRAME && renderQueue.length > 0) {
    const task = renderQueue.shift();
    if (task) {
      task.run();
      processed++;
    }
    if (performance.now() - start >= FRAME_BUDGET_MS) break;
  }
  if (renderQueue.length > 0) {
    rafScheduled = true;
    requestAnimationFrame(flushRenderQueue);
  }
}

/**
 * Schedules a card render into a time-budgeted frame queue (up to 3 cards per
 * frame while staying inside an 8ms frame budget for 60fps scrolling).
 * Replaces any older pending job for the same card id and returns a cancel handle.
 */
export function schedulePreviewRender(id: string, run: () => void): () => void {
  const existingIdx = renderQueue.findIndex((t) => t.id === id);
  if (existingIdx !== -1) {
    renderQueue.splice(existingIdx, 1);
  }

  const task: QueuedTask = { id, run };
  renderQueue.push(task);

  if (!rafScheduled) {
    rafScheduled = true;
    requestAnimationFrame(flushRenderQueue);
  }

  return () => {
    const idx = renderQueue.indexOf(task);
    if (idx !== -1) {
      renderQueue.splice(idx, 1);
    }
  };
}
