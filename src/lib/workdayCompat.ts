import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import {
  PDFArray,
  PDFDocument,
  PDFName,
  PDFString,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import { isSingleColumnLayout } from '../data/resumeFormats';
import { formatLinkLabel, normalizeSafeHref } from './resumeHelpers';
import type {
  ResumeCoreSectionId,
  ResumeData,
  ResumeLayoutState,
  ResumeSectionId,
  ResumeStyleOptions,
} from '../types/resume';

export const WORKDAY_STANDARD_TITLES: Record<ResumeCoreSectionId, string> = {
  summary: 'Professional Summary',
  experience: 'Work Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  certifications: 'Certifications',
  languages: 'Languages',
  awards: 'Honors & Awards',
};

const WORKDAY_ACCEPTED_HEADINGS: Record<ResumeCoreSectionId, RegExp> = {
  summary: /^(summary|professional\s+summary|executive\s+summary|profile|objective)$/i,
  experience: /^(work\s+experience|experience|professional\s+experience|employment(\s+history)?|work\s+history)$/i,
  education: /^(education|academic\s+background|academics)$/i,
  skills: /^(skills|technical\s+skills|core\s+skills|key\s+skills|core\s+competencies)$/i,
  projects: /^(projects|key\s+projects|selected\s+projects|personal\s+projects)$/i,
  certifications: /^(certifications|licenses(\s*(&|and)\s*certifications?)?|certificates|credentials)$/i,
  languages: /^(languages|spoken\s+languages)$/i,
  awards: /^(awards|honors(\s*(&|and)\s*awards)?|achievements)$/i,
};

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

const WORKDAY_DATE_RE = /^(?:(?:0[1-9]|1[0-2])\/\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|present|current)$/i;
const WORKDAY_SAFE_FONTS = new Set(['helvetica', 'georgia', 'source-serif', 'lora', 'merriweather']);

const UNUSUAL_GLYPH_RE = /[\u200B-\u200D\uFEFF\u25A0-\u25FF\u2600-\u27BF\u{1F300}-\u{1FAFF}]/u;

export type WorkdayCheckId =
  | 'single-column'
  | 'no-photo'
  | 'no-icons-bars'
  | 'standard-headings'
  | 'safe-font'
  | 'workday-dates'
  | 'contact-header'
  | 'company-location'
  | 'plain-bullets'
  | 'clean-characters'
  | 'word-count'
  | 'skills-density';

export interface WorkdayCheckItem {
  id: WorkdayCheckId;
  label: string;
  passed: boolean;
  severity: 'critical' | 'recommended';
  detail: string;
  fixable: boolean;
}

export interface WorkdayReport {
  score: number;
  passedCount: number;
  totalCount: number;
  isReady: boolean;
  checks: WorkdayCheckItem[];
  wordCount: number;
  estimatedPages: number;
  fixableCount: number;
}

export interface WorkdayAutofillExperience {
  jobTitle: string;
  company: string;
  location: string;
  from: string;
  to: string;
  currentlyWorkHere: boolean;
  description: string;
}

export interface WorkdayAutofillEducation {
  school: string;
  degree: string;
  fieldOfStudy: string;
  gpa: string;
  from: string;
  to: string;
}

export interface WorkdayAutofillPreview {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  city: string;
  stateOrRegion: string;
  country: string;
  rawLocation: string;
  websites: Array<{ label: string; url: string }>;
  experience: WorkdayAutofillExperience[];
  education: WorkdayAutofillEducation[];
  skills: string[];
  languages: Array<{ name: string; proficiency: string }>;
  certifications: Array<{ name: string; issuer: string; date: string }>;
  warnings: string[];
}

export interface KeywordMatchResult {
  totalKeywords: number;
  matched: string[];
  missing: string[];
  matchPercent: number;
}

/** Normalizes dates like "Mar 2022", "July 2019", "2020" into Workday-preferred MM/YYYY format */
export function normalizeDateForWorkday(raw: string, fallbackMonth: string = '01'): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (/^(present|current|now)$/i.test(val)) return 'Present';

  // Already MM/YYYY
  const mmYyyy = val.match(/^(\d{1,2})\s*[/\-]\s*((?:19|20)\d{2})$/);
  if (mmYyyy) {
    const m = Number(mmYyyy[1]);
    if (m >= 1 && m <= 12) return `${String(m).padStart(2, '0')}/${mmYyyy[2]}`;
  }

  // Month YYYY or Mon. YYYY
  const wordMonth = val.match(/^([a-zA-Z]+)\.?\s+((?:19|20)\d{2})$/);
  if (wordMonth) {
    const mapped = MONTH_MAP[wordMonth[1].toLowerCase()];
    if (mapped) return `${mapped}/${wordMonth[2]}`;
  }

  // Year only (e.g. 2015)
  const yearOnly = val.match(/^((?:19|20)\d{2})$/);
  if (yearOnly) return `${fallbackMonth}/${yearOnly[1]}`;

  return val;
}

function isWorkdayDateValid(raw: string, allowPresent = true): boolean {
  const val = String(raw || '').trim();
  if (!val) return false;
  if (!allowPresent && /^(present|current)$/i.test(val)) return false;
  return WORKDAY_DATE_RE.test(val);
}

