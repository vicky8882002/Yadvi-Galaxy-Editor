import * as pdfjsLib from 'pdfjs-dist';

type PdfjsLike = Pick<typeof pdfjsLib, 'GlobalWorkerOptions'>;

export const PDF_WORKER_URL = '/pdf.worker.min.js';

let workerInitPromise: Promise<void> | null = null;
let cachedBlobWorkerUrl: string | null = null;

function setMainThreadWorkerHandler(handler: unknown): boolean {
  if (!handler) return false;
  (globalThis as Record<string, unknown>).pdfjsWorker = {
    WorkerMessageHandler: handler,
  };
  return true;
}

function getExistingMainThreadHandler(): unknown {
  return (globalThis as { pdfjsWorker?: { WorkerMessageHandler?: unknown } }).pdfjsWorker
    ?.WorkerMessageHandler;
}

/**
 * Probes whether a URL boots cleanly as a module Web Worker and emits the pdf.js "ready" ping.
 */
function probeModuleWorker(url: string, timeoutMs = 2500): Promise<boolean> {
  if (typeof Worker === 'undefined') {
    return Promise.resolve(false);
  }
  return new Promise<boolean>((resolve) => {
    let settled = false;
    let worker: Worker | null = null;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        worker?.terminate();
      } catch {
        // ignore termination errors
      }
      resolve(ok);
    };

    const timer = setTimeout(() => finish(false), timeoutMs);

    try {
      worker = new Worker(url, { type: 'module' });
      worker.onmessage = (ev: MessageEvent) => {
        const data = ev?.data as { data?: unknown; action?: unknown } | undefined;
        // pdf.js worker posts { sourceName: 'worker', targetName: 'main', action: 'ready', ... }
        if (data && (data.action === 'ready' || typeof data === 'object')) {
          finish(true);
        }
      };
      worker.onerror = () => finish(false);
    } catch {
      finish(false);
    }
  });
}

/**
 * Lazily loads the Vite-bundled worker module chunk (standard .js chunk, never raw .mjs)
 * and registers globalThis.pdfjsWorker so pdfjs-dist runs its in-thread worker without
 * ever fetching/importing an external .mjs asset URL.
 */
export async function activateBundledPdfWorker(lib: PdfjsLike = pdfjsLib): Promise<void> {
  if (lib.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) {
    lib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
  }
  if (getExistingMainThreadHandler()) {
    return;
  }
  const mod = await import('pdfjs-dist/build/pdf.worker.min.mjs');
  const handler = mod?.WorkerMessageHandler || getExistingMainThreadHandler();
  if (!setMainThreadWorkerHandler(handler)) {
    throw new Error('Built-in PDF worker failed to initialize.');
  }
}

/**
 * Ensures pdfjs-dist has a verified working worker BEFORE getDocument() is called:
 * 1) Fetches the stable `.js` endpoint (`/pdf.worker.min.js`) and confirms it is valid JS (not HTML 404/SPA fallback).
 * 2) Verifies module Web Worker execution (first direct same-origin URL, then same-origin JS Blob URL).
 * 3) If any proxy, CSP, or environment blocks external/module Workers, automatically switches to the
 *    Vite-bundled `.js` worker module (`globalThis.pdfjsWorker`) so PDF uploads never fail with `.mjs` fetch errors.
 */
export async function ensurePdfWorker(lib: PdfjsLike = pdfjsLib): Promise<void> {
  if (typeof window === 'undefined') {
    return;
  }

  if (lib.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) {
    lib.GlobalWorkerOptions.workerSrc = cachedBlobWorkerUrl || PDF_WORKER_URL;
  }

  if (getExistingMainThreadHandler()) {
    return;
  }

  if (!workerInitPromise) {
    workerInitPromise = (async () => {
      try {
        const res = await fetch(PDF_WORKER_URL, { credentials: 'same-origin' });
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && !contentType.includes('text/html')) {
          const code = await res.text();
          if (
            code &&
            !code.trimStart().startsWith('<') &&
            code.includes('WorkerMessageHandler')
          ) {
            if (await probeModuleWorker(PDF_WORKER_URL)) {
              if (lib.GlobalWorkerOptions) {
                lib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
              }
              return;
            }

            // If reverse proxy altered headers or module import on URL failed, try same-origin Blob JS Worker
            if (typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
              const blobUrl = URL.createObjectURL(
                new Blob([code], { type: 'text/javascript' })
              );
              if (await probeModuleWorker(blobUrl)) {
                cachedBlobWorkerUrl = blobUrl;
                if (lib.GlobalWorkerOptions) {
                  lib.GlobalWorkerOptions.workerSrc = blobUrl;
                }
                return;
              }
              try {
                URL.revokeObjectURL(blobUrl);
              } catch {
                // ignore
              }
            }
          }
        }
      } catch {
        // Fall through to bundled worker fallback
      }

      await activateBundledPdfWorker(lib);
    })().catch(async (err) => {
      workerInitPromise = null;
      await activateBundledPdfWorker(lib).catch(() => {
        throw err;
      });
    });
  }

  await workerInitPromise;
  if (lib.GlobalWorkerOptions) {
    if (!getExistingMainThreadHandler()) {
      lib.GlobalWorkerOptions.workerSrc = cachedBlobWorkerUrl || PDF_WORKER_URL;
    } else if (!lib.GlobalWorkerOptions.workerSrc) {
      lib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
    }
  }
}

export function isPdfWorkerLoadError(err: unknown): boolean {
  const msg = String((err as { message?: unknown })?.message || err || '').toLowerCase();
  return (
    msg.includes('fake worker') ||
    msg.includes('dynamically imported module') ||
    msg.includes('pdf.worker') ||
    msg.includes('workersrc')
  );
}

// Configure default workerSrc immediately using `.js` (never raw `.mjs`)
if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
}
