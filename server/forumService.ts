import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_FORUM_CATEGORIES } from '../src/data/defaultSiteExtras.ts';
import type {
  ContactSubmissionRecord,
  ForumAttachment,
  ForumCategoryOption,
  ForumReply,
  ForumTicket,
  ForumTicketDetail,
  ForumTicketStatus,
} from '../src/types.ts';

interface StoredForumAttachment extends ForumAttachment {
  storedFileName: string;
}

interface StoredForumReply extends Omit<ForumReply, 'attachments'> {
  attachments: StoredForumAttachment[];
}

interface StoredForumTicket extends Omit<ForumTicket, 'attachments'> {
  attachments: StoredForumAttachment[];
  replies: StoredForumReply[];
}

interface AdminMagicTokenRecord {
  tokenHash: string;
  ticketId: string;
  adminEmail: string;
  createdAt: number;
  expiresAt: number;
  usedAt?: number;
}

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'pdf',
  'txt',
  'csv',
  'docx',
]);

const ALLOWED_MIME_MAP: Record<string, string[]> = {
  png: ['image/png'],
  jpg: ['image/jpeg', 'image/jpg'],
  jpeg: ['image/jpeg', 'image/jpg'],
  webp: ['image/webp'],
  gif: ['image/gif'],
  pdf: ['application/pdf'],
  txt: ['text/plain'],
  csv: ['text/csv', 'application/csv', 'text/plain'],
  docx: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/octet-stream',
  ],
};

// Standard EICAR antivirus test string (split so host AV tools never flag source code)
const EICAR_SIGNATURE =
  'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-' + 'STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

const MAGIC_TOKEN_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours

