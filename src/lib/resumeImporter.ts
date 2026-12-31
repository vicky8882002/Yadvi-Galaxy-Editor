import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { DEFAULT_SECTION_TITLES } from '../data/resumeFormats';
import { openPdfDocumentSafely } from './pdfEngine';
import { formatLinkLabel, normalizeSafeHref } from './resumeHelpers';
import type {
  ResumeAwardItem,
  ResumeCertificationItem,
  ResumeCoreSectionId,
  ResumeCustomSection,
  ResumeData,
  ResumeEducationItem,
  ResumeExperienceItem,
  ResumeLanguageItem,
  ResumeLayoutState,
  ResumeLinkItem,
  ResumeProjectItem,
  ResumeSkillGroup,
  ResumeStyleOptions,
} from '../types/resume';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;
}

export interface ImportedResumeResult {
  sourceLabel: string;
  detectedFormat: 'yadvi-json' | 'json-resume' | 'pdf' | 'docx' | 'html' | 'text' | 'url';
  data: ResumeData;
  layout?: ResumeLayoutState;
  formatId?: string;
  style?: ResumeStyleOptions;
  stats: {
    links: number;
    experience: number;
    education: number;
    skills: number;
    projects: number;
    certifications: number;
  };
  warnings: string[];
}

interface ParsedLine {
  text: string;
  fontSize?: number;
  y?: number;
  page?: number;
  column?: 'single' | 'left' | 'right';
}

interface ExtractedPdfLink {
  url: string;
  label?: string;
  page?: number;
  y?: number;
}

type ExtendedSectionId = ResumeCoreSectionId | 'personal_details' | 'interests';

const RESUME_BUILDER_WATERMARK_RE =
  /\b(webuildcv\.com|novoresume\.com|zety\.com|resume\.io|flowcv\.com|enhancv\.com|kickresume\.com|canva\.com|livecareer\.com|resumebuilder\.com|powered\s+by)\b/i;

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function cleanLine(s: string): string {
  return String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function createEmptyResumeData(): ResumeData {
  return {
    basics: {
      fullName: '',
      jobTitle: '',
      email: '',
      phone: '',
      location: '',
      website: '',
      linkedin: '',
      github: '',
      links: [],
      summary: '',
      photoDataUrl: '',
    },
    sectionTitles: { ...DEFAULT_SECTION_TITLES },
    experience: [],
    education: [],
    skills: [],
    projects: [],
    certifications: [],
    languages: [],
    awards: [],
    customSections: [],
  };
}

function computeStats(data: ResumeData) {
  const linkCount =
    (data.basics.website ? 1 : 0) +
    (data.basics.linkedin ? 1 : 0) +
    (data.basics.github ? 1 : 0) +
    (data.basics.links?.length || 0) +
    data.projects.filter((p) => p.link).length +
    data.experience.filter((e) => e.companyUrl).length +
    data.certifications.filter((c) => c.credentialUrl).length;
  return {
    links: linkCount,
    experience: data.experience.length,
    education: data.education.length,
    skills: data.skills.reduce((sum, g) => sum + g.items.length, 0),
    projects: data.projects.length,
    certifications: data.certifications.length,
  };
}

function isBuilderWatermarkUrl(url: string): boolean {
  return RESUME_BUILDER_WATERMARK_RE.test(url);
}

function isCertLikeUrl(url: string): boolean {
  return /digicert|coursera|credly|udemy|linkedin\.com\/learning|drive\.google\.com|certificates?|verify|badge|accredible/i.test(
    url
  );
}

function tryAssignUrl(data: ResumeData, rawUrl: string, rawLabel?: string) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return;
  if (/^mailto:/i.test(trimmed)) {
    const email = trimmed.replace(/^mailto:/i, '').split('?')[0].trim();
    if (email && !data.basics.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      data.basics.email = email;
    }
    return;
  }
  if (/^tel:/i.test(trimmed)) {
    const phone = trimmed.replace(/^tel:/i, '').split('?')[0].trim();
    if (phone && !data.basics.phone && phone.replace(/\D/g, '').length >= 7) {
      data.basics.phone = phone;
    }
    return;
  }
  if (isBuilderWatermarkUrl(trimmed)) return;
  const safe = normalizeSafeHref(trimmed, 'url');
  if (!safe || safe.startsWith('mailto:') || safe.startsWith('tel:')) return;
  const lower = safe.toLowerCase();
  if (lower.includes('linkedin.com/')) {
    if (!data.basics.linkedin) data.basics.linkedin = safe;
    return;
  }
  if (lower.includes('github.com/')) {
    if (!data.basics.github) data.basics.github = safe;
    return;
  }
  // Keep credential/certificate URLs out of main portfolio website unless nothing else fits
  if (!isCertLikeUrl(safe) && !data.basics.website) {
    data.basics.website = safe;
    return;
  }
  const existing = data.basics.links || [];
  if (
    existing.some((l) => l.url.toLowerCase() === lower) ||
    data.basics.website.toLowerCase() === lower
  ) {
    return;
  }
  if (existing.length < 8 && !isCertLikeUrl(safe)) {
    existing.push({
      id: uid('lnk'),
      label: cleanLine(rawLabel || formatLinkLabel(safe)).slice(0, 40) || 'Link',
      url: safe,
    });
    data.basics.links = existing;
  }
}

const SECTION_HEADER_PATTERNS: Array<{ id: ExtendedSectionId; re: RegExp }> = [
  { id: 'personal_details', re: /^(personal\s+details|personal\s+info(rmation)?|bio\s*data|contact(\s+details|\s+info(rmation)?)?)$/i },
  { id: 'summary', re: /^(professional\s+summary|summary|profile|about(\s+me)?|objective|career\s+objective|executive\s+summary)$/i },
  { id: 'experience', re: /^(work\s+experience|experience|employment(\s+history)?|professional\s+experience|career\s+history|positions|work\s+history)$/i },
  { id: 'education', re: /^(education|academic(\s+background)?|qualifications|academics|studies)$/i },
  { id: 'skills', re: /^(skills|technical\s+skills|core\s+competencies|key\s+skills|technologies|tools|expertise|proficiencies|areas\s+of\s+expertise)$/i },
  { id: 'projects', re: /^(projects|key\s+projects|selected\s+projects|portfolio|open\s+source|personal\s+projects)$/i },
  { id: 'certifications', re: /^(certifications|certificates|courses\s*(&|and)\s*certifications?|licenses(\s*(&|and)\s*certifications?)?|credentials|courses|training)$/i },
  { id: 'languages', re: /^(languages|spoken\s+languages)$/i },
  { id: 'awards', re: /^(awards|honors(\s*(&|and)\s*awards)?|achievements|recognition|distinctions)$/i },
  { id: 'interests', re: /^(interests|hobbies(\s*(&|and)\s*interests)?)$/i },
];

