import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { DEFAULT_SECTION_TITLES } from '../data/resumeFormats';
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

function tryAssignUrl(data: ResumeData, rawUrl: string, rawLabel?: string) {
  const safe = normalizeSafeHref(rawUrl, 'url');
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
  if (!data.basics.website) {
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
  if (existing.length < 8) {
    existing.push({
      id: uid('lnk'),
      label: cleanLine(rawLabel || formatLinkLabel(safe)).slice(0, 40) || 'Link',
      url: safe,
    });
    data.basics.links = existing;
  }
}

const SECTION_HEADER_PATTERNS: Array<{ id: ResumeCoreSectionId; re: RegExp }> = [
  { id: 'summary', re: /^(professional\s+summary|summary|profile|about(\s+me)?|objective|career\s+objective|executive\s+summary)$/i },
  { id: 'experience', re: /^(work\s+experience|experience|employment(\s+history)?|professional\s+experience|career\s+history|positions)$/i },
  { id: 'education', re: /^(education|academic(\s+background)?|qualifications|academics|studies)$/i },
  { id: 'skills', re: /^(skills|technical\s+skills|core\s+competencies|key\s+skills|technologies|tools|expertise|proficiencies)$/i },
  { id: 'projects', re: /^(projects|key\s+projects|selected\s+projects|portfolio|open\s+source|personal\s+projects)$/i },
  { id: 'certifications', re: /^(certifications|certificates|licenses(\s*&\s*certifications)?|credentials|courses)$/i },
  { id: 'languages', re: /^(languages|spoken\s+languages)$/i },
  { id: 'awards', re: /^(awards|honors(\s*&\s*awards)?|achievements|recognition|distinctions)$/i },
];

function detectSectionHeader(line: string): ResumeCoreSectionId | null {
  const cleaned = line
    .replace(/^[#*\s\-_=:|]+/, '')
    .replace(/[:\-_=|]+$/, '')
    .trim();
  if (!cleaned || cleaned.length > 42) return null;
  for (const pat of SECTION_HEADER_PATTERNS) {
    if (pat.re.test(cleaned)) return pat.id;
  }
  return null;
}

const DATE_RANGE_RE =
  /((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\b(?:19|20)\d{2}\b)\s*(?:-|–|—|to)\s*(present|current|now|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\b(?:19|20)\d{2}\b)/i;

const BULLET_PREFIX_RE = /^(?:[•·▪▸►◦‣\-*+]|\d+[.)])\s+/;

function parseTextToResumeData(
  rawText: string,
  extraLinks: Array<{ label?: string; url: string }> = []
): ResumeData {
  const data = createEmptyResumeData();
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => cleanLine(l))
    .filter((l) => l.length > 0 && !/^[-_=]{4,}$/.test(l));

  // Extract contact details and URLs across the header/whole text
  const fullText = lines.join('\n');
  const emailMatch = fullText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) data.basics.email = emailMatch[0];

  const phoneMatch = fullText.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}/);
  if (phoneMatch && phoneMatch[0].replace(/\D/g, '').length >= 7 && phoneMatch[0].replace(/\D/g, '').length <= 15) {
    data.basics.phone = cleanLine(phoneMatch[0]);
  }

  for (const l of extraLinks) {
    tryAssignUrl(data, l.url, l.label);
  }
  const urlMatches = fullText.match(/https?:\/\/[^\s|,)>"']+|(?:www\.)?(?:linkedin\.com|github\.com|behance\.net|dribbble\.com|medium\.com)\/[^\s|,)>"']+/gi) || [];
  for (const u of urlMatches) {
    tryAssignUrl(data, u);
  }

  // Group lines into header + sections
  const headerLines: string[] = [];
  const buckets: Partial<Record<ResumeCoreSectionId, string[]>> = {};
  let currentSec: ResumeCoreSectionId | null = null;

  for (const line of lines) {
    const sec = detectSectionHeader(line);
    if (sec) {
      currentSec = sec;
      if (!buckets[sec]) buckets[sec] = [];
      continue;
    }
    if (!currentSec) {
      headerLines.push(line);
    } else {
      buckets[currentSec]!.push(line);
    }
  }

  // Infer name, title & location from header lines
  const nonContactHeader = headerLines.filter(
    (l) =>
      !/@/.test(l) &&
      !/https?:\/\//i.test(l) &&
      !/(linkedin|github)\.com/i.test(l) &&
      !(l.replace(/\D/g, '').length >= 8 && /[+\d()\-\s]{8,}/.test(l) && !/[a-zA-Z]{4,}/.test(l))
  );
  if (nonContactHeader[0]) {
    data.basics.fullName = nonContactHeader[0].replace(/[|•·].*$/, '').trim().slice(0, 80);
  }
  if (nonContactHeader[1] && nonContactHeader[1].length <= 100) {
    data.basics.jobTitle = nonContactHeader[1].trim();
  }
  // Location hint (e.g. "San Francisco, CA" or "Mumbai, India")
  for (const l of headerLines.slice(0, 6)) {
    const parts = l.split(/[|•·]/).map((p) => p.trim());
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

  // Summary
  if (buckets.summary && buckets.summary.length > 0) {
    data.basics.summary = buckets.summary.join(' ').slice(0, 1200);
  }

  // Experience
  if (buckets.experience && buckets.experience.length > 0) {
    let cur: ResumeExperienceItem | null = null;
    for (const line of buckets.experience) {
      const isBullet = BULLET_PREFIX_RE.test(line);
      const dateMatch = line.match(DATE_RANGE_RE);
      if (isBullet && cur) {
        cur.bullets.push(line.replace(BULLET_PREFIX_RE, '').trim());
        continue;
      }
      if (dateMatch) {
        if (cur) data.experience.push(cur);
        const withoutDate = cleanLine(line.replace(dateMatch[0], '').replace(/[|()]+/g, ' '));
        const parts = withoutDate.split(/\s*(?:\||—|–|\s-\s| at |,@)\s*/).filter(Boolean);
        cur = {
          id: uid('exp'),
          role: parts[0] || 'Role',
          company: parts[1] || '',
          location: parts[2] || '',
          startDate: cleanLine(dateMatch[1]),
          endDate: /present|current|now/i.test(dateMatch[2]) ? 'Present' : cleanLine(dateMatch[2]),
          current: /present|current|now/i.test(dateMatch[2]),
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
      } else if (!cur.company && line.length <= 75 && cur.bullets.length === 0) {
        cur.company = line;
      } else {
        cur.bullets.push(line.replace(BULLET_PREFIX_RE, '').trim());
      }
    }
    if (cur) data.experience.push(cur);
  }

  // Education
  if (buckets.education && buckets.education.length > 0) {
    let cur: ResumeEducationItem | null = null;
    for (const line of buckets.education) {
      const dateMatch = line.match(DATE_RANGE_RE);
      const gpaMatch = line.match(/gpa[:\s]+([\d.]+\s*(?:\/\s*[\d.]+)?)/i);
      if (
        !cur ||
        /(bachelor|master|b\.?s\.?|b\.?a\.?|b\.?tech|m\.?s\.?|m\.?tech|m\.?b\.?a\.?|ph\.?d|diploma|associate|university|college|institute)/i.test(line)
      ) {
        if (cur && (cur.degree || cur.school) && (dateMatch || /(bachelor|master|b\.?s|b\.?tech|m\.?s|m\.?b\.?a|ph\.?d|diploma)/i.test(line))) {
          data.education.push(cur);
          cur = null;
        }
        if (!cur) {
          const withoutDate = dateMatch ? cleanLine(line.replace(dateMatch[0], '')) : line;
          const parts = withoutDate.split(/\s*(?:\||—|–|,)\s*/).filter(Boolean);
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
      }
      if (gpaMatch && !cur.gpa) cur.gpa = gpaMatch[1];
      if (!cur.school && /university|college|institute|school/i.test(line)) {
        cur.school = line;
      } else {
        cur.details = [cur.details, line].filter(Boolean).join(' · ').slice(0, 260);
      }
    }
    if (cur) data.education.push(cur);
  }

  // Skills
  if (buckets.skills && buckets.skills.length > 0) {
    const groups: ResumeSkillGroup[] = [];
    const loose: string[] = [];
    for (const rawLine of buckets.skills) {
      const line = rawLine.replace(BULLET_PREFIX_RE, '').trim();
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
        .split(/[,•|·]/)
        .map((x) => x.trim())
        .filter((x) => x.length > 0 && x.length <= 42);
      loose.push(...splitItems);
    }
    if (loose.length > 0) {
      groups.push({
        id: uid('sk'),
        category: groups.length > 0 ? 'Additional Skills' : 'Core Skills',
        items: Array.from(new Set(loose)).slice(0, 36),
        level: 4,
      });
    }
    data.skills = groups;
  }

  // Projects
  if (buckets.projects && buckets.projects.length > 0) {
    let cur: ResumeProjectItem | null = null;
    for (const line of buckets.projects) {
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
      if (!cur || (cur.description || cur.bullets.length > 0)) {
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
      } else {
        cur.bullets.push(line);
      }
    }
    if (cur) data.projects.push(cur);
  }

  // Certifications
  if (buckets.certifications && buckets.certifications.length > 0) {
    for (const rawLine of buckets.certifications) {
      const line = rawLine.replace(BULLET_PREFIX_RE, '').trim();
      const parts = line.split(/\s*(?:\||—|–| - )\s*/).filter(Boolean);
      const year = line.match(/\b(19|20)\d{2}\b/);
      const url = line.match(/https?:\/\/[^\s|]+/i);
      data.certifications.push({
        id: uid('cert'),
        name: parts[0] || line,
        issuer: parts[1] || '',
        date: year ? year[0] : '',
        credentialId: '',
        credentialUrl: url ? url[0] : undefined,
      });
    }
  }

  // Languages
  if (buckets.languages && buckets.languages.length > 0) {
    for (const rawLine of buckets.languages) {
      const line = rawLine.replace(BULLET_PREFIX_RE, '').trim();
      for (const seg of line.split(/[,|•·]/)) {
        const clean = seg.trim();
        if (!clean) continue;
        const [name, prof] = clean.split(/[:\-–(]/).map((x) => x.replace(/\)$/, '').trim());
        if (name) {
          data.languages.push({
            id: uid('lang'),
            name,
            proficiency: prof || 'Proficient',
            level: 4,
          });
        }
      }
    }
  }

  // Awards
  if (buckets.awards && buckets.awards.length > 0) {
    for (const rawLine of buckets.awards) {
      const line = rawLine.replace(BULLET_PREFIX_RE, '').trim();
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

  // Fallback: if nothing landed in summary and we have raw text
  if (!data.basics.summary && data.experience.length === 0 && lines.length > 2) {
    data.basics.summary = lines.slice(2, 8).join(' ').slice(0, 600);
  }

  return data;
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
    if (b.image && /^https?:\/\//i.test(String(b.image)) || String(b.image || '').startsWith('data:image/')) {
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
    const ab = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(ab) }).promise;
    const allLines: string[] = [];
    const extractedLinks: Array<{ url: string }> = [];

    for (let pNum = 1; pNum <= Math.min(pdf.numPages, 6); pNum++) {
      const page = await pdf.getPage(pNum);
      const content = await page.getTextContent();
      const rows = new Map<number, Array<{ x: number; str: string }>>();
      for (const item of content.items as any[]) {
        if (!item?.str || !String(item.str).trim()) continue;
        const y = Math.round((item.transform?.[5] || 0) / 3) * 3;
        const x = item.transform?.[4] || 0;
        if (!rows.has(y)) rows.set(y, []);
        rows.get(y)!.push({ x, str: String(item.str) });
      }
      const sortedY = Array.from(rows.keys()).sort((a, b) => b - a);
      for (const y of sortedY) {
        const line = rows
          .get(y)!
          .sort((a, b) => a.x - b.x)
          .map((c) => c.str)
          .join(' ');
        if (cleanLine(line)) allLines.push(cleanLine(line));
      }

      // Extract clickable hyperlink annotations from PDF
      try {
        const annots = await page.getAnnotations();
        for (const a of annots as any[]) {
          if (a?.url && typeof a.url === 'string') {
            extractedLinks.push({ url: a.url });
          } else if (a?.unsafeUrl && typeof a.unsafeUrl === 'string') {
            extractedLinks.push({ url: a.unsafeUrl });
          }
        }
      } catch {
        // non-fatal
      }
    }

    if (allLines.length === 0) {
      warnings.push('No selectable text was found in this PDF (it may be a scanned image). Try pasting text or uploading a .docx/.txt file.');
    }

    const data = parseTextToResumeData(allLines.join('\n'), extractedLinks);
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