export function createForumService(dataDir: string) {
  const forumFile = path.resolve(dataDir, 'forum_tickets.json');
  const categoriesFile = path.resolve(dataDir, 'forum_categories.json');
  const contactsFile = path.resolve(dataDir, 'contact_submissions.json');
  const magicFile = path.resolve(dataDir, 'admin_magic_tokens.json');
  const uploadsDir = path.resolve(dataDir, 'forum_uploads');

  fs.mkdirSync(uploadsDir, { recursive: true });

  const loadJson = <T>(file: string, fallback: T): T => {
    try {
      if (!fs.existsSync(file)) return fallback;
      return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
    } catch {
      return fallback;
    }
  };

  const saveJson = (file: string, payload: unknown) => {
    const serialized = JSON.stringify(payload, null, 2);
    const tryWrite = (targetFile: string): boolean => {
      const tmp = `${targetFile}.${process.pid}.tmp`;
      try {
        fs.mkdirSync(path.dirname(targetFile), { recursive: true });
        fs.writeFileSync(tmp, serialized, 'utf8');
        try {
          fs.renameSync(tmp, targetFile);
        } catch {
          fs.writeFileSync(targetFile, serialized, 'utf8');
        }
        return true;
      } catch {
        return false;
      } finally {
        try {
          if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
        } catch {
          // ignore
        }
      }
    };

    if (tryWrite(file)) return;
    const fallbackFile = path.resolve(os.tmpdir(), 'yadvi-galaxy-data', path.basename(file));
    if (fallbackFile !== file && tryWrite(fallbackFile)) return;
    console.error('[forum] Failed saving file:', file);
  };

  let tickets: StoredForumTicket[] = loadJson<StoredForumTicket[]>(forumFile, []);
  let categories: ForumCategoryOption[] = loadJson<ForumCategoryOption[]>(
    categoriesFile,
    structuredClone(DEFAULT_FORUM_CATEGORIES)
  );
  let contactSubmissions: ContactSubmissionRecord[] = loadJson<ContactSubmissionRecord[]>(
    contactsFile,
    []
  );
  let magicTokens: AdminMagicTokenRecord[] = loadJson<AdminMagicTokenRecord[]>(magicFile, []);

  // Seed one welcoming platform update ticket if empty so the forum feels immediately helpful
  if (tickets.length === 0) {
    const now = Date.now();
    tickets = [
      {
        id: 'tkt-welcome',
        ticketNumber: 'YG-1001',
        title: 'Welcome to the Community Forum & Support Tickets',
        category: 'update',
        description:
          'Use this forum to report any issue, request a new converter or resume template, suggest changes, or ask questions. Attachments are automatically scanned before being published.',
        pageUrl: '/',
        authorName: 'Site Team',
        authorRole: 'admin',
        status: 'open',
        pinned: true,
        attachments: [],
        replies: [],
        repliesCount: 0,
        createdAt: now - 3600 * 1000,
        updatedAt: now - 3600 * 1000,
      },
    ];
    saveJson(forumFile, tickets);
  }

  function stripPublicAttachment(a: StoredForumAttachment): ForumAttachment {
    const { storedFileName: _ignored, ...rest } = a;
    return rest;
  }

  function serializeTicketSummary(t: StoredForumTicket): ForumTicket {
    const { replies, ...rest } = t;
    return {
      ...rest,
      repliesCount: replies.length,
      attachments: (t.attachments || []).map(stripPublicAttachment),
    };
  }

  function serializeTicketDetail(t: StoredForumTicket): ForumTicketDetail {
    return {
      ...serializeTicketSummary(t),
      replies: (t.replies || []).map((r) => ({
        ...r,
        attachments: (r.attachments || []).map(stripPublicAttachment),
      })),
    };
  }

  /**
   * Scans an uploaded file buffer for malware/executable signatures,
   * validates magic bytes against its extension, and blocks unsafe payloads.
   */
  function scanAndStoreAttachment(input: {
    name: string;
    mimeType: string;
    base64Data: string;
  }): { ok: true; attachment: StoredForumAttachment } | { ok: false; error: string } {
    const rawName = String(input.name || 'file').replace(/[/\\:*?"<>|\x00-\x1f]/g, '_').trim();
    const safeName = rawName.slice(0, 120) || 'attachment';
    const ext = path.extname(safeName).replace('.', '').toLowerCase();

    if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
      return {
        ok: false,
        error: `Blocked "${safeName}": only PNG, JPG, WEBP, GIF, PDF, DOCX, TXT, and CSV files are allowed.`,
      };
    }

    const cleanedB64 = String(input.base64Data || '')
      .replace(/^data:[^;]+;base64,/i, '')
      .replace(/\s+/g, '');
    if (!cleanedB64) {
      return { ok: false, error: `Attachment "${safeName}" is empty.` };
    }

    let buffer: Buffer;
    try {
      buffer = Buffer.from(cleanedB64, 'base64');
    } catch {
      return { ok: false, error: `Attachment "${safeName}" has invalid encoding.` };
    }

    if (buffer.length === 0) {
      return { ok: false, error: `Attachment "${safeName}" is empty.` };
    }
    if (buffer.length > MAX_ATTACHMENT_BYTES) {
      return {
        ok: false,
        error: `Attachment "${safeName}" exceeds the 5 MB limit.`,
      };
    }

    const declaredMime = String(input.mimeType || '').toLowerCase().trim();
    const allowedMimes = ALLOWED_MIME_MAP[ext] || [];
    if (declaredMime && !allowedMimes.includes(declaredMime)) {
      return {
        ok: false,
        error: `Security scan blocked "${safeName}": file type (${declaredMime}) does not match .${ext}.`,
      };
    }

    // 1. Check magic bytes / executable headers
    const headHex = buffer.subarray(0, 12).toString('hex').toLowerCase();
    const isExePe = buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a; // MZ
    const isElf =
      buffer.length >= 4 &&
      buffer[0] === 0x7f &&
      buffer[1] === 0x45 &&
      buffer[2] === 0x4c &&
      buffer[3] === 0x46;
    const isMachO =
      headHex.startsWith('feedface') ||
      headHex.startsWith('feedfacf') ||
      headHex.startsWith('cafebabe') ||
      headHex.startsWith('cefaedfe') ||
      headHex.startsWith('cffaedfe');
    const isShebang = buffer.length >= 2 && buffer[0] === 0x23 && buffer[1] === 0x21;

    if (isExePe || isElf || isMachO || isShebang) {
      return {
        ok: false,
        error: `Security scan blocked "${safeName}": executable/script header detected.`,
      };
    }

    // Verify expected magic header for binary formats
    const magicOk = (() => {
      if (ext === 'png') return headHex.startsWith('89504e470d0a1a0a');
      if (ext === 'jpg' || ext === 'jpeg') return headHex.startsWith('ffd8ff');
      if (ext === 'gif') return headHex.startsWith('47494638');
      if (ext === 'webp') {
        return (
          buffer.length >= 12 &&
          buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
          buffer.subarray(8, 12).toString('ascii') === 'WEBP'
        );
      }
      if (ext === 'pdf') return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
      if (ext === 'docx') return headHex.startsWith('504b0304');
      return true; // txt / csv checked below
    })();

    if (!magicOk) {
      return {
        ok: false,
        error: `Security scan blocked "${safeName}": file content does not match a valid .${ext} file.`,
      };
    }

    // 2. Signature & embedded script scan
    const asciiSample = buffer.subarray(0, Math.min(buffer.length, 512 * 1024)).toString('latin1');
    if (asciiSample.includes(EICAR_SIGNATURE)) {
      return {
        ok: false,
        error: `Virus scan blocked "${safeName}": malware test signature (EICAR) detected.`,
      };
    }

    if (ext === 'pdf') {
      const dangerousPdf = /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction)\b/i;
      if (dangerousPdf.test(asciiSample)) {
        return {
          ok: false,
          error: `Security scan blocked "${safeName}": active JavaScript or launch actions inside PDF are not allowed.`,
        };
      }
    }

    if (ext === 'txt' || ext === 'csv') {
      if (/<\s*script\b|<\?php|javascript:/i.test(asciiSample)) {
        return {
          ok: false,
          error: `Security scan blocked "${safeName}": potentially unsafe script markup detected.`,
        };
      }
    }

    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const id = `att_${crypto.randomBytes(10).toString('hex')}`;
    const storedFileName = `${id}.${ext}`;
    const fullPath = path.resolve(uploadsDir, storedFileName);
    if (!fullPath.startsWith(uploadsDir + path.sep)) {
      return { ok: false, error: 'Invalid upload destination.' };
    }
    fs.writeFileSync(fullPath, buffer);

    const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
    const mimeType =
      ext === 'png'
        ? 'image/png'
        : ext === 'jpg' || ext === 'jpeg'
          ? 'image/jpeg'
          : ext === 'webp'
            ? 'image/webp'
            : ext === 'gif'
              ? 'image/gif'
              : ext === 'pdf'
                ? 'application/pdf'
                : ext === 'docx'
                  ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                  : ext === 'csv'
                    ? 'text/csv'
                    : 'text/plain';

    return {
      ok: true,
      attachment: {
        id,
        name: safeName,
        mimeType,
        size: buffer.length,
        sha256,
        scanStatus: 'clean',
        scanEngine: 'Yadvi Guard (Header + Signature + Script Scan)',
        scanDetail: 'No malware, executable headers, or unsafe active scripts detected.',
        scannedAt: Date.now(),
        isImage,
        downloadUrl: `/api/forum/attachments/${id}`,
        storedFileName,
      },
    };
  }

  function findAttachmentPath(attId: string): { path: string; attachment: StoredForumAttachment } | null {
    const findIn = (list: StoredForumAttachment[]) => list.find((a) => a.id === attId);
    let found: StoredForumAttachment | undefined;
    for (const t of tickets) {
      found = findIn(t.attachments || []);
      if (found) break;
      for (const r of t.replies || []) {
        found = findIn(r.attachments || []);
        if (found) break;
      }
      if (found) break;
    }
    if (!found) return null;
    const resolved = path.resolve(uploadsDir, path.basename(found.storedFileName));
    if (!resolved.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolved)) return null;
    return { path: resolved, attachment: found };
  }

  function listTickets(filters?: {
    category?: string;
    status?: string;
    q?: string;
  }): ForumTicket[] {
    const cat = String(filters?.category || 'all').trim().toLowerCase();
    const st = String(filters?.status || 'all').trim().toLowerCase();
    const q = String(filters?.q || '').trim().toLowerCase();

    return tickets
      .filter((t) => {
        if (cat !== 'all' && t.category.toLowerCase() !== cat) return false;
        if (st !== 'all' && t.status.toLowerCase() !== st) return false;
        if (q) {
          const hay = [
            t.ticketNumber,
            t.title,
            t.description,
            t.authorName,
            t.category,
            t.pageUrl || '',
            ...t.replies.map((r) => `${r.message} ${r.suggestion || ''}`),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      })
      .map(serializeTicketSummary);
  }

  function getTicketDetail(id: string): ForumTicketDetail | null {
    const found = tickets.find((t) => t.id === id);
    return found ? serializeTicketDetail(found) : null;
  }

  function createTicket(input: {
    title: string;
    category: string;
    description: string;
    pageUrl?: string;
    authorName: string;
    authorEmail?: string;
    authorUserId?: string;
    authorRole: 'admin' | 'customer' | 'guest';
    attachments?: Array<{ name: string; mimeType: string; base64Data: string }>;
  }): { ok: true; ticket: ForumTicketDetail } | { ok: false; error: string } {
    const title = String(input.title || '').trim().slice(0, 140);
    const description = String(input.description || '').trim().slice(0, 5000);
    if (title.length < 3) return { ok: false, error: 'Please enter a short ticket title (3+ characters).' };
    if (description.length < 5) return { ok: false, error: 'Please describe the issue or change request.' };

    const validCat = categories.some((c) => c.id === input.category)
      ? input.category
      : categories[0]?.id || 'general';

    const storedAttachments: StoredForumAttachment[] = [];
    for (const rawAtt of (input.attachments || []).slice(0, 4)) {
      const scan = scanAndStoreAttachment(rawAtt);
      if (!scan.ok) return { ok: false, error: scan.error };
      storedAttachments.push(scan.attachment);
    }

    const now = Date.now();
    const seq = 1001 + tickets.length + Math.floor(Math.random() * 10);
    const id = `tkt_${crypto.randomBytes(6).toString('hex')}`;
    const pageUrlRaw = String(input.pageUrl || '').trim().slice(0, 200);
    const safePageUrl = pageUrlRaw.startsWith('/') ? pageUrlRaw : '';

    const ticket: StoredForumTicket = {
      id,
      ticketNumber: `YG-${seq}`,
      title,
      category: validCat,
      description,
      pageUrl: safePageUrl || undefined,
      authorName: String(input.authorName || 'Guest User').trim().slice(0, 80) || 'Guest User',
      authorEmail: input.authorEmail ? String(input.authorEmail).trim().slice(0, 160) : undefined,
      authorUserId: input.authorUserId,
      authorRole: input.authorRole,
      status: 'open',
      pinned: false,
      attachments: storedAttachments,
      replies: [],
      repliesCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    tickets.unshift(ticket);
    saveJson(forumFile, tickets);
    return { ok: true, ticket: serializeTicketDetail(ticket) };
  }

  function addReply(
    ticketId: string,
    input: {
      authorName: string;
      authorEmail?: string;
      authorRole: 'admin' | 'customer' | 'guest';
      message: string;
      suggestion?: string;
      attachments?: Array<{ name: string; mimeType: string; base64Data: string }>;
    }
  ): { ok: true; ticket: ForumTicketDetail } | { ok: false; status: number; error: string } {
    const ticket = tickets.find((t) => t.id === ticketId);
    if (!ticket) return { ok: false, status: 404, error: 'Ticket not found.' };

    if (ticket.status === 'permanently_closed' && input.authorRole !== 'admin') {
      return {
        ok: false,
        status: 403,
        error: 'This ticket is permanently closed. Only an admin can reopen or reply.',
      };
    }
    if (ticket.status === 'closed' && input.authorRole !== 'admin') {
      return {
        ok: false,
        status: 403,
        error: 'This ticket is closed. Reopen it before adding a reply.',
      };
    }

    const message = String(input.message || '').trim().slice(0, 4000);
    if (message.length < 2) {
      return { ok: false, status: 400, error: 'Please write a reply message.' };
    }

    const storedAttachments: StoredForumAttachment[] = [];
    for (const rawAtt of (input.attachments || []).slice(0, 4)) {
      const scan = scanAndStoreAttachment(rawAtt);
      if (!scan.ok) return { ok: false, status: 400, error: scan.error };
      storedAttachments.push(scan.attachment);
    }

    const reply: StoredForumReply = {
      id: `rep_${crypto.randomBytes(6).toString('hex')}`,
      ticketId,
      authorName: String(input.authorName || 'Guest').trim().slice(0, 80) || 'Guest',
      authorEmail: input.authorEmail ? String(input.authorEmail).trim().slice(0, 160) : undefined,
      authorRole: input.authorRole,
      message,
      suggestion: input.suggestion ? String(input.suggestion).trim().slice(0, 1000) : undefined,
      attachments: storedAttachments,
      createdAt: Date.now(),
    };

    ticket.replies.push(reply);
    ticket.repliesCount = ticket.replies.length;
    ticket.updatedAt = Date.now();
    saveJson(forumFile, tickets);
    return { ok: true, ticket: serializeTicketDetail(ticket) };
  }

  function updateTicketStatus(
    ticketId: string,
    nextStatus: ForumTicketStatus,
    actor: { role: 'admin' | 'customer' | 'guest'; userId?: string }
  ): { ok: true; ticket: ForumTicketDetail } | { ok: false; status: number; error: string } {
    const ticket = tickets.find((t) => t.id === ticketId);
    if (!ticket) return { ok: false, status: 404, error: 'Ticket not found.' };

    const isAdmin = actor.role === 'admin';
    const isAuthor = Boolean(actor.userId && ticket.authorUserId && actor.userId === ticket.authorUserId);

    if (ticket.status === 'permanently_closed' && !isAdmin) {
      return {
        ok: false,
        status: 403,
        error: 'Once a ticket is permanently closed, only an admin can reopen it.',
      };
    }

    if (nextStatus === 'permanently_closed' && !isAdmin) {
      return {
        ok: false,
        status: 403,
        error: 'Only administrators can permanently close a ticket.',
      };
    }

    if (!isAdmin && !isAuthor) {
      return {
        ok: false,
        status: 403,
        error: 'Only the ticket author or an admin can change ticket status.',
      };
    }

    ticket.status = nextStatus;
    ticket.updatedAt = Date.now();
    if (nextStatus === 'open') {
      ticket.closedBy = undefined;
      ticket.closedAt = undefined;
    } else {
      ticket.closedBy = isAdmin ? 'admin' : 'author';
      ticket.closedAt = Date.now();
    }
    saveJson(forumFile, tickets);
    return { ok: true, ticket: serializeTicketDetail(ticket) };
  }

  function togglePin(ticketId: string): ForumTicketDetail | null {
    const ticket = tickets.find((t) => t.id === ticketId);
    if (!ticket) return null;
    ticket.pinned = !ticket.pinned;
    ticket.updatedAt = Date.now();
    saveJson(forumFile, tickets);
    return serializeTicketDetail(ticket);
  }

  function deleteTicket(ticketId: string): boolean {
    const idx = tickets.findIndex((t) => t.id === ticketId);
    if (idx === -1) return false;
    const removed = tickets[idx];
    // Clean up stored attachment files
    const allAtts = [
      ...(removed.attachments || []),
      ...(removed.replies || []).flatMap((r) => r.attachments || []),
    ];
    for (const att of allAtts) {
      try {
        const full = path.resolve(uploadsDir, path.basename(att.storedFileName));
        if (full.startsWith(uploadsDir + path.sep) && fs.existsSync(full)) {
          fs.unlinkSync(full);
        }
      } catch {
        // ignore cleanup errors
      }
    }
    tickets.splice(idx, 1);
    saveJson(forumFile, tickets);
    return true;
  }

  function getCategories(): ForumCategoryOption[] {
    return categories;
  }

  function setCategories(next: unknown): ForumCategoryOption[] {
    if (!Array.isArray(next) || next.length === 0) return categories;
    const allowedColors = new Set(['rose', 'emerald', 'amber', 'indigo', 'slate', 'sky']);
    const sanitized: ForumCategoryOption[] = next
      .slice(0, 20)
      .map((item, idx) => {
        const raw = (item || {}) as Record<string, unknown>;
        const label = String(raw.label || '').trim().slice(0, 48);
        const idRaw = String(raw.id || label || `cat-${idx}`)
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40);
        const color = allowedColors.has(String(raw.color))
          ? (String(raw.color) as ForumCategoryOption['color'])
          : 'slate';
        return {
          id: idRaw || `cat-${idx}`,
          label: label || `Category ${idx + 1}`,
          description: String(raw.description || '').trim().slice(0, 120),
          color,
        };
      })
      .filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i);

    if (sanitized.length > 0) {
      categories = sanitized;
      saveJson(categoriesFile, categories);
    }
    return categories;
  }

  function createAdminMagicLinkToken(ticketId: string, adminEmail: string): string {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const now = Date.now();
    // Prune expired or used tokens older than 24h
    magicTokens = magicTokens.filter(
      (rec) => rec.expiresAt > now && (!rec.usedAt || now - rec.usedAt < 24 * 60 * 60 * 1000)
    );
    magicTokens.push({
      tokenHash,
      ticketId,
      adminEmail,
      createdAt: now,
      expiresAt: now + MAGIC_TOKEN_TTL_MS,
    });
    saveJson(magicFile, magicTokens);
    return rawToken;
  }

  function consumeAdminMagicToken(
    rawToken: string
  ): { ok: true; ticketId: string; adminEmail: string } | { ok: false; error: string } {
    const clean = String(rawToken || '').trim();
    if (!clean || clean.length < 20) {
      return { ok: false, error: 'Invalid sign-in link.' };
    }
    const tokenHash = crypto.createHash('sha256').update(clean).digest('hex');
    const now = Date.now();
    const record = magicTokens.find((rec) => {
      const a = Buffer.from(rec.tokenHash, 'hex');
      const b = Buffer.from(tokenHash, 'hex');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    });

    if (!record) return { ok: false, error: 'This admin reply link is invalid or already expired.' };
    if (record.usedAt) return { ok: false, error: 'This one-time admin reply link has already been used.' };
    if (record.expiresAt <= now) return { ok: false, error: 'This admin reply link has expired.' };

    record.usedAt = now;
    saveJson(magicFile, magicTokens);
    return { ok: true, ticketId: record.ticketId, adminEmail: record.adminEmail };
  }

  function recordContactSubmission(
    fields: Record<string, string>,
    recipientEmails: string[],
    emailed: boolean,
    emailNote?: string
  ): ContactSubmissionRecord {
    const rec: ContactSubmissionRecord = {
      id: `cnt_${crypto.randomBytes(6).toString('hex')}`,
      fields,
      recipientEmails,
      createdAt: Date.now(),
      emailed,
      emailNote,
    };
    contactSubmissions.unshift(rec);
    if (contactSubmissions.length > 200) contactSubmissions.length = 200;
    saveJson(contactsFile, contactSubmissions);
    return rec;
  }

  function listContactSubmissions(): ContactSubmissionRecord[] {
    return contactSubmissions;
  }

  function exportForDbSync() {
    const attachmentPayloads: Array<{
      id: string;
      ticketId: string;
      replyId: string;
      name: string;
      storedFileName: string;
      mimeType: string;
      size: number;
      sha256: string;
      scanStatus: string;
      isImage: boolean;
      base64Data?: string;
      createdAt: number;
    }> = [];

    const collectAtt = (att: StoredForumAttachment, ticketId: string, replyId: string) => {
      let base64Data: string | undefined;
      try {
        const resolved = path.resolve(uploadsDir, path.basename(att.storedFileName || ''));
        if (resolved.startsWith(uploadsDir + path.sep) && fs.existsSync(resolved)) {
          const stat = fs.statSync(resolved);
          if (stat.size <= 12 * 1024 * 1024) {
            base64Data = fs.readFileSync(resolved).toString('base64');
          }
        }
      } catch {
        // non-fatal if single file cannot be read
      }
      attachmentPayloads.push({
        id: att.id,
        ticketId,
        replyId,
        name: att.name,
        storedFileName: att.storedFileName,
        mimeType: att.mimeType,
        size: att.size,
        sha256: att.sha256,
        scanStatus: att.scanStatus,
        isImage: Boolean(att.isImage),
        base64Data,
        createdAt: att.scannedAt || Date.now(),
      });
    };

    for (const t of tickets) {
      for (const a of t.attachments || []) {
        collectAtt(a, t.id, '');
      }
      for (const r of t.replies || []) {
        for (const a of r.attachments || []) {
          collectAtt(a, t.id, r.id);
        }
      }
    }

    return {
      categories: structuredClone(categories),
      tickets: structuredClone(tickets),
      attachments: attachmentPayloads,
      contactSubmissions: structuredClone(contactSubmissions),
    };
  }

  function restoreFromDbSync(state: {
    categories?: Array<ForumCategoryOption | Record<string, any>>;
    tickets?: Array<Record<string, any>>;
    attachments?: Array<{
      id: string;
      ticketId?: string;
      replyId?: string;
      name?: string;
      storedFileName?: string;
      mimeType?: string;
      size?: number;
      sha256?: string;
      scanStatus?: string;
      isImage?: boolean;
      base64Data?: string;
      createdAt?: number;
    }>;
    contactSubmissions?: Array<Record<string, any>>;
  }): { restoredTickets: number; restoredAttachments: number; restoredContacts: number } {
    let restoredTickets = 0;
    let restoredAttachments = 0;
    let restoredContacts = 0;

    if (Array.isArray(state.categories) && state.categories.length > 0) {
      const hasCustomLocal = fs.existsSync(categoriesFile);
      if (!hasCustomLocal || categories.length <= DEFAULT_FORUM_CATEGORIES.length) {
        setCategories(state.categories);
      }
    }

    if (Array.isArray(state.attachments)) {
      try {
        fs.mkdirSync(uploadsDir, { recursive: true });
      } catch {
        // ignore
      }
      for (const att of state.attachments) {
        if (!att?.storedFileName || !att?.base64Data) continue;
        const safeBase = path.basename(String(att.storedFileName));
        if (!safeBase || safeBase === '.' || safeBase === '..') continue;
        const resolved = path.resolve(uploadsDir, safeBase);
        if (!resolved.startsWith(uploadsDir + path.sep)) continue;
        if (!fs.existsSync(resolved)) {
          try {
            const buf = Buffer.from(String(att.base64Data), 'base64');
            if (buf.length > 0) {
              fs.writeFileSync(resolved, buf);
              restoredAttachments += 1;
            }
          } catch {
            // ignore corrupted base64 row
          }
        }
      }
    }

    if (Array.isArray(state.tickets) && state.tickets.length > 0) {
      const onlySeededWelcome =
        tickets.length === 1 && tickets[0]?.id === 'tkt-welcome' && !fs.existsSync(forumFile);
      const byId = new Map<string, StoredForumTicket>();
      if (!onlySeededWelcome) {
        for (const t of tickets) {
          byId.set(t.id, t);
        }
      }
      for (const raw of state.tickets) {
        if (!raw?.id || !raw?.title) continue;
        const id = String(raw.id);
        const existing = byId.get(id);
        const candidate = raw as StoredForumTicket;
        if (!existing || Number(candidate.updatedAt || 0) > Number(existing.updatedAt || 0)) {
          byId.set(id, {
            ...candidate,
            replies: Array.isArray(candidate.replies) ? candidate.replies : [],
            attachments: Array.isArray(candidate.attachments) ? candidate.attachments : [],
            repliesCount: Array.isArray(candidate.replies) ? candidate.replies.length : Number(candidate.repliesCount || 0),
          });
          restoredTickets += 1;
        }
      }
      if (restoredTickets > 0) {
        tickets = Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
        saveJson(forumFile, tickets);
      }
    }

    if (Array.isArray(state.contactSubmissions) && state.contactSubmissions.length > 0) {
      const existingIds = new Set(contactSubmissions.map((c) => c.id));
      for (const raw of state.contactSubmissions) {
        if (!raw?.id || existingIds.has(String(raw.id))) continue;
        contactSubmissions.push(raw as unknown as ContactSubmissionRecord);
        existingIds.add(String(raw.id));
        restoredContacts += 1;
      }
      if (restoredContacts > 0) {
        contactSubmissions.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
        if (contactSubmissions.length > 200) contactSubmissions.length = 200;
        saveJson(contactsFile, contactSubmissions);
      }
    }

    return { restoredTickets, restoredAttachments, restoredContacts };
  }

  return {
    listTickets,
    getTicketDetail,
    createTicket,
    addReply,
    updateTicketStatus,
    togglePin,
    deleteTicket,
    getCategories,
    setCategories,
    findAttachmentPath,
    createAdminMagicLinkToken,
    consumeAdminMagicToken,
    recordContactSubmission,
    listContactSubmissions,
    exportForDbSync,
    restoreFromDbSync,
  };
}