function detectSectionHeader(line: string): ExtendedSectionId | null {
  const cleaned = line
    .replace(/^[#*\s\-_=:|]+/, '')
    .replace(/[:\-_=|]+$/, '')
    .trim();
  if (!cleaned || cleaned.length > 44) return null;
  for (const pat of SECTION_HEADER_PATTERNS) {
    if (pat.re.test(cleaned)) return pat.id;
  }
  return null;
}

const DATE_PART_SRC =
  '(?:present|current|now|na|n\\/a|\\d{1,2}\\/(?:19|20)\\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?\\s+\\d{4}|\\b(?:19|20)\\d{2}\\b)';
const DATE_RANGE_RE = new RegExp(`(${DATE_PART_SRC})\\s*(?:-|–|—|to)\\s*(${DATE_PART_SRC})`, 'i');
const SINGLE_DATE_RE = /\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{1,2}\/(?:19|20)\d{2}|(?:19|20)\d{2})\b/i;

const DOB_RE =
  /\b(?:(?:dob|d\.?o\.?b\.?|date\s+of\s+birth|born|birth\s*date)[:\s-]*)?(\d{1,2}(?:st|nd|rd|th)?[\s\-/.]+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s\-/,]+\d{4}|(?:dob|d\.?o\.?b\.?|date\s+of\s+birth|birth\s*date)[:\s-]+\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4})\b/i;

const MARITAL_STATUS_RE =
  /^(?:marital\s+status[:\s-]*)?(married|single|unmarried|divorced|widowed|separated)$/i;

const LANGUAGE_PROFICIENCY_RE =
  /^(native\s+or\s+bilingual(\s+proficiency)?|full\s+professional(\s+proficiency)?|professional\s+working(\s+proficiency)?|limited\s+working(\s+proficiency)?|elementary(\s+proficiency)?|bilingual|native|fluent|proficient|advanced|intermediate|conversational|basic|beginner)$/i;

const EDUCATION_DEGREE_RE =
  /\b(bachelor|master|b\.?\s?com|m\.?\s?com|b\.?\s?sc|m\.?\s?sc|b\.?\s?a|m\.?\s?a|b\.?\s?e|m\.?\s?e|b\.?\s?tech|m\.?\s?tech|b\.?\s?c\.?\s?a|m\.?\s?c\.?\s?a|b\.?\s?b\.?\s?a|m\.?\s?b\.?\s?a|l\.?\s?l\.?\s?b|l\.?\s?l\.?\s?m|ph\.?\s?d|diploma|associate|pgdm|university|college|institute|school)\b/i;

const BULLET_PREFIX_RE = /^(?:[•·▪▸►◦‣\-*+]|\d+[.)])\s+/;

const LOCATION_LINE_RE =
  /^[A-Za-z][A-Za-z\s.'-]{1,32}(?:,\s*[A-Za-z\s.'-]{2,28})?$/;

function mapLanguageLevel(prof: string): number {
  const p = prof.toLowerCase();
  if (/native|bilingual|full\s+professional/.test(p)) return 5;
  if (/professional\s+working|fluent|advanced|proficient/.test(p)) return 4;
  if (/limited\s+working|intermediate|conversational/.test(p)) return 3;
  if (/elementary|basic|beginner/.test(p)) return 2;
  return 4;
}

function isPureLocationLine(line: string): boolean {
  if (line.length > 44 || line.length < 3) return false;
  if (/[@|]/.test(line) || /https?:\/\//i.test(line) || /\d{4}/.test(line)) return false;
  if (EDUCATION_DEGREE_RE.test(line)) return false;
  if (line.includes(',')) return LOCATION_LINE_RE.test(line);
  // Single well-known city token like "Mumbai" or "Delhi"
  return /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?$/.test(line) && line.split(/\s+/).length <= 2;
}

function isFooterOrNoiseLine(line: string): boolean {
  const c = cleanLine(line);
  if (!c) return true;
  if (RESUME_BUILDER_WATERMARK_RE.test(c)) return true;
  if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(c)) return true;
  return false;
}

function mergeWrappedUrls(lines: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i];
    if (
      /^https?:\/\/\S+[-/_]$/i.test(cur) &&
      i + 1 < lines.length &&
      /^[a-z0-9][a-z0-9\-_./?=&%#]+$/i.test(lines[i + 1]) &&
      !detectSectionHeader(lines[i + 1])
    ) {
      out.push(`${cur}${lines[i + 1]}`);
      i++;
      continue;
    }
    out.push(cur);
  }
  return out;
}

function extractEmailFromText(text: string): string {
  const m = text.match(/[a-zA-Z0-9._%+-]+\s?@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return m ? m[0].replace(/\s+/g, '') : '';
}

function extractPhoneFromText(text: string): string {
  const matches = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,5})[\s.-]?\d{3,5}[\s.-]?\d{3,5}/g) || [];
  for (const m of matches) {
    const digits = m.replace(/\D/g, '');
    // Skip dates/pin-like fragments or 15+ digit IDs
    if (digits.length >= 7 && digits.length <= 13 && !/^(19|20)\d{2}/.test(digits)) {
      return cleanLine(m);
    }
  }
  return '';
}

function parseLinesToBuckets(
  parsedLines: ParsedLine[],
  startSection: ExtendedSectionId | null = null
): {
  headerLines: ParsedLine[];
  buckets: Partial<Record<ExtendedSectionId, ParsedLine[]>>;
  lastSection: ExtendedSectionId | null;
} {
  const headerLines: ParsedLine[] = [];
  const buckets: Partial<Record<ExtendedSectionId, ParsedLine[]>> = {};
  let currentSec: ExtendedSectionId | null = startSection;

  for (const pl of parsedLines) {
    const sec = detectSectionHeader(pl.text);
    if (sec) {
      currentSec = sec;
      if (!buckets[sec]) buckets[sec] = [];
      continue;
    }
    if (!currentSec) {
      headerLines.push(pl);
    } else {
      if (!buckets[currentSec]) buckets[currentSec] = [];
      buckets[currentSec]!.push(pl);
    }
  }
  return { headerLines, buckets, lastSection: currentSec };
}

