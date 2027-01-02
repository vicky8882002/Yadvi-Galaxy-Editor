export type ResumeCoreSectionId =
  | 'summary'
  | 'experience'
  | 'education'
  | 'skills'
  | 'projects'
  | 'certifications'
  | 'languages'
  | 'awards';

export type ResumeSectionId = ResumeCoreSectionId | `custom_${string}`;

export interface ResumeLinkItem {
  id: string;
  label: string;
  url: string;
}

export interface ResumeBasics {
  fullName: string;
  jobTitle: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  linkedin: string;
  github: string;
  links?: ResumeLinkItem[];
  summary: string;
  photoDataUrl: string;
}

export interface ResumeExperienceItem {
  id: string;
  role: string;
  company: string;
  companyUrl?: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  bullets: string[];
}

export interface ResumeEducationItem {
  id: string;
  degree: string;
  school: string;
  location: string;
  startDate: string;
  endDate: string;
  gpa: string;
  details: string;
}

export interface ResumeSkillGroup {
  id: string;
  category: string;
  items: string[];
  level: number; // 1-5 (used by bar/dot displays)
}

export interface ResumeProjectItem {
  id: string;
  name: string;
  role: string;
  link: string;
  dates: string;
  description: string;
  bullets: string[];
}

export interface ResumeCertificationItem {
  id: string;
  name: string;
  issuer: string;
  date: string;
  credentialId: string;
  credentialUrl?: string;
}

export interface ResumeLanguageItem {
  id: string;
  name: string;
  proficiency: string;
  level: number; // 1-5
}

export interface ResumeAwardItem {
  id: string;
  title: string;
  issuer: string;
  date: string;
  description: string;
}

export interface ResumeCustomItem {
  id: string;
  title: string;
  subtitle: string;
  date: string;
  details: string;
}

export interface ResumeCustomSection {
  id: `custom_${string}`;
  title: string;
  items: ResumeCustomItem[];
}

export type ResumeQrCodeType =
  | 'disabled'
  | 'vcard'
  | 'website'
  | 'social'
  | 'phone'
  | 'whatsapp'
  | 'email'
  | 'text';

export interface ResumeQrConfig {
  type: ResumeQrCodeType;
  value?: string;
  label?: string;
  sizePx?: number;
}

export interface ResumeData {
  basics: ResumeBasics;
  sectionTitles: Record<ResumeCoreSectionId, string>;
  experience: ResumeExperienceItem[];
  education: ResumeEducationItem[];
  skills: ResumeSkillGroup[];
  projects: ResumeProjectItem[];
  certifications: ResumeCertificationItem[];
  languages: ResumeLanguageItem[];
  awards: ResumeAwardItem[];
  customSections: ResumeCustomSection[];
  qrCode?: ResumeQrConfig;
}

export interface ResumeLayoutState {
  mainOrder: ResumeSectionId[];
  sidebarOrder: ResumeSectionId[];
  hiddenSections: ResumeSectionId[];
}

export type ResumeFormatCategory =
  | 'Classic'
  | 'Modern'
  | 'Executive'
  | 'Technical'
  | 'Left Sidebar'
  | 'Right Sidebar'
  | 'Minimal'
  | 'Creative'
  | 'Academic'
  | 'Compact'
  | 'Photo-First'
  | 'Two-Tone'
  | 'Bold Banner'
  | 'Editorial'
  | 'Infographic'
  | 'Student'
  | 'Healthcare'
  | 'Finance'
  | 'Sales'
  | 'Design';

export type ResumePhotoShape =
  | 'circle'
  | 'rounded'
  | 'square'
  | 'portrait'
  | 'oval'
  | 'hexagon'
  | 'arch'
  | 'framed';

export type ResumePhotoPosition =
  | 'header-left'
  | 'header-right'
  | 'sidebar-top'
  | 'center';