function cleanAscii(input: string): string {
  return String(input || '')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201c|\u201d/g, '"')
    .replace(/\u2022|\u25aa|\u25b8|\u203a/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSectionTitle(data: ResumeData, id: ResumeSectionId): string {
  if (id.startsWith('custom_')) {
    return data.customSections.find((s) => s.id === id)?.title || 'Additional Information';
  }
  return WORKDAY_STANDARD_TITLES[id as ResumeCoreSectionId] || data.sectionTitles[id as ResumeCoreSectionId] || id;
}

function getLinearVisibleSections(data: ResumeData, layout: ResumeLayoutState): ResumeSectionId[] {
  const ordered = [...layout.mainOrder, ...layout.sidebarOrder].filter(
    (id, idx, arr) => arr.indexOf(id) === idx && !layout.hiddenSections.includes(id)
  );
  return ordered.filter((id) => {
    if (id === 'summary') return Boolean(data.basics.summary.trim());
    if (id === 'experience') return data.experience.length > 0;
    if (id === 'education') return data.education.length > 0;
    if (id === 'skills') return data.skills.length > 0;
    if (id === 'projects') return data.projects.length > 0;
    if (id === 'certifications') return data.certifications.length > 0;
    if (id === 'languages') return data.languages.length > 0;
    if (id === 'awards') return data.awards.length > 0;
    if (id.startsWith('custom_')) {
      const c = data.customSections.find((s) => s.id === id);
      return Boolean(c && c.items.length > 0);
    }
    return false;
  });
}

function getFullResumeText(data: ResumeData, layout: ResumeLayoutState): string {
  return exportWorkdayPlainText(data, layout);
}

/** Strict 12-point Workday Recruiting compatibility audit */
export function calculateWorkdayReport(
  data: ResumeData,
  layout: ResumeLayoutState,
  style: ResumeStyleOptions
): WorkdayReport {
  const plain = getFullResumeText(data, layout);
  const words = plain.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const estimatedPages = Math.max(1, Math.ceil(wordCount / 520));

  const singleColumn = isSingleColumnLayout(style.layoutType);
  const noPhoto = !style.showPhoto;
  const noIconsBars =
    !style.showIcons && style.skillStyle !== 'bars' && style.skillStyle !== 'dots';

  const coreVisible = [...layout.mainOrder, ...layout.sidebarOrder]
    .filter((id, idx, arr) => arr.indexOf(id) === idx && !layout.hiddenSections.includes(id))
    .filter((id) => !id.startsWith('custom_')) as ResumeCoreSectionId[];

  const badHeadings = coreVisible.filter((id) => {
    const title = (data.sectionTitles[id] || '').trim();
    const re = WORKDAY_ACCEPTED_HEADINGS[id];
    return title && re && !re.test(title);
  });
  const standardHeadings = badHeadings.length === 0;

  const safeFont = WORKDAY_SAFE_FONTS.has(style.fontKey);

  const dateIssues: string[] = [];
  data.experience.forEach((e, idx) => {
    if (!isWorkdayDateValid(e.startDate, false)) dateIssues.push(`Role #${idx + 1} start date`);
    if (!e.current && !isWorkdayDateValid(e.endDate, true)) dateIssues.push(`Role #${idx + 1} end date`);
  });
  data.education.forEach((ed, idx) => {
    if (!isWorkdayDateValid(ed.startDate, false)) dateIssues.push(`Education #${idx + 1} start date`);
    if (!isWorkdayDateValid(ed.endDate, true)) dateIssues.push(`Education #${idx + 1} end date`);
  });
  const datesOk = dateIssues.length === 0 && (data.experience.length > 0 || data.education.length > 0);

  const hasName = data.basics.fullName.trim().split(/\s+/).length >= 2;
  const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.basics.email.trim());
  const hasPhone = data.basics.phone.replace(/\D/g, '').length >= 7;
  const hasLoc = data.basics.location.trim().length >= 3;
  const contactOk = hasName && hasEmail && hasPhone && hasLoc;

  const missingCompanyLoc = data.experience.filter(
    (e) => !e.company.trim() || !e.location.trim()
  ).length;
  const companyLocOk = data.experience.length > 0 && missingCompanyLoc === 0;

  const plainBullets = style.bulletStyle === 'disc' || style.bulletStyle === 'dash';

  const rawBlob = JSON.stringify({
    basics: data.basics,
    exp: data.experience,
    edu: data.education,
    skills: data.skills,
    projects: data.projects,
    certs: data.certifications,
  });
  const cleanChars = !UNUSUAL_GLYPH_RE.test(rawBlob);

  const wordCountOk = wordCount >= 180 && wordCount <= 1150;
  const skillCount = data.skills.reduce((acc, g) => acc + g.items.filter(Boolean).length, 0);
  const skillsOk = skillCount >= 6;

  const checks: WorkdayCheckItem[] = [
    {
      id: 'single-column',
      label: 'Single-column linear layout',
      passed: singleColumn,
      severity: 'critical',
      detail: singleColumn
        ? 'Top-to-bottom reading order parses cleanly across Naukri, Foundit, Shine, Workday, LinkedIn, Indeed, and Taleo.'
        : 'Multi-column/sidebar layouts can scramble autofill on Workday, Foundit, and Taleo. Switch to single-column.',
      fixable: true,
    },
    {
      id: 'no-photo',
      label: 'No profile photo or image graphics',
      passed: noPhoto,
      severity: 'critical',
      detail: noPhoto
        ? 'Photo disabled so every ATS parser reads only clean text.'
        : 'Most global ATS portals ignore headshots and embedded graphics can disrupt parsing.',
      fixable: true,
    },
    {
      id: 'no-icons-bars',
      label: 'No icons, skill bars, or dot ratings',
      passed: noIconsBars,
      severity: 'critical',
      detail: noIconsBars
        ? 'Plain text skills and contact line parse reliably.'
        : 'Disable contact icons and convert skill bars/dots to plain comma-separated text.',
      fixable: true,
    },
    {
      id: 'standard-headings',
      label: 'Standard ATS section headings',
      passed: standardHeadings,
      severity: 'critical',
      detail: standardHeadings
        ? 'All section titles match standard job portal and ATS field labels.'
        : `Rename non-standard title(s): ${badHeadings.map((id) => `"${data.sectionTitles[id]}"`).join(', ')}.`,
      fixable: true,
    },
    {
      id: 'workday-dates',
      label: 'Consistent dates (MM/YYYY)',
      passed: datesOk,
      severity: 'critical',
      detail: datesOk
        ? 'All experience and education dates map cleanly to portal date fields.'
        : dateIssues.length > 0
          ? `Normalize: ${dateIssues.slice(0, 3).join(', ')}${dateIssues.length > 3 ? ` +${dateIssues.length - 3} more` : ''}.`
          : 'Add start and end dates for your work experience and education.',
      fixable: dateIssues.length > 0,
    },
    {
      id: 'contact-header',
      label: 'Complete contact details in body',
      passed: contactOk,
      severity: 'critical',
      detail: contactOk
        ? 'First/last name, email, phone, and location are present.'
        : `Missing or incomplete: ${[!hasName && 'full name', !hasEmail && 'valid email', !hasPhone && 'phone', !hasLoc && 'location'].filter(Boolean).join(', ')}.`,
      fixable: false,
    },
    {
      id: 'safe-font',
      label: 'ATS-safe standard font',
      passed: safeFont,
      severity: 'recommended',
      detail: safeFont
        ? 'Uses universally supported text encoding.'
        : 'Switch to Helvetica/Arial or Georgia/Times for clean PDF character mapping.',
      fixable: true,
    },
    {
      id: 'company-location',
      label: 'Company & location on every role',
      passed: companyLocOk,
      severity: 'recommended',
      detail: companyLocOk
        ? 'Every experience item has both company name and city/location.'
        : data.experience.length === 0
          ? 'Add at least one Work Experience role.'
          : `${missingCompanyLoc} role(s) missing company name or location.`,
      fixable: false,
    },
    {
      id: 'plain-bullets',
      label: 'Standard bullet glyphs (• or -)',
      passed: plainBullets,
      severity: 'recommended',
      detail: plainBullets
        ? 'Standard bullets split cleanly inside job portal role descriptions.'
        : 'Switch chevron/square bullets to standard round dots or dashes.',
      fixable: true,
    },
    {
      id: 'clean-characters',
      label: 'No emojis or decorative symbols',
      passed: cleanChars,
      severity: 'recommended',
      detail: cleanChars
        ? 'Text contains only standard parser-safe characters.'
        : 'Remove emojis or geometric Unicode symbols from resume text.',
      fixable: true,
    },
    {
      id: 'word-count',
      label: 'Optimal length (1–2 pages)',
      passed: wordCountOk,
      severity: 'recommended',
      detail: wordCountOk
        ? `${wordCount} words (~${estimatedPages} page${estimatedPages === 1 ? '' : 's'}) is ideal for recruiter and ATS review.`
        : `Currently ${wordCount} words. Aim for 180–1,150 words for clean screening.`,
      fixable: false,
    },
    {
      id: 'skills-density',
      label: 'Keyword-ready skills list',
      passed: skillsOk,
      severity: 'recommended',
      detail: skillsOk
        ? `${skillCount} skills listed for recruiter search and keyword matching.`
        : `Currently ${skillCount} skill(s). Add at least 6 role-relevant skills.`,
      fixable: false,
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const criticalWeight = 11;
  const recWeight = 5.66;
  const rawScore = checks.reduce(
    (sum, c) => sum + (c.passed ? (c.severity === 'critical' ? criticalWeight : recWeight) : 0),
    0
  );
  const score = Math.min(100, Math.round(rawScore));
  const fixableCount = checks.filter((c) => !c.passed && c.fixable).length;
  const isReady = checks.filter((c) => c.severity === 'critical').every((c) => c.passed);

  return {
    score,
    passedCount,
    totalCount: checks.length,
    isReady,
    checks,
    wordCount,
    estimatedPages,
    fixableCount,
  };
}

/** One-click auto-optimizer converting data, layout, and style into strict Workday format */
export function applyWorkdayFixes(
  data: ResumeData,
  layout: ResumeLayoutState,
  style: ResumeStyleOptions,
  targetFormatId = 'workday-classic'
): {
  data: ResumeData;
  layout: ResumeLayoutState;
  style: ResumeStyleOptions;
  formatId: string;
  changes: string[];
} {
  const changes: string[] = [];
  const nextData: ResumeData = structuredClone(data);

  // Strip emojis / weird symbols from text fields
  const stripSymbols = (s: string) =>
    String(s || '')
      .replace(/[\u200B-\u200D\uFEFF\u25A0-\u25FF\u2600-\u27BF\u{1F300}-\u{1FAFF}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();

  // Standardize section titles
  let titleChanged = false;
  (Object.keys(WORKDAY_STANDARD_TITLES) as ResumeCoreSectionId[]).forEach((key) => {
    if (nextData.sectionTitles[key] !== WORKDAY_STANDARD_TITLES[key]) {
      nextData.sectionTitles[key] = WORKDAY_STANDARD_TITLES[key];
      titleChanged = true;
    }
  });
  if (titleChanged) changes.push('Standardized ATS section headings');

  // Normalize dates to MM/YYYY
  let dateChanged = false;
  nextData.experience = nextData.experience.map((e) => {
    const ns = normalizeDateForWorkday(e.startDate, '01');
    const ne = e.current ? 'Present' : normalizeDateForWorkday(e.endDate, '12');
    if (ns !== e.startDate || ne !== e.endDate) dateChanged = true;
    return {
      ...e,
      role: stripSymbols(e.role),
      company: stripSymbols(e.company),
      location: stripSymbols(e.location),
      startDate: ns,
      endDate: ne,
      bullets: e.bullets.map(stripSymbols),
    };
  });
  nextData.education = nextData.education.map((ed) => {
    const ns = normalizeDateForWorkday(ed.startDate, '09');
    const ne = normalizeDateForWorkday(ed.endDate, '05');
    if (ns !== ed.startDate || ne !== ed.endDate) dateChanged = true;
    return {
      ...ed,
      degree: stripSymbols(ed.degree),
      school: stripSymbols(ed.school),
      location: stripSymbols(ed.location),
      startDate: ns,
      endDate: ne,
      details: stripSymbols(ed.details),
    };
  });
  if (dateChanged) changes.push('Normalized dates to MM/YYYY');

  nextData.basics.summary = stripSymbols(nextData.basics.summary);
  nextData.projects = nextData.projects.map((p) => ({
    ...p,
    name: stripSymbols(p.name),
    description: stripSymbols(p.description),
    bullets: p.bullets.map(stripSymbols),
  }));

  // Collapse into strict single-column linear order
  const merged = [...layout.mainOrder, ...layout.sidebarOrder].filter(
    (id, idx, arr) => arr.indexOf(id) === idx
  );
  const preferredFront: ResumeSectionId[] = [
    'summary',
    'experience',
    'skills',
    'projects',
    'education',
    'certifications',
    'languages',
    'awards',
  ];
  const ordered = [
    ...preferredFront.filter((id) => merged.includes(id)),
    ...merged.filter((id) => !preferredFront.includes(id)),
  ];
  const nextLayout: ResumeLayoutState = {
    mainOrder: ordered,
    sidebarOrder: [],
    hiddenSections: layout.hiddenSections,
  };
  if (!isSingleColumnLayout(style.layoutType) || layout.sidebarOrder.length > 0) {
    changes.push('Converted to single-column linear order');
  }

  // Strict Workday-safe visual style
  const nextStyle: ResumeStyleOptions = {
    ...style,
    layoutType: 'single',
    headerStyle: 'left',
    sectionStyle: 'underline',
    bulletStyle: 'disc',
    skillStyle: 'comma',
    fontKey: 'helvetica',
    primaryColor: '#0F172A',
    secondaryColor: '#334155',
    headerBg: '#FFFFFF',
    headerText: '#0F172A',
    sidebarBg: '#FFFFFF',
    sidebarText: '#0F172A',
    textColor: '#111827',
    mutedColor: '#4B5563',
    borderColor: '#CBD5E1',
    accentTint: '#F8FAFC',
    showPhoto: false,
    showIcons: false,
    showDividers: true,
    underlineLinks: false,
    fontSizePt: Math.max(9.5, Math.min(10.5, style.fontSizePt || 10)),
    lineHeight: Math.max(1.32, Math.min(1.45, style.lineHeight || 1.38)),
    marginMm: Math.max(12, Math.min(18, style.marginMm || 15)),
    sectionGapPx: 14,
  };

  if (style.showPhoto) changes.push('Disabled profile photo');
  if (style.showIcons) changes.push('Removed contact icons');
  if (style.skillStyle === 'bars' || style.skillStyle === 'dots') {
    changes.push('Converted skill bars/dots to comma-separated text');
  }
  if (!WORKDAY_SAFE_FONTS.has(style.fontKey)) changes.push('Switched to Helvetica/Arial');
  if (style.bulletStyle !== 'disc' && style.bulletStyle !== 'dash') {
    changes.push('Switched to plain bullets');
  }

  return {
    data: nextData,
    layout: nextLayout,
    style: nextStyle,
    formatId: targetFormatId,
    changes,
  };
}

/** Splits a full name into Workday First Name / Last Name */
function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

/** Splits a location string like "San Francisco, CA" or "Austin, TX, USA" into Workday fields */
function splitLocation(raw: string): { city: string; stateOrRegion: string; country: string } {
  const parts = String(raw || '')
    .split(/[,;/]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return { city: '', stateOrRegion: '', country: '' };
  if (parts.length === 1) return { city: parts[0], stateOrRegion: '', country: '' };
  if (parts.length === 2) return { city: parts[0], stateOrRegion: parts[1], country: '' };
  return { city: parts[0], stateOrRegion: parts[1], country: parts.slice(2).join(', ') };
}

/** Splits a degree line like "B.S. in Computer Science" into Degree + Field of Study */
function splitDegree(raw: string): { degree: string; fieldOfStudy: string } {
  const val = String(raw || '').trim();
  const inMatch = val.match(/^(.+?)\s+(?:in|of)\s+(.+)$/i);
  if (inMatch) {
    return { degree: inMatch[1].trim(), fieldOfStudy: inMatch[2].trim() };
  }
  const commaParts = val.split(',').map((s) => s.trim()).filter(Boolean);
  if (commaParts.length >= 2) {
    return { degree: commaParts[0], fieldOfStudy: commaParts.slice(1).join(', ') };
  }
  return { degree: val, fieldOfStudy: '' };
}

/** Simulates exactly what Workday's "Autofill with Resume" wizard extracts */
export function buildWorkdayAutofillPreview(
  data: ResumeData,
  layout: ResumeLayoutState,
  style: ResumeStyleOptions
): WorkdayAutofillPreview {
  const { firstName, lastName } = splitName(data.basics.fullName);
  const { city, stateOrRegion, country } = splitLocation(data.basics.location);

  const customLinks = Array.isArray(data.basics.links) ? data.basics.links : [];
  const websites: Array<{ label: string; url: string }> = [
    data.basics.linkedin ? { label: 'LinkedIn', url: data.basics.linkedin } : null,
    data.basics.github ? { label: 'GitHub', url: data.basics.github } : null,
    data.basics.website ? { label: 'Website', url: data.basics.website } : null,
    ...customLinks
      .filter((l) => l.url?.trim())
      .map((l) => ({ label: l.label?.trim() || formatLinkLabel(l.url), url: l.url.trim() })),
  ].filter(Boolean) as Array<{ label: string; url: string }>;

  const experience: WorkdayAutofillExperience[] = data.experience.map((e) => ({
    jobTitle: e.role.trim(),
    company: e.company.trim(),
    location: e.location.trim(),
    from: normalizeDateForWorkday(e.startDate, '01'),
    to: e.current ? 'Present' : normalizeDateForWorkday(e.endDate, '12'),
    currentlyWorkHere: Boolean(e.current),
    description: e.bullets
      .filter((b) => b.trim())
      .map((b) => `- ${b.trim()}`)
      .join('\n'),
  }));

  const education: WorkdayAutofillEducation[] = data.education.map((ed) => {
    const { degree, fieldOfStudy } = splitDegree(ed.degree);
    return {
      school: ed.school.trim(),
      degree,
      fieldOfStudy,
      gpa: ed.gpa.trim(),
      from: normalizeDateForWorkday(ed.startDate, '09'),
      to: normalizeDateForWorkday(ed.endDate, '05'),
    };
  });

  const skills = Array.from(
    new Set(
      data.skills
        .flatMap((g) => g.items)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );

  const warnings: string[] = [];
  if (!isSingleColumnLayout(style.layoutType)) {
    warnings.push('Two-column layout active: Workday standard export automatically flattens this to one column, or click Optimize for Workday to preview it live.');
  }
  if (style.showPhoto) {
    warnings.push('Profile photo is visible: Workday-safe exports automatically omit photos.');
  }
  if (!stateOrRegion && data.basics.location) {
    warnings.push('Location has no comma separator (e.g. "Austin, TX") — Workday may put the whole value into City.');
  }
  if (data.experience.some((e) => !isWorkdayDateValid(e.startDate, false))) {
    warnings.push('Some work dates are not in MM/YYYY or Mon YYYY format and may need manual selection in Workday.');
  }
  if (layout.hiddenSections.includes('experience')) {
    warnings.push('Work Experience is currently hidden — Workday requires visible job history.');
  }

  return {
    firstName,
    lastName,
    email: data.basics.email.trim(),
    phone: data.basics.phone.trim(),
    city,
    stateOrRegion,
    country,
    rawLocation: data.basics.location.trim(),
    websites,
    experience,
    education,
    skills,
    languages: data.languages.map((l) => ({
      name: l.name.trim(),
      proficiency: l.proficiency.trim(),
    })),
    certifications: data.certifications.map((c) => ({
      name: c.name.trim(),
      issuer: c.issuer.trim(),
      date: c.date.trim(),
    })),
    warnings,
  };
}

/** Deterministic keyword extractor & matcher against a pasted Workday job description */
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'will', 'your', 'about',
  'into', 'more', 'other', 'such', 'when', 'where', 'which', 'while', 'both', 'each',
  'must', 'should', 'could', 'would', 'their', 'there', 'they', 'them', 'been', 'being',
  'were', 'was', 'are', 'but', 'not', 'you', 'our', 'all', 'any', 'can', 'has', 'had',
  'who', 'may', 'also', 'than', 'then', 'over', 'under', 'within', 'across', 'including',
  'experience', 'years', 'year', 'work', 'working', 'team', 'teams', 'role', 'position',
  'company', 'ability', 'strong', 'skills', 'required', 'preferred', 'plus', 'using',
  'build', 'building', 'support', 'develop', 'developing', 'help', 'make', 'ensure',
  'high', 'good', 'great', 'best', 'new', 'well', 'level', 'part', 'time', 'full',
  'join', 'looking', 'seeking', 'candidate', 'qualifications', 'responsibilities',
  'requirements', 'benefits', 'salary', 'equal', 'opportunity', 'employer', 'job',
  'apply', 'application', 'description', 'summary', 'knowledge', 'understanding',
  'bachelor', 'degree', 'related', 'field', 'equivalent', 'minimum', 'bonus', 'remote',
  'hybrid', 'onsite', 'location', 'based', 'per', 'etc', 'like', 'need', 'needs',
]);

const KNOWN_MULTI_TERMS = [
  'rest api', 'rest apis', 'graphql', 'machine learning', 'data science', 'data analysis',
  'ci/cd', 'node.js', 'next.js', 'react.js', 'vue.js', 'tailwind css', 'google cloud',
  'project management', 'product management', 'agile', 'scrum', 'kanban', 'design systems',
  'unit testing', 'automated testing', 'cross-functional', 'stakeholder management',
  'distributed systems', 'cloud architecture', 'system design', 'microservices',
  'customer success', 'business intelligence', 'power bi', 'financial modeling',
  'supply chain', 'full-stack', 'front-end', 'back-end', 'devsecops', 'site reliability',
  'data pipelines', 'etl', 'natural language', 'generative ai', 'computer vision',
  'spring boot', 'ruby on rails', 'microsoft office', 'excel', 'salesforce', 'workday',
  'sap', 'oracle', 'tableau', 'snowflake', 'databricks', 'kubernetes', 'terraform',
  'github actions', 'gitlab ci', 'postgresql', 'mysql', 'mongodb', 'dynamodb', 'redis',
  'elasticsearch', 'kafka', 'rabbitmq', 'typescript', 'javascript', 'python', 'golang',
  'java', 'c++', 'c#', 'rust', 'swift', 'kotlin', 'scala', 'php', 'ruby', 'html5', 'css3',
  'aws', 'azure', 'gcp', 'docker', 'linux', 'git', 'jira', 'figma', 'playwright', 'cypress',
  'jest', 'pytest', 'pandas', 'numpy', 'pytorch', 'tensorflow', 'fastapi', 'django', 'flask',
  'express', 'react', 'angular', 'vue', 'svelte', 'sql', 'nosql', 'graphql', 'oauth', 'sso',
  'hipaa', 'soc2', 'gdpr', 'seo', 'b2b', 'saas', 'kpi', 'okr', 'roi',
];

export function matchWorkdayJobDescription(
  jobDescription: string,
  data: ResumeData,
  layout: ResumeLayoutState
): KeywordMatchResult {
  const jdLower = String(jobDescription || '').toLowerCase();
  if (!jdLower.trim()) {
    return { totalKeywords: 0, matched: [], missing: [], matchPercent: 0 };
  }

  const resumeLower = getFullResumeText(data, layout).toLowerCase();
  const candidates = new Set<string>();

  // 1. Check curated multi-word & technical terms
  for (const term of KNOWN_MULTI_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9+#/])${escaped}(?:$|[^a-z0-9+#/])`, 'i');
    if (re.test(jdLower)) {
      candidates.add(term);
    }
  }

  // 2. Capture capitalized acronyms/tools in original JD (e.g., CRM, ERP, API, SOC, GDPR)
  const acronymMatches = jobDescription.match(/\b[A-Z][A-Z0-9+/.-]{1,10}\b/g) || [];
  for (const ac of acronymMatches) {
    const lower = ac.toLowerCase();
    if (!STOP_WORDS.has(lower) && !/^(AND|THE|FOR|NOT|WITH|ALL|ARE|BUT|YOU|OUR|EOF|TBD|USD|EUR|GBP|USA|INC|LLC)$/.test(ac)) {
      candidates.add(lower);
    }
  }

  // 3. Frequent meaningful unigrams from JD if we have few hits
  if (candidates.size < 14) {
    const freq = new Map<string, number>();
    const tokens = jdLower.match(/[a-z][a-z0-9+#.-]{2,24}/g) || [];
    for (const tok of tokens) {
      if (STOP_WORDS.has(tok) || /^\d+$/.test(tok)) continue;
      freq.set(tok, (freq.get(tok) || 0) + 1);
    }
    const top = Array.from(freq.entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 18);
    for (const [tok] of top) candidates.add(tok);
  }

  const formatDisplay = (term: string) => {
    const upperMap: Record<string, string> = {
      aws: 'AWS', gcp: 'GCP', sql: 'SQL', nosql: 'NoSQL', css3: 'CSS3', html5: 'HTML5',
      'ci/cd': 'CI/CD', 'rest api': 'REST API', 'rest apis': 'REST APIs', saas: 'SaaS',
      b2b: 'B2B', seo: 'SEO', kpi: 'KPI', okr: 'OKR', roi: 'ROI', etl: 'ETL',
      sap: 'SAP', crm: 'CRM', erp: 'ERP', sso: 'SSO', oauth: 'OAuth', soc2: 'SOC 2',
      gdpr: 'GDPR', hipaa: 'HIPAA', 'power bi': 'Power BI', 'node.js': 'Node.js',
      'next.js': 'Next.js', 'react.js': 'React.js', 'vue.js': 'Vue.js',
      graphql: 'GraphQL', typescript: 'TypeScript', javascript: 'JavaScript',
      postgresql: 'PostgreSQL', mysql: 'MySQL', mongodb: 'MongoDB',
      dynamodb: 'DynamoDB', github: 'GitHub', 'github actions': 'GitHub Actions',
    };
    if (upperMap[term]) return upperMap[term];
    if (term.length <= 3 && !/[aeiou]/.test(term)) return term.toUpperCase();
    return term.replace(/\b\w/g, (ch) => ch.toUpperCase());
  };

  const ordered = Array.from(candidates).slice(0, 32);
  const matched: string[] = [];
  const missing: string[] = [];

  for (const term of ordered) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9+#/])${escaped}(?:$|[^a-z0-9+#/])`, 'i');
    if (re.test(resumeLower)) {
      matched.push(formatDisplay(term));
    } else {
      missing.push(formatDisplay(term));
    }
  }

  const totalKeywords = matched.length + missing.length;
  const matchPercent = totalKeywords === 0 ? 0 : Math.round((matched.length / totalKeywords) * 100);
  return { totalKeywords, matched, missing, matchPercent };
}

/** Workday-clean Plain Text export (zero decoration, exact field order) */
export function exportWorkdayPlainText(
  data: ResumeData,
  layout: ResumeLayoutState
): string {
  const lines: string[] = [];
  const sections = getLinearVisibleSections(data, layout);

  if (data.basics.fullName.trim()) lines.push(cleanAscii(data.basics.fullName).toUpperCase());
  if (data.basics.jobTitle.trim()) lines.push(cleanAscii(data.basics.jobTitle));

  const customLinks = Array.isArray(data.basics.links) ? data.basics.links : [];
  const contact = [
    data.basics.email,
    data.basics.phone,
    data.basics.location,
    data.basics.linkedin,
    data.basics.github,
    data.basics.website,
    ...customLinks.map((l) => l.url),
  ]
    .map(cleanAscii)
    .filter(Boolean)
    .join(' | ');
  if (contact) lines.push(contact);
  lines.push('');

  for (const secId of sections) {
    lines.push(cleanAscii(getSectionTitle(data, secId)).toUpperCase());
    if (secId === 'summary') {
      lines.push(cleanAscii(data.basics.summary));
    } else if (secId === 'experience') {
      for (const e of data.experience) {
        lines.push(cleanAscii(e.role));
        const from = normalizeDateForWorkday(e.startDate, '01');
        const to = e.current ? 'Present' : normalizeDateForWorkday(e.endDate, '12');
        const meta = [e.company, e.location, [from, to].filter(Boolean).join(' - ')]
          .map(cleanAscii)
          .filter(Boolean)
          .join(' | ');
        if (meta) lines.push(meta);
        for (const b of e.bullets) {
          if (b.trim()) lines.push(`- ${cleanAscii(b)}`);
        }
        lines.push('');
      }
    } else if (secId === 'education') {
      for (const ed of data.education) {
        lines.push(cleanAscii(ed.degree));
        const from = normalizeDateForWorkday(ed.startDate, '09');
        const to = normalizeDateForWorkday(ed.endDate, '05');
        const meta = [ed.school, ed.location, [from, to].filter(Boolean).join(' - ')]
          .map(cleanAscii)
          .filter(Boolean)
          .join(' | ');
        if (meta) lines.push(meta);
        if (ed.gpa.trim()) lines.push(`GPA: ${cleanAscii(ed.gpa)}`);
        if (ed.details.trim()) lines.push(cleanAscii(ed.details));
        lines.push('');
      }
    } else if (secId === 'skills') {
      for (const g of data.skills) {
        const items = g.items.map(cleanAscii).filter(Boolean).join(', ');
        if (items) {
          lines.push(g.category.trim() ? `${cleanAscii(g.category)}: ${items}` : items);
        }
      }
    } else if (secId === 'projects') {
      for (const p of data.projects) {
        lines.push([p.name, p.role, p.dates].map(cleanAscii).filter(Boolean).join(' | '));
        if (p.link.trim()) lines.push(cleanAscii(p.link));
        if (p.description.trim()) lines.push(cleanAscii(p.description));
        for (const b of p.bullets) {
          if (b.trim()) lines.push(`- ${cleanAscii(b)}`);
        }
        lines.push('');
      }
    } else if (secId === 'certifications') {
      for (const c of data.certifications) {
        lines.push(
          [c.name, c.issuer, c.date, c.credentialId ? `ID: ${c.credentialId}` : '']
            .map(cleanAscii)
            .filter(Boolean)
            .join(' | ')
        );
      }
    } else if (secId === 'languages') {
      for (const l of data.languages) {
        lines.push(`${cleanAscii(l.name)}: ${cleanAscii(l.proficiency)}`);
      }
    } else if (secId === 'awards') {
      for (const a of data.awards) {
        lines.push([a.title, a.issuer, a.date].map(cleanAscii).filter(Boolean).join(' | '));
        if (a.description.trim()) lines.push(cleanAscii(a.description));
      }
    } else if (secId.startsWith('custom_')) {
      const custom = data.customSections.find((s) => s.id === secId);
      if (custom) {
        for (const it of custom.items) {
          lines.push([it.title, it.subtitle, it.date].map(cleanAscii).filter(Boolean).join(' | '));
          if (it.details.trim()) lines.push(cleanAscii(it.details));
        }
      }
    }
    lines.push('');
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function addUriAnnotation(
  pdf: PDFDocument,
  page: PDFPage,
  x: number,
  y: number,
  w: number,
  h: number,
  uri: string
) {
  const safe = normalizeSafeHref(uri, 'url');
  if (!safe || w <= 0 || h <= 0) return;
  const annot = pdf.context.obj({
    Type: 'Annot',
    Subtype: 'Link',
    Rect: [x, y, x + w, y + h],
    Border: [0, 0, 0],
    A: {
      Type: 'Action',
      S: 'URI',
      URI: PDFString.of(safe),
    },
  });
  const ref = pdf.context.register(annot);
  const existing = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (existing) existing.push(ref);
  else page.node.set(PDFName.of('Annots'), pdf.context.obj([ref]));
}

function wrapPdfLines(text: string, font: PDFFont, size: number, maxW: number): string[] {
  const safe = cleanAscii(text);
  if (!safe) return [];
  const words = safe.split(' ');
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    const cand = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(cand, size) <= maxW) {
      line = cand;
    } else {
      if (line) out.push(line);
      line = w;
    }
  }
  if (line) out.push(line);
  return out;
}

/**
 * Generates a strict Workday.com-compatible PDF:
 * - Single-column top-to-bottom text stream ONLY
 * - Zero tables, zero images/photos, zero icons, zero decorative bars
 * - Standard PDF Helvetica or Times font (100% selectable text)
 * - Contact info in main body (never PDF margin headers/footers)
 * - Clean `Job Title` / `Company | Location | MM/YYYY - MM/YYYY` parsing layout
 */
export async function exportWorkdayPdf(
  data: ResumeData,
  layout: ResumeLayoutState,
  style: ResumeStyleOptions
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${cleanAscii(data.basics.fullName || 'Resume')} - Resume`);
  pdf.setAuthor(cleanAscii(data.basics.fullName || 'Candidate'));
  pdf.setSubject(cleanAscii(data.basics.jobTitle || 'Resume'));
  pdf.setKeywords(
    data.skills
      .flatMap((g) => g.items)
      .map(cleanAscii)
      .filter(Boolean)
      .slice(0, 40)
  );
  pdf.setCreator('Workday-Compatible Resume Builder');

  const useSerif = style.fontKey === 'georgia' || style.fontKey === 'lora' || style.fontKey === 'source-serif' || style.fontKey === 'merriweather';
  const regularFont = await pdf.embedFont(useSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica);
  const boldFont = await pdf.embedFont(useSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold);

  const pageW = style.paperSize === 'a4' ? 595.28 : 612;
  const pageH = style.paperSize === 'a4' ? 841.89 : 792;
  const margin = 46;
  const maxW = pageW - margin * 2;
  const bodySize = 9.8;
  const lineH = 13.6;

  const ink = rgb(0.08, 0.1, 0.14);
  const muted = rgb(0.28, 0.32, 0.38);
  const rule = rgb(0.62, 0.66, 0.72);

  let page = pdf.addPage([pageW, pageH]);
  let y = pageH - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdf.addPage([pageW, pageH]);
      y = pageH - margin;
    }
  };

  const drawTextLines = (
    text: string,
    font: PDFFont,
    size: number,
    color: ReturnType<typeof rgb>,
    indent = 0,
    spacing = lineH
  ) => {
    const lines = wrapPdfLines(text, font, size, maxW - indent);
    for (const ln of lines) {
      ensureSpace(spacing);
      page.drawText(ln, { x: margin + indent, y, size, font, color });
      y -= spacing;
    }
  };

  // --- Header (plain main-body text) ---
  const nameText = cleanAscii(data.basics.fullName || 'Your Name');
  ensureSpace(24);
  page.drawText(nameText, { x: margin, y, size: 18, font: boldFont, color: ink });
  y -= 17;

  if (data.basics.jobTitle.trim()) {
    drawTextLines(data.basics.jobTitle, regularFont, 10.5, muted, 0, 14);
  }

  const customLinks = Array.isArray(data.basics.links) ? data.basics.links : [];
  const contactItems: Array<{ text: string; href: string | null }> = [
    { text: cleanAscii(data.basics.email), href: normalizeSafeHref(data.basics.email, 'email') },
    { text: cleanAscii(data.basics.phone), href: normalizeSafeHref(data.basics.phone, 'phone') },
    { text: cleanAscii(data.basics.location), href: null },
    { text: cleanAscii(formatLinkLabel(data.basics.linkedin)), href: normalizeSafeHref(data.basics.linkedin, 'url') },
    { text: cleanAscii(formatLinkLabel(data.basics.github)), href: normalizeSafeHref(data.basics.github, 'url') },
    { text: cleanAscii(formatLinkLabel(data.basics.website)), href: normalizeSafeHref(data.basics.website, 'url') },
    ...customLinks
      .filter((l) => l.url?.trim())
      .map((l) => ({
        text: cleanAscii(formatLinkLabel(l.url)),
        href: normalizeSafeHref(l.url, 'url'),
      })),
  ].filter((item) => item.text);

  const sep = ' | ';
  const sepW = regularFont.widthOfTextAtSize(sep, 9);
  let cx = margin;
  const contactSize = 9;
  contactItems.forEach((item, idx) => {
    const w = regularFont.widthOfTextAtSize(item.text, contactSize);
    const need = idx > 0 ? sepW + w : w;
    if (cx > margin && cx + need > pageW - margin) {
      y -= 12.5;
      cx = margin;
    } else if (idx > 0) {
      page.drawText(sep, { x: cx, y, size: contactSize, font: regularFont, color: muted });
      cx += sepW;
    }
    page.drawText(item.text, { x: cx, y, size: contactSize, font: regularFont, color: muted });
    if (item.href) {
      addUriAnnotation(pdf, page, cx, y - 2, w, contactSize + 3, item.href);
    }
    cx += w;
  });
  y -= 10;
  page.drawLine({ start: { x: margin, y }, end: { x: pageW - margin, y }, thickness: 0.9, color: ink });
  y -= 16;

  // --- Sections in strict single-column linear reading order ---
  const sections = getLinearVisibleSections(data, layout);
  for (const secId of sections) {
    ensureSpace(34);
    const heading = cleanAscii(getSectionTitle(data, secId)).toUpperCase();
    page.drawText(heading, { x: margin, y, size: 10.5, font: boldFont, color: ink });
    y -= 4;
    page.drawLine({ start: { x: margin, y }, end: { x: pageW - margin, y }, thickness: 0.6, color: rule });
    y -= 12;

    if (secId === 'summary') {
      drawTextLines(data.basics.summary, regularFont, bodySize, ink);
    } else if (secId === 'experience') {
      for (const e of data.experience) {
        ensureSpace(32);
        const from = normalizeDateForWorkday(e.startDate, '01');
        const to = e.current ? 'Present' : normalizeDateForWorkday(e.endDate, '12');
        const dates = [from, to].filter(Boolean).join(' - ');

        drawTextLines(e.role, boldFont, 10.2, ink, 0, 13);
        const meta = [e.company, e.location, dates].map(cleanAscii).filter(Boolean).join(' | ');
        if (meta) drawTextLines(meta, regularFont, 9.4, muted, 0, 13);

        for (const b of e.bullets) {
          if (!b.trim()) continue;
          const bLines = wrapPdfLines(b, regularFont, bodySize, maxW - 12);
          bLines.forEach((ln, li) => {
            ensureSpace(lineH);
            if (li === 0) {
              page.drawText('-', { x: margin + 2, y, size: bodySize, font: boldFont, color: ink });
            }
            page.drawText(ln, { x: margin + 12, y, size: bodySize, font: regularFont, color: ink });
            y -= lineH;
          });
        }
        y -= 5;
      }
    } else if (secId === 'education') {
      for (const ed of data.education) {
        ensureSpace(26);
        const from = normalizeDateForWorkday(ed.startDate, '09');
        const to = normalizeDateForWorkday(ed.endDate, '05');
        const dates = [from, to].filter(Boolean).join(' - ');
        drawTextLines(ed.degree, boldFont, 10, ink, 0, 13);
        const meta = [ed.school, ed.location, dates, ed.gpa ? `GPA: ${ed.gpa}` : '']
          .map(cleanAscii)
          .filter(Boolean)
          .join(' | ');
        if (meta) drawTextLines(meta, regularFont, 9.4, muted, 0, 13);
        if (ed.details.trim()) drawTextLines(ed.details, regularFont, 9.3, ink, 0, 12.8);
        y -= 4;
      }
    } else if (secId === 'skills') {
      for (const g of data.skills) {
        const items = g.items.map(cleanAscii).filter(Boolean).join(', ');
        if (!items) continue;
        const line = g.category.trim() ? `${cleanAscii(g.category)}: ${items}` : items;
        drawTextLines(line, regularFont, bodySize, ink, 0, 13.2);
      }
    } else if (secId === 'projects') {
      for (const p of data.projects) {
        ensureSpace(24);
        const head = [p.name, p.role, p.dates].map(cleanAscii).filter(Boolean).join(' | ');
        drawTextLines(head, boldFont, 9.8, ink, 0, 13);
        if (p.link.trim()) {
          const linkText = cleanAscii(formatLinkLabel(p.link));
          const linkY = y;
          drawTextLines(linkText, regularFont, 9, muted, 0, 12);
          const href = normalizeSafeHref(p.link, 'url');
          if (href) {
            addUriAnnotation(pdf, page, margin, linkY - 2, Math.min(maxW, regularFont.widthOfTextAtSize(linkText, 9)), 11, href);
          }
        }
        if (p.description.trim()) drawTextLines(p.description, regularFont, bodySize, ink, 0, 13);
        for (const b of p.bullets) {
          if (!b.trim()) continue;
          const bLines = wrapPdfLines(b, regularFont, bodySize, maxW - 12);
          bLines.forEach((ln, li) => {
            ensureSpace(lineH);
            if (li === 0) page.drawText('-', { x: margin + 2, y, size: bodySize, font: boldFont, color: ink });
            page.drawText(ln, { x: margin + 12, y, size: bodySize, font: regularFont, color: ink });
            y -= lineH;
          });
        }
        y -= 4;
      }
    } else if (secId === 'certifications') {
      for (const c of data.certifications) {
        const line = [c.name, c.issuer, c.date, c.credentialId ? `ID: ${c.credentialId}` : '']
          .map(cleanAscii)
          .filter(Boolean)
          .join(' | ');
        drawTextLines(line, regularFont, bodySize, ink, 0, 13);
      }
    } else if (secId === 'languages') {
      for (const l of data.languages) {
        drawTextLines(`${cleanAscii(l.name)}: ${cleanAscii(l.proficiency)}`, regularFont, bodySize, ink, 0, 13);
      }
    } else if (secId === 'awards') {
      for (const a of data.awards) {
        const line = [a.title, a.issuer, a.date].map(cleanAscii).filter(Boolean).join(' | ');
        drawTextLines(line, boldFont, 9.5, ink, 0, 12.8);
        if (a.description.trim()) drawTextLines(a.description, regularFont, 9.2, muted, 0, 12.6);
      }
    } else if (secId.startsWith('custom_')) {
      const custom = data.customSections.find((s) => s.id === secId);
      if (custom) {
        for (const it of custom.items) {
          const line = [it.title, it.subtitle, it.date].map(cleanAscii).filter(Boolean).join(' | ');
          drawTextLines(line, boldFont, 9.5, ink, 0, 12.8);
          if (it.details.trim()) drawTextLines(it.details, regularFont, 9.2, ink, 0, 12.6);
        }
      }
    }

    y -= 9;
  }

  return pdf.save();
}

/**
 * Generates a strict Workday.com-compatible Word (.docx):
 * - ZERO tables, ZERO images, ZERO textboxes, ZERO margin headers/footers
 * - Native Heading 1 / Title / Bullet styles for reliable Word XML extraction
 */
export async function exportWorkdayDocx(
  data: ResumeData,
  layout: ResumeLayoutState,
  style: ResumeStyleOptions
): Promise<Blob> {
  const fontName =
    style.fontKey === 'georgia' || style.fontKey === 'lora' || style.fontKey === 'source-serif' || style.fontKey === 'merriweather'
      ? 'Georgia'
      : 'Arial';

  const children: Paragraph[] = [];

  children.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.LEFT,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: cleanAscii(data.basics.fullName || 'Your Name'),
          bold: true,
          size: 36,
          font: fontName,
          color: '111827',
        }),
      ],
    })
  );

  if (data.basics.jobTitle.trim()) {
    children.push(
      new Paragraph({
        spacing: { after: 40 },
        children: [
          new TextRun({
            text: cleanAscii(data.basics.jobTitle),
            size: 21,
            font: fontName,
            color: '374151',
          }),
        ],
      })
    );
  }

  const customLinks = Array.isArray(data.basics.links) ? data.basics.links : [];
  const contacts: Array<{ label: string; href: string | null }> = [
    { label: cleanAscii(data.basics.email), href: normalizeSafeHref(data.basics.email, 'email') },
    { label: cleanAscii(data.basics.phone), href: normalizeSafeHref(data.basics.phone, 'phone') },
    { label: cleanAscii(data.basics.location), href: null },
    { label: cleanAscii(formatLinkLabel(data.basics.linkedin)), href: normalizeSafeHref(data.basics.linkedin, 'url') },
    { label: cleanAscii(formatLinkLabel(data.basics.github)), href: normalizeSafeHref(data.basics.github, 'url') },
    { label: cleanAscii(formatLinkLabel(data.basics.website)), href: normalizeSafeHref(data.basics.website, 'url') },
    ...customLinks
      .filter((l) => l.url?.trim())
      .map((l) => ({
        label: cleanAscii(formatLinkLabel(l.url)),
        href: normalizeSafeHref(l.url, 'url'),
      })),
  ].filter((c) => c.label);

  const contactRuns: Array<TextRun | ExternalHyperlink> = [];
  contacts.forEach((item, idx) => {
    if (idx > 0) {
      contactRuns.push(new TextRun({ text: ' | ', size: 18, font: fontName, color: '4B5563' }));
    }
    if (item.href) {
      contactRuns.push(
        new ExternalHyperlink({
          link: item.href,
          children: [
            new TextRun({
              text: item.label,
              size: 18,
              font: fontName,
              color: '111827',
            }),
          ],
        })
      );
    } else {
      contactRuns.push(new TextRun({ text: item.label, size: 18, font: fontName, color: '374151' }));
    }
  });

  children.push(
    new Paragraph({
      spacing: { after: 160 },
      border: {
        bottom: { color: '111827', size: 8, style: BorderStyle.SINGLE, space: 4 },
      },
      children: contactRuns,
    })
  );

  const sections = getLinearVisibleSections(data, layout);
  for (const secId of sections) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 180, after: 80 },
        border: {
          bottom: { color: '9CA3AF', size: 4, style: BorderStyle.SINGLE, space: 2 },
        },
        children: [
          new TextRun({
            text: cleanAscii(getSectionTitle(data, secId)).toUpperCase(),
            bold: true,
            size: 21,
            font: fontName,
            color: '111827',
          }),
        ],
      })
    );

    if (secId === 'summary') {
      children.push(
        new Paragraph({
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: cleanAscii(data.basics.summary),
              size: 20,
              font: fontName,
              color: '1F2937',
            }),
          ],
        })
      );
    } else if (secId === 'experience') {
      for (const e of data.experience) {
        const from = normalizeDateForWorkday(e.startDate, '01');
        const to = e.current ? 'Present' : normalizeDateForWorkday(e.endDate, '12');
        const dates = [from, to].filter(Boolean).join(' - ');
        children.push(
          new Paragraph({
            spacing: { before: 90, after: 15 },
            children: [
              new TextRun({
                text: cleanAscii(e.role),
                bold: true,
                size: 20,
                font: fontName,
                color: '111827',
              }),
            ],
          })
        );
        const meta = [e.company, e.location, dates].map(cleanAscii).filter(Boolean).join(' | ');
        if (meta) {
          children.push(
            new Paragraph({
              spacing: { after: 40 },
              children: [
                new TextRun({
                  text: meta,
                  size: 19,
                  font: fontName,
                  color: '4B5563',
                }),
              ],
            })
          );
        }
        for (const b of e.bullets) {
          if (!b.trim()) continue;
          children.push(
            new Paragraph({
              spacing: { after: 30 },
              bullet: { level: 0 },
              children: [
                new TextRun({
                  text: cleanAscii(b),
                  size: 19,
                  font: fontName,
                  color: '1F2937',
                }),
              ],
            })
          );
        }
      }
    } else if (secId === 'education') {
      for (const ed of data.education) {
        const from = normalizeDateForWorkday(ed.startDate, '09');
        const to = normalizeDateForWorkday(ed.endDate, '05');
        const dates = [from, to].filter(Boolean).join(' - ');
        children.push(
          new Paragraph({
            spacing: { before: 70, after: 15 },
            children: [
              new TextRun({
                text: cleanAscii(ed.degree),
                bold: true,
                size: 20,
                font: fontName,
                color: '111827',
              }),
            ],
          })
        );
        const meta = [ed.school, ed.location, dates, ed.gpa ? `GPA: ${ed.gpa}` : '']
          .map(cleanAscii)
          .filter(Boolean)
          .join(' | ');
        if (meta) {
          children.push(
            new Paragraph({
              spacing: { after: 30 },
              children: [
                new TextRun({ text: meta, size: 19, font: fontName, color: '4B5563' }),
              ],
            })
          );
        }
        if (ed.details.trim()) {
          children.push(
            new Paragraph({
              spacing: { after: 40 },
              children: [
                new TextRun({ text: cleanAscii(ed.details), size: 19, font: fontName, color: '1F2937' }),
              ],
            })
          );
        }
      }
    } else if (secId === 'skills') {
      for (const g of data.skills) {
        const items = g.items.map(cleanAscii).filter(Boolean).join(', ');
        if (!items) continue;
        children.push(
          new Paragraph({
            spacing: { after: 40 },
            children: [
              ...(g.category.trim()
                ? [new TextRun({ text: `${cleanAscii(g.category)}: `, bold: true, size: 19, font: fontName, color: '111827' })]
                : []),
              new TextRun({ text: items, size: 19, font: fontName, color: '1F2937' }),
            ],
          })
        );
      }
    } else if (secId === 'projects') {
      for (const p of data.projects) {
        children.push(
          new Paragraph({
            spacing: { before: 70, after: 15 },
            children: [
              new TextRun({
                text: [p.name, p.role, p.dates].map(cleanAscii).filter(Boolean).join(' | '),
                bold: true,
                size: 19,
                font: fontName,
                color: '111827',
              }),
            ],
          })
        );
        if (p.link.trim()) {
          const href = normalizeSafeHref(p.link, 'url');
          children.push(
            new Paragraph({
              spacing: { after: 20 },
              children: [
                href
                  ? new ExternalHyperlink({
                      link: href,
                      children: [
                        new TextRun({ text: cleanAscii(formatLinkLabel(p.link)), size: 18, font: fontName, color: '111827' }),
                      ],
                    })
                  : new TextRun({ text: cleanAscii(p.link), size: 18, font: fontName, color: '4B5563' }),
              ],
            })
          );
        }
        if (p.description.trim()) {
          children.push(
            new Paragraph({
              spacing: { after: 30 },
              children: [
                new TextRun({ text: cleanAscii(p.description), size: 19, font: fontName, color: '1F2937' }),
              ],
            })
          );
        }
        for (const b of p.bullets) {
          if (!b.trim()) continue;
          children.push(
            new Paragraph({
              bullet: { level: 0 },
              spacing: { after: 25 },
              children: [new TextRun({ text: cleanAscii(b), size: 19, font: fontName, color: '1F2937' })],
            })
          );
        }
      }
    } else if (secId === 'certifications') {
      for (const c of data.certifications) {
        children.push(
          new Paragraph({
            spacing: { after: 35 },
            children: [
              new TextRun({
                text: [c.name, c.issuer, c.date, c.credentialId ? `ID: ${c.credentialId}` : '']
                  .map(cleanAscii)
                  .filter(Boolean)
                  .join(' | '),
                size: 19,
                font: fontName,
                color: '1F2937',
              }),
            ],
          })
        );
      }
    } else if (secId === 'languages') {
      for (const l of data.languages) {
        children.push(
          new Paragraph({
            spacing: { after: 30 },
            children: [
              new TextRun({
                text: `${cleanAscii(l.name)}: ${cleanAscii(l.proficiency)}`,
                size: 19,
                font: fontName,
                color: '1F2937',
              }),
            ],
          })
        );
      }
    } else if (secId === 'awards') {
      for (const a of data.awards) {
        children.push(
          new Paragraph({
            spacing: { after: 35 },
            children: [
              new TextRun({
                text: [a.title, a.issuer, a.date].map(cleanAscii).filter(Boolean).join(' | '),
                bold: true,
                size: 19,
                font: fontName,
                color: '111827',
              }),
              ...(a.description.trim()
                ? [new TextRun({ text: ` - ${cleanAscii(a.description)}`, size: 19, font: fontName, color: '374151' })]
                : []),
            ],
          })
        );
      }
    } else if (secId.startsWith('custom_')) {
      const custom = data.customSections.find((s) => s.id === secId);
      if (custom) {
        for (const it of custom.items) {
          children.push(
            new Paragraph({
              spacing: { after: 35 },
              children: [
                new TextRun({
                  text: [it.title, it.subtitle, it.date].map(cleanAscii).filter(Boolean).join(' | '),
                  bold: true,
                  size: 19,
                  font: fontName,
                  color: '111827',
                }),
                ...(it.details.trim()
                  ? [new TextRun({ text: ` - ${cleanAscii(it.details)}`, size: 19, font: fontName, color: '374151' })]
                  : []),
              ],
            })
          );
        }
      }
    }
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, right: 720, bottom: 720, left: 720 },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}