function parseStructuredResume(
  leftStream: ParsedLine[],
  rightStream: ParsedLine[],
  hasTwoColumns: boolean,
  extraLinks: ExtractedPdfLink[] = []
): ResumeData {
  const data = createEmptyResumeData();

  // Apply explicit annotation links first (mailto:, tel:, LinkedIn, GitHub, websites)
  const certLinkCandidates: ExtractedPdfLink[] = [];
  for (const l of extraLinks) {
    if (isBuilderWatermarkUrl(l.url)) continue;
    if (isCertLikeUrl(l.url)) {
      certLinkCandidates.push(l);
    } else {
      tryAssignUrl(data, l.url, l.label);
    }
  }

  let headerLines: ParsedLine[] = [];
  let buckets: Partial<Record<ExtendedSectionId, ParsedLine[]>> = {};

  if (hasTwoColumns) {
    // Parse left and right columns independently so sections never interleave!
    const leftParsed = parseLinesToBuckets(leftStream, null);
    const rightParsed = parseLinesToBuckets(rightStream, null);
    headerLines = rightParsed.headerLines.length > 0 ? rightParsed.headerLines : leftParsed.headerLines;

    const allKeys = new Set<ExtendedSectionId>([
      ...(Object.keys(leftParsed.buckets) as ExtendedSectionId[]),
      ...(Object.keys(rightParsed.buckets) as ExtendedSectionId[]),
    ]);
    for (const k of allKeys) {
      buckets[k] = [
        ...(leftParsed.buckets[k] || []),
        ...(rightParsed.buckets[k] || []),
      ];
    }
    // Uncategorized lines in left column before first left heading can still contain contact details
    if (leftParsed.headerLines.length > 0) {
      if (!buckets.personal_details) buckets.personal_details = [];
      buckets.personal_details = [...leftParsed.headerLines, ...buckets.personal_details];
    }
  } else {
    const singleParsed = parseLinesToBuckets(rightStream, null);
    headerLines = singleParsed.headerLines;
    buckets = singleParsed.buckets;
  }

  const allCombinedText = mergeWrappedUrls(
    [...leftStream, ...rightStream].map((l) => l.text)
  ).join('\n');

  // Fallback contact extraction across personal_details + full text
  const contactSourceText = mergeWrappedUrls([
    ...(buckets.personal_details || []).map((l) => l.text),
    ...headerLines.map((l) => l.text),
  ]).join('\n');

  if (!data.basics.email) {
    data.basics.email = extractEmailFromText(contactSourceText) || extractEmailFromText(allCombinedText);
  }
  if (!data.basics.phone) {
    data.basics.phone = extractPhoneFromText(contactSourceText) || extractPhoneFromText(allCombinedText);
  }

  const urlMatches =
    allCombinedText.match(
      /https?:\/\/[^\s|,)>"']+|(?:www\.)?(?:linkedin\.com|github\.com|behance\.net|dribbble\.com|medium\.com)\/[^\s|,)>"']+/gi
    ) || [];
  for (const u of urlMatches) {
    if (!isBuilderWatermarkUrl(u) && !isCertLikeUrl(u)) {
      tryAssignUrl(data, u);
    }
  }

  // Name, job title & unlabeled summary paragraph from headerLines
  const cleanHeader = headerLines
    .map((pl) => ({ ...pl, text: cleanLine(pl.text) }))
    .filter(
      (pl) =>
        pl.text &&
        !/@/.test(pl.text) &&
        !/https?:\/\//i.test(pl.text) &&
        !/(linkedin|github)\.com/i.test(pl.text) &&
        !DOB_RE.test(pl.text) &&
        !MARITAL_STATUS_RE.test(pl.text) &&
        !(pl.text.replace(/\D/g, '').length >= 8 && /[+\d()\-\s]{8,}/.test(pl.text) && !/[a-zA-Z]{4,}/.test(pl.text))
    );

  // Pick largest-font short line on page 1 as full name when available
  const page1Header = cleanHeader.filter((l) => (l.page ?? 1) === 1);
  if (page1Header.length > 0) {
    const hasFontSizes = page1Header.some((l) => typeof l.fontSize === 'number' && l.fontSize > 0);
    if (hasFontSizes) {
      let bestIdx = 0;
      for (let i = 1; i < Math.min(page1Header.length, 4); i++) {
        if ((page1Header[i].fontSize || 0) > (page1Header[bestIdx].fontSize || 0) + 1) {
          bestIdx = i;
        }
      }
      data.basics.fullName = page1Header[bestIdx].text.replace(/[|•·].*$/, '').trim().slice(0, 80);
      const rest = page1Header.slice(bestIdx + 1);
      if (rest[0] && rest[0].text.length <= 75 && !/[.!?]$/.test(rest[0].text)) {
        data.basics.jobTitle = rest[0].text.trim();
        const summaryLines = rest.slice(1).map((x) => x.text);
        if (!buckets.summary && summaryLines.length > 0 && summaryLines.join(' ').length >= 40) {
          data.basics.summary = summaryLines.join(' ').slice(0, 1400);
        }
      } else if (rest.length > 0 && !buckets.summary) {
        data.basics.summary = rest.map((x) => x.text).join(' ').slice(0, 1400);
      }
    } else {
      data.basics.fullName = page1Header[0].text.replace(/[|•·].*$/, '').trim().slice(0, 80);
      if (page1Header[1] && page1Header[1].text.length <= 90 && !/[.!?]$/.test(page1Header[1].text)) {
        data.basics.jobTitle = page1Header[1].text.trim();
        const summaryLines = page1Header.slice(2).map((x) => x.text);
        if (!buckets.summary && summaryLines.length > 0 && summaryLines.join(' ').length >= 40) {
          data.basics.summary = summaryLines.join(' ').slice(0, 1400);
        }
      } else if (page1Header.length > 1 && !buckets.summary) {
        data.basics.summary = page1Header.slice(1).map((x) => x.text).join(' ').slice(0, 1400);
      }
    }
  }

  // Personal Details extraction (DOB, Marital Status, Full Address, Location)
  let dateOfBirth = '';
  let maritalStatus = '';
  const addressLines: string[] = [];

  if (buckets.personal_details && buckets.personal_details.length > 0) {
    const mergedPersonal = mergeWrappedUrls(buckets.personal_details.map((l) => l.text));
    for (const line of mergedPersonal) {
      if (!line || isFooterOrNoiseLine(line)) continue;
      if (/^https?:\/\//i.test(line) || /(linkedin|github)\.com/i.test(line)) {
        tryAssignUrl(data, line);
        continue;
      }
      if (/@/.test(line)) {
        const em = extractEmailFromText(line);
        if (em && !data.basics.email) data.basics.email = em;
        continue;
      }
      const dobMatch = line.match(DOB_RE);
      if (dobMatch && !dateOfBirth) {
        dateOfBirth = cleanLine(dobMatch[1]);
        continue;
      }
      const maritalMatch = line.match(MARITAL_STATUS_RE);
      if (maritalMatch && !maritalStatus) {
        maritalStatus = maritalMatch[1].charAt(0).toUpperCase() + maritalMatch[1].slice(1).toLowerCase();
        continue;
      }
      if (
        line.replace(/\D/g, '').length >= 7 &&
        line.replace(/\D/g, '').length <= 13 &&
        /^[+\d()\-\s]+$/.test(line)
      ) {
        if (!data.basics.phone) data.basics.phone = cleanLine(line);
        continue;
      }
      if (line.length >= 4 && !/^(email|phone|mobile|tel|linkedin|github|website)[:\s]*$/i.test(line)) {
        addressLines.push(line.replace(/^(address|location|residence)[:\s-]+/i, '').trim());
      }
    }
  }

  // Also scan full text if DOB or Marital Status appeared outside PERSONAL DETAILS
  if (!dateOfBirth) {
    const m = allCombinedText.match(DOB_RE);
    if (m) dateOfBirth = cleanLine(m[1]);
  }
  if (!maritalStatus) {
    const m = allCombinedText.match(/\bmarital\s+status[:\s-]+(married|single|unmarried|divorced|widowed)\b/i);
    if (m) maritalStatus = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
  }

  const fullAddress = cleanLine(addressLines.join(' '));
  if (fullAddress) {
    // Use concise last line (e.g. "Kalyan East 421306, Thane; India") for header location
    const lastAddr = addressLines[addressLines.length - 1] || fullAddress;
    data.basics.location = lastAddr.length <= 55 ? lastAddr : fullAddress.slice(0, 55);
  }
  if (!data.basics.location) {
    for (const l of headerLines.slice(0, 6)) {
      const parts = l.text.split(/[|•·]/).map((p) => p.trim());
      for (const part of parts) {
        if (
          !data.basics.location &&
          part.length >= 3 &&
          part.length <= 45 &&
          !/@/.test(part) &&
          !/https?:\/\//i.test(part) &&
          !/\d{4}/.test(part) &&
          /^[A-Za-z][A-Za-z\s.'-]+,\s*[A-Za-z\s.'-]{2,}$/.test(part)
        ) {
          data.basics.location = part;
        }
      }
    }
  }

  // Summary (explicit section overrides fallback)
  if (buckets.summary && buckets.summary.length > 0) {
    data.basics.summary = buckets.summary.map((l) => l.text).join(' ').slice(0, 1400);
  }

  // Experience (supports "Role | Company" + next-line Location + next-line MM/YYYY — Present!)
  if (buckets.experience && buckets.experience.length > 0) {
    let cur: ResumeExperienceItem | null = null;
    const expLines = buckets.experience;

    for (let i = 0; i < expLines.length; i++) {
      const pl = expLines[i];
      const line = pl.text;
      const isBullet = BULLET_PREFIX_RE.test(line);
      const dateMatch = line.match(DATE_RANGE_RE);

      // New role header like "Team Lead | State Street Bank" (optionally larger font or pipe-separated)
      const looksLikeRoleHeader =
        !isBullet &&
        !dateMatch &&
        line.includes('|') &&
        line.length <= 95 &&
        !/[.]$/.test(line);

      if (looksLikeRoleHeader) {
        if (cur) data.experience.push(cur);
        const parts = line.split(/\s*\|\s*/).filter(Boolean);
        cur = {
          id: uid('exp'),
          role: parts[0] || line,
          company: parts[1] || '',
          location: parts[2] || '',
          startDate: '',
          endDate: '',
          current: false,
          bullets: [],
        };
        continue;
      }

      if (isBullet && cur) {
        const cleanedBullet = line.replace(BULLET_PREFIX_RE, '').trim();
        if (cleanedBullet) cur.bullets.push(cleanedBullet);
        continue;
      }

      if (dateMatch) {
        const startRaw = cleanLine(dateMatch[1]);
        const endRaw = cleanLine(dateMatch[2]);
        const isCurrent = /present|current|now/i.test(endRaw);
        const leftover = cleanLine(line.replace(dateMatch[0], '').replace(/[|()]+/g, ' '));

        // If the previous line just started a role without dates yet, attach date range to it!
        if (cur && !cur.startDate && cur.bullets.length === 0 && leftover.length <= 2) {
          cur.startDate = startRaw;
          cur.endDate = isCurrent ? 'Present' : endRaw;
          cur.current = isCurrent;
          continue;
        }

        if (cur) data.experience.push(cur);
        const parts = leftover.split(/\s*(?:\||—|–|\s-\s| at |,@)\s*/).filter(Boolean);
        cur = {
          id: uid('exp'),
          role: parts[0] || 'Role',
          company: parts[1] || '',
          location: parts[2] || '',
          startDate: startRaw,
          endDate: isCurrent ? 'Present' : endRaw,
          current: isCurrent,
          bullets: [],
        };
        continue;
      }

      if (!cur) {
        const parts = line.split(/\s*(?:\||—|–|\s-\s)\s*/).filter(Boolean);
        cur = {
          id: uid('exp'),
          role: parts[0] || line,
          company: parts[1] || '',
          location: parts[2] || '',
          startDate: '',
          endDate: '',
          current: false,
          bullets: [],
        };
      } else if (!cur.location && !cur.startDate && cur.bullets.length === 0 && isPureLocationLine(line)) {
        cur.location = line;
      } else if (!cur.company && !cur.startDate && cur.bullets.length === 0 && line.length <= 75) {
        cur.company = line;
      } else {
        // Merge wrapped continuation line cleanly into previous bullet when lowercase/no sentence start
        const cleanedLine = line.replace(BULLET_PREFIX_RE, '').trim();
        if (
          cur.bullets.length > 0 &&
          !isBullet &&
          !/[.!?]$/.test(cur.bullets[cur.bullets.length - 1]) &&
          (cur.bullets[cur.bullets.length - 1].length < 180 || /^[a-z]/.test(cleanedLine))
        ) {
          cur.bullets[cur.bullets.length - 1] = `${cur.bullets[cur.bullets.length - 1]} ${cleanedLine}`.trim();
        } else {
          cur.bullets.push(cleanedLine);
        }
      }
    }
    if (cur) data.experience.push(cur);
  }

  // Education (supports "MCom | Mumbai University" + Location + MM/YYYY — MM/YYYY + details!)
  if (buckets.education && buckets.education.length > 0) {
    let cur: ResumeEducationItem | null = null;
    for (const pl of buckets.education) {
      const line = pl.text;
      const dateMatch = line.match(DATE_RANGE_RE);
      const gpaMatch = line.match(/(?:gpa|cgpa|percentage|score)[:\s]+([\d.]+\s*(?:%|\/\s*[\d.]+)?)/i);
      const looksLikeNewEdu =
        (line.includes('|') && EDUCATION_DEGREE_RE.test(line)) ||
        (!cur) ||
        (EDUCATION_DEGREE_RE.test(line) &&
          cur.details.length > 0 &&
          /^(bachelor|master|b\.?\s?com|m\.?\s?com|b\.?\s?sc|m\.?\s?sc|b\.?\s?tech|m\.?\s?tech|m\.?\s?b\.?\s?a|b\.?\s?b\.?\s?a|b\.?\s?c\.?\s?a|m\.?\s?c\.?\s?a|ph\.?\s?d|diploma)/i.test(line));

      if (looksLikeNewEdu) {
        if (cur) data.education.push(cur);
        const withoutDate = dateMatch ? cleanLine(line.replace(dateMatch[0], '')) : line;
        const parts = withoutDate.split(/\s*(?:\||—|–)\s*/).filter(Boolean);
        cur = {
          id: uid('edu'),
          degree: parts[0] || withoutDate,
          school: parts[1] || '',
          location: parts[2] || '',
          startDate: dateMatch ? cleanLine(dateMatch[1]) : '',
          endDate: dateMatch ? cleanLine(dateMatch[2]) : '',
          gpa: gpaMatch ? gpaMatch[1] : '',
          details: '',
        };
        continue;
      }

      if (dateMatch && cur && !cur.startDate) {
        cur.startDate = cleanLine(dateMatch[1]);
        cur.endDate = cleanLine(dateMatch[2]);
        continue;
      }
      if (cur && !cur.location && isPureLocationLine(line) && !cur.details) {
        cur.location = line;
        continue;
      }
      if (gpaMatch && cur && !cur.gpa) cur.gpa = gpaMatch[1];
      if (cur && !cur.school && /university|college|institute|school/i.test(line)) {
        cur.school = line;
      } else if (cur) {
        cur.details = [cur.details, line].filter(Boolean).join(' · ').slice(0, 260);
      }
    }
    if (cur) data.education.push(cur);
  }

  // Skills (handles both "Category: a, b, c" and stacked sidebar skills + proficiency sublines!)
  if (buckets.skills && buckets.skills.length > 0) {
    const groups: ResumeSkillGroup[] = [];
    const loose: string[] = [];
    for (const pl of buckets.skills) {
      const line = pl.text.replace(BULLET_PREFIX_RE, '').trim();
      if (!line || LANGUAGE_PROFICIENCY_RE.test(line)) continue;
      // Ignore verbose soft-skill sub-descriptions separated by semicolons when over 65 chars
      const colonIdx = line.indexOf(':');
      if (colonIdx > 1 && colonIdx < 32) {
        const cat = line.slice(0, colonIdx).trim();
        const items = line
          .slice(colonIdx + 1)
          .split(/[,•|·;/]/)
          .map((x) => x.trim())
          .filter((x) => x.length > 0 && x.length <= 42);
        if (items.length > 0) {
          groups.push({ id: uid('sk'), category: cat, items, level: 4 });
          continue;
        }
      }
      const splitItems = line
        .split(/[,•|·;]/)
        .map((x) => x.trim())
        .filter((x) => x.length > 0 && x.length <= 42);
      loose.push(...splitItems);
    }
    if (loose.length > 0) {
      groups.push({
        id: uid('sk'),
        category: groups.length > 0 ? 'Additional Skills' : 'Core Skills',
        items: Array.from(new Set(loose)).slice(0, 40),
        level: 4,
      });
    }
    data.skills = groups;
  }

  // Projects (groups wrapped description paragraphs cleanly under bold/larger-font project titles)
  if (buckets.projects && buckets.projects.length > 0) {
    let cur: ResumeProjectItem | null = null;
    const projFontSizes = buckets.projects
      .map((p) => p.fontSize || 0)
      .filter((n) => n > 0)
      .sort((a, b) => a - b);
    const baseProjFont = projFontSizes.length > 0 ? projFontSizes[Math.floor(projFontSizes.length / 2)] : 99;

    for (const pl of buckets.projects) {
      const line = pl.text;
      const isBullet = BULLET_PREFIX_RE.test(line);
      const urlInLine = line.match(/https?:\/\/[^\s|]+|github\.com\/[^\s|]+/i);

      if (isBullet && cur) {
        cur.bullets.push(line.replace(BULLET_PREFIX_RE, '').trim());
        continue;
      }
      if (urlInLine && cur && !cur.link && line.length < 100) {
        cur.link = normalizeSafeHref(urlInLine[0], 'url') || urlInLine[0];
        continue;
      }
      const isTechLine = /^technologies(\s+used)?:/i.test(line);
      if (isTechLine && cur) {
        cur.bullets.push(line);
        continue;
      }

      const isLargerTitle =
        typeof pl.fontSize === 'number' &&
        baseProjFont < 99 &&
        pl.fontSize >= baseProjFont + 0.8 &&
        /^[A-Z0-9]/.test(line) &&
        line.length <= 65 &&
        !/[.!?]$/.test(line);

      if (!cur || isLargerTitle) {
        if (cur) data.projects.push(cur);
        const parts = line.split(/\s*(?:\||—|–)\s*/).filter(Boolean);
        cur = {
          id: uid('prj'),
          name: parts[0] || line,
          role: parts[1] || '',
          link: urlInLine ? normalizeSafeHref(urlInLine[0], 'url') || urlInLine[0] : '',
          dates: '',
          description: '',
          bullets: [],
        };
      } else if (!cur.description) {
        cur.description = line;
      } else if (
        !/[.!?]$/.test(cur.description) &&
        cur.description.length < 500 &&
        !/^(technologies|companies\s+internal)/i.test(line)
      ) {
        cur.description = `${cur.description} ${line}`.trim();
      } else {
        cur.bullets.push(line);
      }
    }
    if (cur) data.projects.push(cur);
  }

  // Certifications (groups multi-line cert blocks & attaches clickable credential links by Y proximity!)
  if (buckets.certifications && buckets.certifications.length > 0) {
    interface CertWithMeta extends ResumeCertificationItem {
      page?: number;
      yStart?: number;
      yEnd?: number;
    }
    const certEntries: CertWithMeta[] = [];
    let cur: CertWithMeta | null = null;
    const baseCertFont = Math.min(
      ...buckets.certifications
        .map((p) => p.fontSize || 0)
        .filter((n) => n > 0),
      99
    );

    for (const pl of buckets.certifications) {
      const line = pl.text.replace(BULLET_PREFIX_RE, '').trim();
      if (!line) continue;
      const isNewHeader =
        line.includes('|') ||
        (typeof pl.fontSize === 'number' &&
          baseCertFont < 99 &&
          pl.fontSize >= baseCertFont + 0.8 &&
          !/[.]$/.test(line));

      if (isNewHeader || !cur) {
        if (cur) certEntries.push(cur);
        const parts = line.split(/\s*\|\s*/).filter(Boolean);
        const url = line.match(/https?:\/\/[^\s|]+/i);
        const year = line.match(/\b(19|20)\d{2}\b/);
        cur = {
          id: uid('cert'),
          name: parts[0] || line,
          issuer: parts[1] || '',
          date: year ? year[0] : '',
          credentialId: '',
          credentialUrl: url ? url[0] : undefined,
          page: pl.page,
          yStart: pl.y,
          yEnd: pl.y,
        };
      } else {
        cur.yEnd = pl.y;
        const url = line.match(/https?:\/\/[^\s|]+/i);
        if (url && !cur.credentialUrl) cur.credentialUrl = url[0];
        const rangeMatch = line.match(DATE_RANGE_RE);
        const singleDate = line.match(SINGLE_DATE_RE);
        if (rangeMatch && !cur.date) {
          const endClean = cleanLine(rangeMatch[2]);
          cur.date = /^n\/?a$/i.test(endClean) ? cleanLine(rangeMatch[1]) : cleanLine(rangeMatch[0]);
        } else if (singleDate && !cur.date) {
          cur.date = cleanLine(singleDate[1]);
        } else if (isPureLocationLine(line)) {
          // skip city/country line in cert metadata
        } else if (/^\d{1,3}%$/.test(line)) {
          cur.credentialId = cur.credentialId ? `${cur.credentialId} · ${line}` : `Score: ${line}`;
        }
      }
    }
    if (cur) certEntries.push(cur);

    // Attach PDF hyperlink annotations (Google Drive, NISM Digicert, Credly, etc.) to closest certification
    for (const lnk of certLinkCandidates) {
      let best: CertWithMeta | null = null;
      let bestDist = Infinity;
      for (const c of certEntries) {
        if (c.credentialUrl) continue;
        if (lnk.page && c.page && lnk.page !== c.page) continue;
        if (typeof lnk.y === 'number' && typeof c.yStart === 'number') {
          const mid = ((c.yStart || 0) + (c.yEnd || c.yStart || 0)) / 2;
          const dist = Math.abs(lnk.y - mid);
          if (dist < bestDist && dist < 95) {
            bestDist = dist;
            best = c;
          }
        }
      }
      if (best) {
        best.credentialUrl = lnk.url;
      }
    }

    data.certifications = certEntries.map(({ page: _p, yStart: _ys, yEnd: _ye, ...rest }) => rest);
  }

  // Languages (pairs consecutive "English" + "Full Professional Proficiency" lines!)
  if (buckets.languages && buckets.languages.length > 0) {
    const langLines = buckets.languages.map((pl) => pl.text.replace(BULLET_PREFIX_RE, '').trim()).filter(Boolean);
    for (let i = 0; i < langLines.length; i++) {
      const line = langLines[i];
      if (LANGUAGE_PROFICIENCY_RE.test(line)) {
        if (data.languages.length > 0) {
          const prev = data.languages[data.languages.length - 1];
          prev.proficiency = line;
          prev.level = mapLanguageLevel(line);
        }
        continue;
      }
      if (line.includes(',') || line.includes('|') || line.includes('•')) {
        for (const seg of line.split(/[,|•·]/)) {
          const clean = seg.trim();
          if (!clean) continue;
          const [name, prof] = clean.split(/[:\-–(]/).map((x) => x.replace(/\)$/, '').trim());
          if (name) {
            const pText = prof || 'Proficient';
            data.languages.push({
              id: uid('lang'),
              name,
              proficiency: pText,
              level: mapLanguageLevel(pText),
            });
          }
        }
      } else {
        const [name, prof] = line.split(/[:\-–(]/).map((x) => x.replace(/\)$/, '').trim());
        const nextLine = langLines[i + 1];
        if (!prof && nextLine && LANGUAGE_PROFICIENCY_RE.test(nextLine)) {
          data.languages.push({
            id: uid('lang'),
            name: name || line,
            proficiency: nextLine,
            level: mapLanguageLevel(nextLine),
          });
          i++;
        } else if (name) {
          const pText = prof || 'Proficient';
          data.languages.push({
            id: uid('lang'),
            name,
            proficiency: pText,
            level: mapLanguageLevel(pText),
          });
        }
      }
    }
  }

  // Awards
  if (buckets.awards && buckets.awards.length > 0) {
    for (const pl of buckets.awards) {
      const line = pl.text.replace(BULLET_PREFIX_RE, '').trim();
      const parts = line.split(/\s*(?:\||—|–| - )\s*/).filter(Boolean);
      const year = line.match(/\b(19|20)\d{2}\b/);
      data.awards.push({
        id: uid('awd'),
        title: parts[0] || line,
        issuer: parts[1] || '',
        date: year ? year[0] : '',
        description: parts[2] || '',
      });
    }
  }

  // Custom Section: Personal Details (Date of Birth, Marital Status, Full Address)
  const personalItems: ResumeCustomSection['items'] = [];
  if (dateOfBirth) {
    personalItems.push({ id: uid('ci'), title: 'Date of Birth', subtitle: '', date: '', details: dateOfBirth });
  }
  if (maritalStatus) {
    personalItems.push({ id: uid('ci'), title: 'Marital Status', subtitle: '', date: '', details: maritalStatus });
  }
  if (fullAddress && fullAddress.length > data.basics.location.length) {
    personalItems.push({ id: uid('ci'), title: 'Address', subtitle: '', date: '', details: fullAddress });
  }
  if (personalItems.length > 0) {
    data.customSections.push({
      id: `custom_${uid('personal')}`,
      title: 'Personal Details',
      items: personalItems,
    });
  }

  // Custom Section: Interests
  if (buckets.interests && buckets.interests.length > 0) {
    const interests = buckets.interests
      .flatMap((pl) => pl.text.replace(BULLET_PREFIX_RE, '').split(/[,•|·]/))
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.length <= 50);
    if (interests.length > 0) {
      data.customSections.push({
        id: `custom_${uid('interests')}`,
        title: 'Interests',
        items: [
          {
            id: uid('ci'),
            title: interests.join(', '),
            subtitle: '',
            date: '',
            details: '',
          },
        ],
      });
    }
  }

  // Fallback summary if empty
  if (!data.basics.summary && data.experience.length === 0 && headerLines.length > 2) {
    data.basics.summary = headerLines.slice(2, 8).map((l) => l.text).join(' ').slice(0, 600);
  }

  return data;
}

