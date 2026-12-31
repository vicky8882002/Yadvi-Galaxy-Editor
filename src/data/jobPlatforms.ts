export type JobPlatformRegion = 'global' | 'india' | 'ats' | 'regional';

export interface JobPlatformSpec {
  id: string;
  name: string;
  domain: string;
  region: JobPlatformRegion;
  regionLabel: string;
  parserType: string;
  tip: string;
  /** Which Workday/Universal ATS check IDs matter most for this site */
  priorityChecks: string[];
  featured?: boolean;
  formerly?: string;
}

export const JOB_PLATFORM_REGIONS: Array<{ id: 'all' | JobPlatformRegion; label: string }> = [
  { id: 'all', label: 'All Sites' },
  { id: 'india', label: 'India Portals' },
  { id: 'global', label: 'Global Job Boards' },
  { id: 'ats', label: 'Enterprise ATS' },
  { id: 'regional', label: 'UK, EU, APAC & MENA' },
];

export const JOB_PLATFORMS: JobPlatformSpec[] = [
  // --- INDIA JOB PORTALS ---
  {
    id: 'naukri',
    name: 'Naukri.com',
    domain: 'naukri.com',
    region: 'india',
    regionLabel: 'India',
    parserType: 'Resdex Parser',
    tip: 'Keep a clear headline, phone & email in the body, comma-separated skills, and standard section headings for Resdex recruiter search.',
    priorityChecks: ['contact-header', 'standard-headings', 'skills-density', 'workday-dates', 'single-column'],
    featured: true,
  },
  {
    id: 'foundit',
    name: 'Foundit',
    domain: 'foundit.in',
    region: 'india',
    regionLabel: 'India & APAC',
    parserType: 'Monster/Foundit Parser',
    formerly: 'Monster India',
    tip: 'Use a clean single-column DOCX or text-layer PDF without tables or floating boxes so experience dates and key skills extract accurately.',
    priorityChecks: ['single-column', 'no-icons-bars', 'standard-headings', 'company-location', 'skills-density'],
    featured: true,
  },
  {
    id: 'shine',
    name: 'Shine.com',
    domain: 'shine.com',
    region: 'india',
    regionLabel: 'India',
    parserType: 'Structured Text Parser',
    tip: 'Include exact job titles, company locations, contact phone/email at the top, and keyword-rich bullet points without decorative symbols.',
    priorityChecks: ['contact-header', 'company-location', 'plain-bullets', 'clean-characters', 'skills-density'],
    featured: true,
  },
  {
    id: 'timesjobs',
    name: 'TimesJobs',
    domain: 'timesjobs.com',
    region: 'india',
    regionLabel: 'India',
    parserType: 'Linear ATS Parser',
    tip: 'Avoid multi-column layouts and skill rating bars; list core technical and domain skills plainly in a dedicated Skills section.',
    priorityChecks: ['single-column', 'no-icons-bars', 'skills-density', 'safe-font'],
  },
  {
    id: 'instahyre',
    name: 'Instahyre',
    domain: 'instahyre.com',
    region: 'india',
    regionLabel: 'India Tech',
    parserType: 'Tech Skill Matcher',
    tip: 'Highlight measurable impact metrics and modern stack keywords across Work Experience and Skills for automated matching.',
    priorityChecks: ['skills-density', 'word-count', 'plain-bullets', 'workday-dates'],
  },
  {
    id: 'hirist',
    name: 'Hirist.tech',
    domain: 'hirist.tech',
    region: 'india',
    regionLabel: 'India Tech',
    parserType: 'Keyword Parser',
    tip: 'Pair clear role titles with crisp MM/YYYY employment timelines and concise bullet points.',
    priorityChecks: ['workday-dates', 'skills-density', 'clean-characters', 'single-column'],
  },
  {
    id: 'internshala',
    name: 'Internshala',
    domain: 'internshala.com',
    region: 'india',
    regionLabel: 'India',
    parserType: 'Profile Parser',
    tip: 'Keep Education, Projects, and Skills cleanly labeled so internships and fresh graduate applications stay easy to scan.',
    priorityChecks: ['standard-headings', 'contact-header', 'skills-density', 'word-count'],
  },
  {
    id: 'apna',
    name: 'Apna',
    domain: 'apna.co',
    region: 'india',
    regionLabel: 'India',
    parserType: 'Mobile Text Parser',
    tip: 'Keep contact details, city/location, and role summaries concise so recruiters can read them quickly on mobile screens.',
    priorityChecks: ['contact-header', 'company-location', 'word-count', 'no-photo'],
  },
  {
    id: 'freshersworld',
    name: 'Freshersworld',
    domain: 'freshersworld.com',
    region: 'india',
    regionLabel: 'India',
    parserType: 'Campus ATS Parser',
    tip: 'Use standard Education and Skills headings with readable fonts and zero embedded image text.',
    priorityChecks: ['standard-headings', 'safe-font', 'no-icons-bars', 'clean-characters'],
  },

  // --- GLOBAL JOB BOARDS ---
  {
    id: 'linkedin',
    name: 'LinkedIn',
    domain: 'linkedin.com',
    region: 'global',
    regionLabel: 'Worldwide',
    parserType: 'Easy Apply Parser',
    tip: 'Easy Apply pulls directly from selectable text PDFs and DOCX files. Keep job titles, companies, and dates unambiguous.',
    priorityChecks: ['single-column', 'workday-dates', 'contact-header', 'company-location', 'plain-bullets'],
    featured: true,
  },
  {
    id: 'indeed',
    name: 'Indeed',
    domain: 'indeed.com',
    region: 'global',
    regionLabel: 'Worldwide',
    parserType: 'Indeed Resume Parser',
    tip: 'Indeed strips graphics, icons, and nested tables. A single-column layout with plain bullets and MM/YYYY dates parses cleanest.',
    priorityChecks: ['single-column', 'no-photo', 'no-icons-bars', 'plain-bullets', 'workday-dates'],
    featured: true,
  },
  {
    id: 'glassdoor',
    name: 'Glassdoor',
    domain: 'glassdoor.com',
    region: 'global',
    regionLabel: 'Worldwide',
    parserType: 'Easy Apply Parser',
    tip: 'Mirror exact keywords from the posting and avoid custom heading names so automated screening reads every section.',
    priorityChecks: ['standard-headings', 'skills-density', 'single-column', 'safe-font'],
    featured: true,
  },
  {
    id: 'ziprecruiter',
    name: 'ZipRecruiter',
    domain: 'ziprecruiter.com',
    region: 'global',
    regionLabel: 'US & Global',
    parserType: '1-Click Apply Parser',
    tip: 'Keep a sharp 1–2 page word count with plain text contact details and no emojis or unusual Unicode glyphs.',
    priorityChecks: ['word-count', 'clean-characters', 'contact-header', 'no-icons-bars'],
  },
  {
    id: 'monster',
    name: 'Monster',
    domain: 'monster.com',
    region: 'global',
    regionLabel: 'Worldwide',
    parserType: 'Monster ATS Parser',
    tip: 'Use standard section headings and linear single-column formatting with zero header/footer contact traps.',
    priorityChecks: ['single-column', 'contact-header', 'standard-headings', 'safe-font'],
  },
  {
    id: 'careerbuilder',
    name: 'CareerBuilder',
    domain: 'careerbuilder.com',
    region: 'global',
    regionLabel: 'US & Global',
    parserType: 'TextKernel Parser',
    tip: 'Avoid columns and images so TextKernel parses job history, degrees, and skills in chronological order.',
    priorityChecks: ['single-column', 'no-photo', 'workday-dates', 'company-location'],
  },
  {
    id: 'wellfound',
    name: 'Wellfound',
    domain: 'wellfound.com',
    region: 'global',
    regionLabel: 'Global Startups',
    formerly: 'AngelList Talent',
    parserType: 'Startup Resume Parser',
    tip: 'Emphasize projects, impact metrics, and clear links (GitHub/portfolio) inside a clean text-selectable PDF.',
    priorityChecks: ['contact-header', 'skills-density', 'plain-bullets', 'word-count'],
  },
  {
    id: 'dice',
    name: 'Dice',
    domain: 'dice.com',
    region: 'global',
    regionLabel: 'US Tech',
    parserType: 'Tech Skills Graph',
    tip: 'Spell out frameworks, cloud tools, and languages clearly in both Skills and Experience bullets.',
    priorityChecks: ['skills-density', 'clean-characters', 'plain-bullets', 'standard-headings'],
  },

  // --- ENTERPRISE ATS PLATFORMS ---
  {
    id: 'workday',
    name: 'Workday',
    domain: 'myworkdayjobs.com',
    region: 'ats',
    regionLabel: 'Enterprise ATS',
    parserType: 'Linear Autofill Parser',
    tip: 'Workday requires single-column reading order, MM/YYYY dates, company & location on every role, zero tables, and no photos.',
    priorityChecks: ['single-column', 'no-photo', 'workday-dates', 'company-location', 'standard-headings', 'no-icons-bars'],
    featured: true,
  },
  {
    id: 'greenhouse',
    name: 'Greenhouse',
    domain: 'greenhouse.io',
    region: 'ats',
    regionLabel: 'Enterprise ATS',
    parserType: 'Structured ATS Parser',
    tip: 'Clean headings, standard fonts, and clickable links make Greenhouse screening fast for both parsers and hiring managers.',
    priorityChecks: ['standard-headings', 'safe-font', 'contact-header', 'plain-bullets'],
    featured: true,
  },
  {
    id: 'lever',
    name: 'Lever',
    domain: 'lever.co',
    region: 'ats',
    regionLabel: 'Enterprise ATS',
    parserType: 'Full-Text Index Parser',
    tip: 'Lever indexes every selectable word in your resume PDF/DOCX—keep skills, tools, and exact titles plain and readable.',
    priorityChecks: ['single-column', 'skills-density', 'clean-characters', 'safe-font'],
    featured: true,
  },
  {
    id: 'taleo',
    name: 'Oracle Taleo',
    domain: 'oracle.com/taleo',
    region: 'ats',
    regionLabel: 'Enterprise ATS',
    parserType: 'Legacy Strict Parser',
    tip: 'Taleo breaks on tables, columns, and custom icons. Export our table-free single-column DOCX or PDF for cleanest parsing.',
    priorityChecks: ['single-column', 'no-photo', 'no-icons-bars', 'standard-headings', 'workday-dates'],
    featured: true,
  },
  {
    id: 'icims',
    name: 'iCIMS',
    domain: 'icims.com',
    region: 'ats',
    regionLabel: 'Enterprise ATS',
    parserType: 'Profile Extraction Engine',
    tip: 'Keep name, email, phone, and location in the document body rather than margin headers so iCIMS fills your profile automatically.',
    priorityChecks: ['contact-header', 'single-column', 'workday-dates', 'company-location'],
  },
  {
    id: 'successfactors',
    name: 'SAP SuccessFactors',
    domain: 'sap.com/successfactors',
    region: 'ats',
    regionLabel: 'Enterprise ATS',
    parserType: 'Global HR Parser',
    tip: 'Use consistent MM/YYYY dates, plain bullets, and zero embedded skill charts across multinational applications.',
    priorityChecks: ['single-column', 'no-icons-bars', 'workday-dates', 'standard-headings'],
  },
  {
    id: 'smartrecruiters',
    name: 'SmartRecruiters',
    domain: 'smartrecruiters.com',
    region: 'ats',
    regionLabel: 'Enterprise ATS',
    parserType: 'Match Score Parser',
    tip: 'Align Skills and Work Experience terminology directly with the target job description to maximize parser relevance.',
    priorityChecks: ['skills-density', 'standard-headings', 'plain-bullets', 'word-count'],
  },
  {
    id: 'bamboohr',
    name: 'BambooHR',
    domain: 'bamboohr.com',
    region: 'ats',
    regionLabel: 'Enterprise ATS',
    parserType: 'Clean Text Parser',
    tip: 'Standard headings and crisp typography ensure effortless reading by HR teams and automated screening tools.',
    priorityChecks: ['safe-font', 'standard-headings', 'contact-header', 'word-count'],
  },
  {
    id: 'ashby',
    name: 'Ashby',
    domain: 'ashbyhq.com',
    region: 'ats',
    regionLabel: 'Enterprise ATS',
    parserType: 'Modern ATS Parser',
    tip: 'Keep your PDF text layer selectable with standard fonts and balanced 1–2 page density.',
    priorityChecks: ['single-column', 'safe-font', 'word-count', 'plain-bullets'],
  },
  {
    id: 'zohorecruit',
    name: 'Zoho Recruit',
    domain: 'zoho.com/recruit',
    region: 'ats',
    regionLabel: 'Global & India ATS',
    parserType: 'Zoho Resume Parser',
    tip: 'Ensure contact info, skills, and date ranges follow standard formats for reliable candidate import.',
    priorityChecks: ['contact-header', 'skills-density', 'workday-dates', 'single-column'],
  },
  {
    id: 'jobvite',
    name: 'Jobvite',
    domain: 'jobvite.com',
    region: 'ats',
    regionLabel: 'Enterprise ATS',
    parserType: 'Linear ATS Parser',
    tip: 'Avoid fancy glyphs, emojis, or multi-column boxes when uploading resumes to Jobvite career portals.',
    priorityChecks: ['clean-characters', 'single-column', 'no-icons-bars', 'plain-bullets'],
  },

  // --- UK, EU, APAC & MENA ---
  {
    id: 'seek',
    name: 'SEEK',
    domain: 'seek.com.au',
    region: 'regional',
    regionLabel: 'Australia & NZ',
    parserType: 'SEEK Profile Parser',
    tip: 'Keep employment dates chronological with clear locations and concise role achievements for AU/NZ employers.',
    priorityChecks: ['workday-dates', 'company-location', 'single-column', 'word-count'],
    featured: true,
  },
  {
    id: 'reed',
    name: 'Reed.co.uk',
    domain: 'reed.co.uk',
    region: 'regional',
    regionLabel: 'United Kingdom',
    parserType: 'UK CV Parser',
    tip: 'Use UK-friendly 2-page max length, clean headings, and omit profile photos for unbiased UK recruitment screening.',
    priorityChecks: ['no-photo', 'word-count', 'standard-headings', 'single-column'],
  },
  {
    id: 'totaljobs',
    name: 'Totaljobs',
    domain: 'totaljobs.com',
    region: 'regional',
    regionLabel: 'United Kingdom',
    parserType: 'StepStone CV Parser',
    tip: 'Place skills and recent experience high on page one with standard bullet characters and no nested tables.',
    priorityChecks: ['single-column', 'skills-density', 'plain-bullets', 'no-photo'],
  },
  {
    id: 'stepstone',
    name: 'StepStone',
    domain: 'stepstone.de',
    region: 'regional',
    regionLabel: 'Europe',
    parserType: 'European CV Parser',
    tip: 'Use clean dates, city/country location, and clear language proficiency rows for DACH and European postings.',
    priorityChecks: ['workday-dates', 'company-location', 'standard-headings', 'safe-font'],
  },
  {
    id: 'xing',
    name: 'XING',
    domain: 'xing.com',
    region: 'regional',
    regionLabel: 'DACH / Europe',
    parserType: 'Profile Importer',
    tip: 'Stick to standard sans/serif typography and consistent company + date lines for accurate CV extraction.',
    priorityChecks: ['safe-font', 'workday-dates', 'company-location', 'clean-characters'],
  },
  {
    id: 'bayt',
    name: 'Bayt.com',
    domain: 'bayt.com',
    region: 'regional',
    regionLabel: 'MENA / Middle East',
    parserType: 'Bayt CV Parser',
    tip: 'Include clear contact details, country/city, exact job titles, and comma-separated skills for recruiter filtering.',
    priorityChecks: ['contact-header', 'company-location', 'skills-density', 'single-column'],
  },
  {
    id: 'gulftalent',
    name: 'GulfTalent',
    domain: 'gulftalent.com',
    region: 'regional',
    regionLabel: 'Middle East / Gulf',
    parserType: 'Regional CV Parser',
    tip: 'Use chronological experience with dates and location on every role plus clean linear DOCX or PDF formatting.',
    priorityChecks: ['workday-dates', 'company-location', 'single-column', 'standard-headings'],
  },
  {
    id: 'jobstreet',
    name: 'JobStreet',
    domain: 'jobstreet.com',
    region: 'regional',
    regionLabel: 'Southeast Asia',
    parserType: 'SEEK Asia Parser',
    tip: 'Highlight core skills, education credentials, and clean role dates with zero decorative icons or progress bars.',
    priorityChecks: ['no-icons-bars', 'skills-density', 'workday-dates', 'standard-headings'],
  },
];

export const FEATURED_JOB_PLATFORMS: JobPlatformSpec[] = JOB_PLATFORMS.filter((p) => p.featured);

export function getPlatformById(id: string): JobPlatformSpec | undefined {
  return JOB_PLATFORMS.find((p) => p.id === id);
}

/**
 * Evaluates a platform's readiness strictly from the real underlying checks.
 * Returns passed / total for that platform's priority parsing checks.
 */
export function evaluatePlatformCompatibility(
  platform: JobPlatformSpec,
  checks: Array<{ id: string; passed: boolean }>
): { passed: number; total: number; ready: boolean } {
  const byId = new Map(checks.map((c) => [c.id, c.passed]));
  let passed = 0;
  let total = 0;
  for (const checkId of platform.priorityChecks) {
    if (byId.has(checkId)) {
      total += 1;
      if (byId.get(checkId)) passed += 1;
    }
  }
  if (total === 0) {
    const allPassed = checks.filter((c) => c.passed).length;
    return { passed: allPassed, total: checks.length, ready: allPassed === checks.length };
  }
  return { passed, total, ready: passed === total };
}
