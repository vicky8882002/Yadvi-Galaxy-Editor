import {
  buildDefaultLayoutForType,
  buildStyleFromFormat,
  getResumeFormatById,
} from '../data/resumeFormats';
import type {
  ResumeData,
  ResumeLayoutState,
  ResumeStyleOptions,
} from '../types/resume';

export const RESUME_DRAFT_STORAGE_KEY = 'yadvi-galaxy-resume-draft-v1';
export const ATS_SNAPSHOT_STORAGE_KEY = 'yadvi-galaxy-ats-snapshot-v1';
export const ATS_PHOTO_DISABLED_KEY = 'yadvi-galaxy-resume-photo-disabled-v1';

const PDF_HANDOFF_DB_NAME = 'yadvi-ats-handoff';
const PDF_HANDOFF_STORE = 'files';
const PDF_HANDOFF_KEY = 'latest-pdf';

export interface AtsSnapshotPayload {
  data: ResumeData;
  layout: ResumeLayoutState;
  formatId: string;
  style: ResumeStyleOptions;
  source: 'export' | 'editor' | 'pdf-editor' | 'upload';
  fileName?: string;
  savedAt: number;
}

export function saveAtsSnapshot(payload: Omit<AtsSnapshotPayload, 'savedAt'>): boolean {
  try {
    const entry: AtsSnapshotPayload = {
      ...payload,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(ATS_SNAPSHOT_STORAGE_KEY, JSON.stringify(entry));
    return true;
  } catch {
    return false;
  }
}

export function loadAtsSnapshot(): AtsSnapshotPayload | null {
  try {
    const raw = window.localStorage.getItem(ATS_SNAPSHOT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AtsSnapshotPayload;
    if (!parsed?.data?.basics || !parsed?.style) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveResumeDraftSnapshot(
  data: ResumeData,
  layout: ResumeLayoutState,
  formatId: string,
  style: ResumeStyleOptions,
  disablePhoto = false
): boolean {
  try {
    window.localStorage.setItem(
      RESUME_DRAFT_STORAGE_KEY,
      JSON.stringify({ data, layout, formatId, style })
    );
    if (disablePhoto) {
      window.localStorage.setItem(ATS_PHOTO_DISABLED_KEY, '1');
    }
    return true;
  } catch {
    return false;
  }
}

export function loadResumeDraftAsSnapshot(): AtsSnapshotPayload | null {
  try {
    const raw = window.localStorage.getItem(RESUME_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.data?.basics || !parsed?.style) return null;
    const fmt = getResumeFormatById(typeof parsed.formatId === 'string' ? parsed.formatId : 'universal-ats-classic');
    return {
      data: parsed.data,
      layout: parsed.layout || buildDefaultLayoutForType(fmt.layoutType),
      formatId: fmt.id,
      style: { ...buildStyleFromFormat(fmt), ...(parsed.style || {}) },
      source: 'editor',
      savedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

function openHandoffDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PDF_HANDOFF_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PDF_HANDOFF_STORE)) {
        db.createObjectStore(PDF_HANDOFF_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePdfForHandoff(bytes: Uint8Array, name: string): Promise<void> {
  try {
    const db = await openHandoffDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PDF_HANDOFF_STORE, 'readwrite');
      tx.objectStore(PDF_HANDOFF_STORE).put(
        { bytes: bytes.slice(0), name, savedAt: Date.now() },
        PDF_HANDOFF_KEY
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB errors in restricted contexts
  }
}

export async function loadPdfFromHandoff(): Promise<{ bytes: Uint8Array; name: string } | null> {
  try {
    const db = await openHandoffDb();
    const record = await new Promise<{ bytes?: Uint8Array; name?: string } | undefined>((resolve, reject) => {
      const tx = db.transaction(PDF_HANDOFF_STORE, 'readonly');
      const req = tx.objectStore(PDF_HANDOFF_STORE).get(PDF_HANDOFF_KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (record?.bytes && record.name) {
      return { bytes: new Uint8Array(record.bytes), name: record.name };
    }
    return null;
  } catch {
    return null;
  }
}

export function getAtsTierLabel(score: number): {
  label: string;
  tone: 'emerald' | 'amber' | 'rose';
} {
  if (score >= 88) return { label: 'Strong ATS Rank', tone: 'emerald' };
  if (score >= 70) return { label: 'Good — minor fixes', tone: 'amber' };
  if (score >= 50) return { label: 'Needs improvement', tone: 'amber' };
  return { label: 'High rejection risk', tone: 'rose' };
}