function parseTextToResumeData(
  rawText: string,
  extraLinks: Array<{ label?: string; url: string }> = []
): ResumeData {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => cleanLine(l))
    .filter((l) => l.length > 0 && !/^[-_=]{4,}$/.test(l) && !isFooterOrNoiseLine(l))
    .map((text): ParsedLine => ({ text, column: 'single', page: 1 }));
  return parseStructuredResume([], lines, false, extraLinks);
}

/**
 * Groups pdf.js text items into horizontal lines using gap-aware run joining so split email
 * tokens like `"name"` + `"@domain.com"` stay connected without stray spaces.
 */
function itemsToLines(
  items: Array<{ x: number; y: number; w: number; h: number; str: string }>,
  pageNum: number,
  column: 'single' | 'left' | 'right'
): ParsedLine[] {
  const rows = new Map<number, Array<{ x: number; w: number; h: number; str: string }>>();
  for (const it of items) {
    const bucketY = Math.round(it.y / 3.5) * 3.5;
    if (!rows.has(bucketY)) rows.set(bucketY, []);
    rows.get(bucketY)!.push({ x: it.x, w: it.w, h: it.h, str: it.str });
  }
  const sortedYs = Array.from(rows.keys()).sort((a, b) => b - a);
  const out: ParsedLine[] = [];
  for (const y of sortedYs) {
    const parts = rows.get(y)!.sort((a, b) => a.x - b.x);
    let line = '';
    let prevEnd: number | null = null;
    let maxH = 0;
    for (const p of parts) {
      if (prevEnd !== null && p.x - prevEnd > 1.8) {
        line += ' ';
      }
      line += p.str;
      prevEnd = p.x + p.w;
      if (p.h > maxH) maxH = p.h;
    }
    const cleaned = cleanLine(line);
    if (!cleaned || isFooterOrNoiseLine(cleaned)) continue;
    out.push({ text: cleaned, fontSize: maxH || undefined, y, page: pageNum, column });
  }
  return out;
}