export type ResumeLayoutType =
  | 'single'
  | 'sidebar-left'
  | 'sidebar-right'
  | 'split-header'
  | 'timeline'
  | 'bento'
  | 'diagonal-left'
  | 'diagonal-header'
  | 'magazine'
  | 'cards'
  | 'monogram'
  | 'vertical-name'
  | 'ribbon-banner'
  | 'swiss-grid'
  | 'infographic'
  | 'two-band'
  | 'polaroid-frame'
  | 'double-sidebar'
  | 'bracket-header'
  | 'stepped-blocks'
  | 'date-left-column'
  | 'minimal-two-col'
  | 'sidebar-card-left'
  | 'color-block-top'
  | 'centered-split-bar'
  | 'boxed-grid'
  | 'arch-header'
  | 'sidebar-stripe-edge'
  | 'floating-header-card'
  | 'numbered-editorial'
  | 'newspaper-two-col'
  | 'corner-triangle'
  | 'pill-header-strip'
  | 'overlap-name-rail'
  | 'right-accent-card'
  | 'classic-academic'
  | 'top-photo-table'
  | 'hero-name-left-rail'
  | 'split-summary-ribbon'
  | 'navy-rail-split-band'
  | 'circled-badge-timeline'
  | 'timeline-dot-rail'
  | 'swiss-label-pills'
  | 'hatched-dark-sidebar'
  | 'navy-timeline-sidebar'
  | 'yellow-star-sidebar'
  | 'sky-ring-right-rail'
  | 'amber-corner-charcoal'
  | 'orange-radial-skills'
  | 'emerald-pixel-sidebar'
  | 'wave-starburst-header'
  | 'dark-pill-hero'
  | 'emerald-pill-sidebar'
  | 'pastel-blob-clean'
  | 'diamond-star-clean'
  | 'navy-diagonal-edge';

export type ResumeHeaderStyle =
  | 'left'
  | 'center'
  | 'split'
  | 'banner'
  | 'dark-header'
  | 'minimal-rule'
  | 'framed'
  | 'accent-top';

export type ResumeSectionTitleStyle =
  | 'underline'
  | 'caps-rule'
  | 'filled-bar'
  | 'clean-space'
  | 'double-rule'
  | 'accent-title'
  | 'boxed-label'
  | 'corner-brackets'
  | 'timeline-dot'
  | 'pill-badge'
  | 'ribbon'
  | 'numbered';

export type ResumeBulletStyle = 'disc' | 'dash' | 'square' | 'chevron';

export type ResumeSkillStyle = 'comma' | 'plain' | 'columns' | 'tags' | 'bars' | 'dots';

export type ResumeFontKey =
  | 'plus-jakarta'
  | 'dm-sans'
  | 'manrope'
  | 'georgia'
  | 'lora'
  | 'source-serif'
  | 'playfair'
  | 'merriweather'
  | 'ibm-mono'
  | 'helvetica';

export interface ResumeFormatSpec {
  id: string;
  index: number;
  name: string;
  archetypeTag?: string;
  category: ResumeFormatCategory;
  description: string;
  layoutType: ResumeLayoutType;
  sidebarWidthPct: number; // e.g. 31, 33, 35
  headerStyle: ResumeHeaderStyle;
  sectionStyle: ResumeSectionTitleStyle;
  bulletStyle: ResumeBulletStyle;
  skillStyle: ResumeSkillStyle;
  fontKey: ResumeFontKey;
  density: 'compact' | 'normal' | 'airy';
  primaryColor: string;
  secondaryColor: string;
  headerBg: string;
  headerText: string;
  sidebarBg: string;
  sidebarText: string;
  pageBg: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  accentTint: string;
  atsScore: number;
  defaultShowPhoto?: boolean;
  recommendedPhotoShape?: ResumePhotoShape;
  recommendedPhotoPosition?: ResumePhotoPosition;
}

export interface ResumeColorPalette {
  id: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  headerBg: string;
  headerText: string;
  sidebarBg: string;
  sidebarText: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  accentTint: string;
}

export interface ResumeStyleOptions {
  primaryColor: string;
  secondaryColor: string;
  headerBg: string;
  headerText: string;
  sidebarBg: string;
  sidebarText: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  accentTint: string;
  fontKey: ResumeFontKey;
  paperSize: 'a4' | 'letter';
  fontSizePt: number; // 8.5 - 11.5
  lineHeight: number; // 1.2 - 1.65
  marginMm: number; // 8 - 22
  sectionGapPx: number; // 10 - 28
  headerStyle: ResumeHeaderStyle;
  sectionStyle: ResumeSectionTitleStyle;
  bulletStyle: ResumeBulletStyle;
  skillStyle: ResumeSkillStyle;
  layoutType: ResumeLayoutType;
  sidebarWidthPct: number;
  showPhoto: boolean;
  photoShape?: ResumePhotoShape;
  photoPosition?: ResumePhotoPosition;
  photoSizePx?: number; // 56 - 128
  photoFocusY?: number; // 0 - 100 (object-position vertical %)
  showIcons: boolean;
  showDividers: boolean;
  underlineLinks?: boolean;
  headlineCase?: 'default' | 'uppercase' | 'title';
}

export interface ResumeDocumentSnapshot {
  data: ResumeData;
  layout: ResumeLayoutState;
  formatId: string;
  style: ResumeStyleOptions;
}

export interface AtsCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  weight: number;
}

export interface AtsReport {
  score: number;
  checks: AtsCheckItem[];
  wordCount: number;
  actionVerbCount: number;
  quantifiedBulletCount: number;
}