/**
 * Detects whether a PDF page has a crisp vertical two-column gutter between 22% and 52% of page width.
 */
function detectTwoColumnGutter(
  items: Array<{ x: number; y: number; w: number; h: number; str: string }>,
  pageWidth: number
): number | null {
  if (items.length < 18 || pageWidth < 300) return null;
  const searchMin = Math.floor(pageWidth * 0.22);
  const searchMax = Math.ceil(pageWidth * 0.52);
  const bins = new Uint8Array(Math.ceil(pageWidth) + 2);

  for (const it of items) {
    const start = Math.max(0, Math.floor(it.x));
    const end = Math.min(bins.length - 1, Math.ceil(it.x + Math.max(it.w, 4)));
    for (let x = start; x <= end; x++) bins[x]++;
  }

  let bestStart = -1;
  let bestLen = 0;
  let runStart = -1;
  let runLen = 0;

  for (let x = searchMin; x <= searchMax; x++) {
    if (bins[x] === 0) {
      if (runStart === -1) runStart = x;
      runLen++;
      if (runLen > bestLen) {
        bestLen = runLen;
        bestStart = runStart;
      }
    } else {
      runStart = -1;
      runLen = 0;
    }
  }

  if (bestLen < 16 || bestStart === -1) return null;
  const splitX = bestStart + bestLen / 2;
  const leftCount = items.filter((it) => it.x + it.w / 2 < splitX).length;
  const rightCount = items.filter((it) => it.x + it.w / 2 >= splitX).length;
  if (leftCount < 6 || rightCount < 8) return null;
  return splitX;
}

function parseJsonResumeObject(raw: any): ImportedResumeResult | null {
  if (!raw || typeof raw !== 'object') return null;

  // 1. Yadvi Galaxy native export
  if (raw.schema === 'yadvi-galaxy-resume-v1' && raw.data?.basics) {
    const data: ResumeData = {
      ...createEmptyResumeData(),
      ...raw.data,
      basics: {
        ...createEmptyResumeData().basics,
        ...(raw.data.basics || {}),
        links: Array.isArray(raw.data.basics?.links) ? raw.data.basics.links : [],
      },
      sectionTitles: {
        ...DEFAULT_SECTION_TITLES,
        ...(raw.data.sectionTitles || {}),
      },
      experience: Array.isArray(raw.data.experience) ? raw.data.experience : [],
      education: Array.isArray(raw.data.education) ? raw.data.education : [],
      skills: Array.isArray(raw.data.skills) ? raw.data.skills : [],
      projects: Array.isArray(raw.data.projects) ? raw.data.projects : [],
      certifications: Array.isArray(raw.data.certifications) ? raw.data.certifications : [],
      languages: Array.isArray(raw.data.languages) ? raw.data.languages : [],
      awards: Array.isArray(raw.data.awards) ? raw.data.awards : [],
      customSections: Array.isArray(raw.data.customSections) ? raw.data.customSections : [],
    };
    return {
      sourceLabel: 'Yadvi Galaxy Resume JSON',
      detectedFormat: 'yadvi-json',
      data,
      layout: raw.layout,
      formatId: typeof raw.formatId === 'string' ? raw.formatId : undefined,
      style: raw.style,
      stats: computeStats(data),
      warnings: [],
    };
  }

  // 2. JSON Resume standard (jsonresume.org) or generic resume JSON
  if (raw.basics || raw.work || raw.experience || raw.education) {
    const data = createEmptyResumeData();
    const b = raw.basics || raw;
    data.basics.fullName = cleanLine(b.name || b.fullName || '');
    data.basics.jobTitle = cleanLine(b.label || b.jobTitle || b.title || '');
    data.basics.email = cleanLine(b.email || '');
    data.basics.phone = cleanLine(b.phone || '');
    data.basics.summary = cleanLine(b.summary || b.about || '');
    if ((b.image && /^https?:\/\//i.test(String(b.image))) || String(b.image || '').startsWith('data:image/')) {
      data.basics.photoDataUrl = String(b.image);
    }
    if (typeof b.location === 'string') {
      data.basics.location = cleanLine(b.location);
    } else if (b.location && typeof b.location === 'object') {
      data.basics.location = [b.location.city, b.location.region, b.location.countryCode]
        .filter(Boolean)
        .join(', ');
    }
    if (b.url || b.website) tryAssignUrl(data, String(b.url || b.website), 'Website');
    if (b.linkedin) tryAssignUrl(data, String(b.linkedin), 'LinkedIn');
    if (b.github) tryAssignUrl(data, String(b.github), 'GitHub');
    if (Array.isArray(b.profiles)) {
      for (const p of b.profiles) {
        if (p?.url) tryAssignUrl(data, String(p.url), p.network || p.username);
      }
    }
    if (Array.isArray(b.links)) {
      for (const l of b.links) {
        if (typeof l === 'string') tryAssignUrl(data, l);
        else if (l?.url) tryAssignUrl(data, String(l.url), l.label);
      }
    }

    const workList = Array.isArray(raw.work) ? raw.work : Array.isArray(raw.experience) ? raw.experience : [];
    data.experience = workList.map((w: any): ResumeExperienceItem => ({
      id: uid('exp'),
      role: cleanLine(w.position || w.role || w.title || ''),
      company: cleanLine(w.name || w.company || ''),
      companyUrl: normalizeSafeHref(w.url || w.companyUrl || '', 'url') || undefined,
      location: cleanLine(w.location || ''),
      startDate: cleanLine(w.startDate || ''),
      endDate: cleanLine(w.endDate || (w.current ? 'Present' : '')),
      current: Boolean(w.current) || !w.endDate,
      bullets: Array.isArray(w.highlights)
        ? w.highlights.map(cleanLine).filter(Boolean)
        : Array.isArray(w.bullets)
          ? w.bullets.map(cleanLine).filter(Boolean)
          : w.summary
            ? [cleanLine(w.summary)]
            : [],
    }));

    if (Array.isArray(raw.education)) {
      data.education = raw.education.map((e: any): ResumeEducationItem => ({
        id: uid('edu'),
        degree: cleanLine([e.studyType, e.area].filter(Boolean).join(' in ') || e.degree || ''),
        school: cleanLine(e.institution || e.school || ''),
        location: cleanLine(e.location || ''),
        startDate: cleanLine(e.startDate || ''),
        endDate: cleanLine(e.endDate || ''),
        gpa: cleanLine(e.score || e.gpa || ''),
        details: Array.isArray(e.courses) ? e.courses.join(', ') : cleanLine(e.details || ''),
      }));
    }

    if (Array.isArray(raw.skills)) {
      data.skills = raw.skills.map((s: any): ResumeSkillGroup => ({
        id: uid('sk'),
        category: cleanLine(s.name || s.category || 'Skills'),
        items: Array.isArray(s.keywords)
          ? s.keywords.map(cleanLine).filter(Boolean)
          : Array.isArray(s.items)
            ? s.items.map(cleanLine).filter(Boolean)
            : [],
        level: typeof s.level === 'number' ? s.level : 4,
      }));
    }

    if (Array.isArray(raw.projects)) {
      data.projects = raw.projects.map((p: any): ResumeProjectItem => ({
        id: uid('prj'),
        name: cleanLine(p.name || ''),
        role: cleanLine(Array.isArray(p.roles) ? p.roles[0] : p.role || ''),
        link: normalizeSafeHref(p.url || p.link || '', 'url') || '',
        dates: cleanLine([p.startDate, p.endDate].filter(Boolean).join(' – ') || p.dates || ''),
        description: cleanLine(p.description || ''),
        bullets: Array.isArray(p.highlights)
          ? p.highlights.map(cleanLine).filter(Boolean)
          : Array.isArray(p.bullets)
            ? p.bullets.map(cleanLine).filter(Boolean)
            : [],
      }));
    }

    const certs = Array.isArray(raw.certificates) ? raw.certificates : Array.isArray(raw.certifications) ? raw.certifications : [];
    data.certifications = certs.map((c: any): ResumeCertificationItem => ({
      id: uid('cert'),
      name: cleanLine(c.name || ''),
      issuer: cleanLine(c.issuer || ''),
      date: cleanLine(c.date || ''),
      credentialId: cleanLine(c.credentialId || ''),
      credentialUrl: normalizeSafeHref(c.url || c.credentialUrl || '', 'url') || undefined,
    }));

    if (Array.isArray(raw.languages)) {
      data.languages = raw.languages.map((l: any): ResumeLanguageItem => ({
        id: uid('lang'),
        name: cleanLine(l.language || l.name || ''),
        proficiency: cleanLine(l.fluency || l.proficiency || 'Proficient'),
        level: typeof l.level === 'number' ? l.level : 4,
      }));
    }

    if (Array.isArray(raw.awards)) {
      data.awards = raw.awards.map((a: any): ResumeAwardItem => ({
        id: uid('awd'),
        title: cleanLine(a.title || ''),
        issuer: cleanLine(a.awarder || a.issuer || ''),
        date: cleanLine(a.date || ''),
        description: cleanLine(a.summary || a.description || ''),
      }));
    }

    return {
      sourceLabel: 'JSON Resume',
      detectedFormat: 'json-resume',
      data,
      stats: computeStats(data),
      warnings: [],
    };
  }

  return null;
}

export function importResumeFromTextOrJson(raw: string, sourceLabel = 'Pasted text'): ImportedResumeResult {
  const trimmed = raw.trim();
  const warnings: string[] = [];
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const fromJson = parseJsonResumeObject(parsed);
      if (fromJson) return { ...fromJson, sourceLabel: sourceLabel || fromJson.sourceLabel };
    } catch {
      warnings.push('Input started with "{" but was not valid JSON; parsed as plain text instead.');
    }
  }
  const data = parseTextToResumeData(raw);
  return {
    sourceLabel,
    detectedFormat: 'text',
    data,
    stats: computeStats(data),
    warnings,
  };
}

export async function importResumeFromFile(file: File): Promise<ImportedResumeResult> {
  const lower = file.name.toLowerCase();
  const warnings: string[] = [];

  if (lower.endsWith('.json')) {
    const text = await file.text();
    const res = importResumeFromTextOrJson(text, file.name);
    return res;
  }

  if (lower.endsWith('.pdf')) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const pdf = await openPdfDocumentSafely(bytes, pdfjsLib);
    const leftLines: ParsedLine[] = [];
    const rightLines: ParsedLine[] = [];
    const extractedLinks: ExtractedPdfLink[] = [];
    let detectedTwoCol = false;
    let skippedImagePages = 0;

    for (let pNum = 1; pNum <= Math.min(pdf.numPages, 8); pNum++) {
      const page = await pdf.getPage(pNum);
      const vp = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();

      const rawItems: Array<{ x: number; y: number; w: number; h: number; str: string }> = [];
      for (const item of content.items as any[]) {
        if (!item?.str || !String(item.str).trim()) continue;
        const y = Number(item.transform?.[5] || 0);
        // Ignore tiny footer bar text at bottom margin
        if (y < 22) continue;
        rawItems.push({
          x: Number(item.transform?.[4] || 0),
          y,
          w: typeof item.width === 'number' ? item.width : 0,
          h: typeof item.height === 'number' ? item.height : Math.abs(Number(item.transform?.[3] || 0)),
          str: String(item.str),
        });
      }

      if (rawItems.length === 0) {
        skippedImagePages++;
        continue;
      }

      const gutterX = detectTwoColumnGutter(rawItems, vp.width);
      if (gutterX !== null) {
        detectedTwoCol = true;
        const leftItems = rawItems.filter((it) => it.x + it.w / 2 < gutterX);
        const rightItems = rawItems.filter((it) => it.x + it.w / 2 >= gutterX);
        leftLines.push(...itemsToLines(leftItems, pNum, 'left'));
        rightLines.push(...itemsToLines(rightItems, pNum, 'right'));
      } else {
        rightLines.push(...itemsToLines(rawItems, pNum, 'single'));
      }

      // Extract clickable hyperlink annotations (including mailto:, tel:, LinkedIn, and cert URLs!)
      try {
        const annots = await page.getAnnotations();
        for (const a of annots as any[]) {
          const url = typeof a?.url === 'string' ? a.url : typeof a?.unsafeUrl === 'string' ? a.unsafeUrl : '';
          if (!url) continue;
          const rectY = Array.isArray(a?.rect) ? (Number(a.rect[1]) + Number(a.rect[3])) / 2 : undefined;
          extractedLinks.push({ url, page: pNum, y: rectY });
        }
      } catch {
        // non-fatal
      }
    }

    if (leftLines.length === 0 && rightLines.length === 0) {
      warnings.push('No selectable text was found in this PDF (it may be a scanned image). Try pasting text or uploading a .docx/.txt file.');
    } else if (skippedImagePages > 0) {
      warnings.push(`Skipped ${skippedImagePages} image-only page${skippedImagePages === 1 ? '' : 's'} (e.g. attached certificates/scans).`);
    }

    const data = parseStructuredResume(leftLines, rightLines, detectedTwoCol, extractedLinks);
    return {
      sourceLabel: file.name,
      detectedFormat: 'pdf',
      data,
      stats: computeStats(data),
      warnings,
    };
  }

  if (lower.endsWith('.docx')) {
    const ab = await file.arrayBuffer();
    const htmlRes = await mammoth.convertToHtml({ arrayBuffer: ab });
    const textRes = await mammoth.extractRawText({ arrayBuffer: ab });
    const links: Array<{ label?: string; url: string }> = [];
    const doc = new DOMParser().parseFromString(htmlRes.value || '', 'text/html');
    doc.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href') || '';
      const label = cleanLine(a.textContent || '');
      if (href) links.push({ label, url: href });
    });
    const data = parseTextToResumeData(textRes.value || '', links);
    return {
      sourceLabel: file.name,
      detectedFormat: 'docx',
      data,
      stats: computeStats(data),
      warnings,
    };
  }

  // .txt, .md, .html
  const text = await file.text();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    doc.querySelectorAll('script, style, nav, footer, noscript').forEach((el) => el.remove());
    const links: Array<{ label?: string; url: string }> = [];
    doc.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href') || '';
      const label = cleanLine(a.textContent || '');
      if (href && /^https?:\/\//i.test(href)) links.push({ label, url: href });
    });
    const bodyText = (doc.body?.innerText || doc.body?.textContent || '').trim();
    const data = parseTextToResumeData(bodyText, links);
    return {
      sourceLabel: file.name,
      detectedFormat: 'html',
      data,
      stats: computeStats(data),
      warnings,
    };
  }

  return importResumeFromTextOrJson(text, file.name);
}

export async function importResumeFromUrl(rawUrl: string): Promise<ImportedResumeResult> {
  const safe = normalizeSafeHref(rawUrl, 'url');
  if (!safe || !/^https?:\/\//i.test(safe)) {
    throw new Error('Enter a valid public website URL starting with https://');
  }
  const resp = await fetch('/api/resume/import-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: safe }),
  });
  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(payload?.error || `Could not import from URL (${resp.status}).`);
  }

  // If the remote page was JSON Resume directly
  if (payload?.json) {
    const fromJson = parseJsonResumeObject(payload.json);
    if (fromJson) {
      return { ...fromJson, sourceLabel: safe, detectedFormat: 'url' };
    }
  }

  const data = parseTextToResumeData(
    String(payload?.text || ''),
    Array.isArray(payload?.links) ? payload.links : []
  );
  if (!data.basics.website && !safe.includes('linkedin.com') && !safe.includes('github.com')) {
    data.basics.website = safe;
  }
  if (!data.basics.fullName && payload?.title) {
    data.basics.fullName = cleanLine(String(payload.title).split(/[|\-–—]/)[0]).slice(0, 70);
  }
  if (!data.basics.summary && payload?.description) {
    data.basics.summary = cleanLine(String(payload.description)).slice(0, 600);
  }
  return {
    sourceLabel: safe,
    detectedFormat: 'url',
    data,
    stats: computeStats(data),
    warnings: Array.isArray(payload?.warnings) ? payload.warnings : [],
  };
}

export function mergeImportedResume(current: ResumeData, incoming: ResumeData): ResumeData {
  const mergedLinksMap = new Map<string, ResumeLinkItem>();
  for (const l of [...(current.basics.links || []), ...(incoming.basics.links || [])]) {
    if (!l?.url) continue;
    mergedLinksMap.set(l.url.toLowerCase(), l);
  }

  return {
    ...current,
    basics: {
      fullName: incoming.basics.fullName || current.basics.fullName,
      jobTitle: incoming.basics.jobTitle || current.basics.jobTitle,
      email: incoming.basics.email || current.basics.email,
      phone: incoming.basics.phone || current.basics.phone,
      location: incoming.basics.location || current.basics.location,
      website: incoming.basics.website || current.basics.website,
      linkedin: incoming.basics.linkedin || current.basics.linkedin,
      github: incoming.basics.github || current.basics.github,
      links: Array.from(mergedLinksMap.values()),
      summary: incoming.basics.summary || current.basics.summary,
      photoDataUrl: incoming.basics.photoDataUrl || current.basics.photoDataUrl,
    },
    experience: incoming.experience.length > 0 ? [...incoming.experience, ...current.experience] : current.experience,
    education: incoming.education.length > 0 ? [...incoming.education, ...current.education] : current.education,
    skills: incoming.skills.length > 0 ? [...incoming.skills, ...current.skills] : current.skills,
    projects: incoming.projects.length > 0 ? [...incoming.projects, ...current.projects] : current.projects,
    certifications:
      incoming.certifications.length > 0
        ? [...incoming.certifications, ...current.certifications]
        : current.certifications,
    languages: incoming.languages.length > 0 ? incoming.languages : current.languages,
    awards: incoming.awards.length > 0 ? [...incoming.awards, ...current.awards] : current.awards,
    customSections:
      incoming.customSections.length > 0
        ? [...current.customSections, ...incoming.customSections]
        : current.customSections,
  };
}
