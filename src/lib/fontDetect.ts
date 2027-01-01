import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { GOOGLE_FONTS, loadGoogleFont } from '../data/googleFonts';
import { activateBundledPdfWorker, ensurePdfWorker, isPdfWorkerLoadError, PDF_WORKER_URL } from './pdfWorkerSetup';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
}

export interface DetectedFont {
  rawName: string;
  matchedFamily: string;
  confidence: 'exact' | 'mapped' | 'fallback';
}

// Common PDF/Word/OS PostScript fonts mapped to closest Google Fonts equivalents
const DESKTOP_TO_GOOGLE: Array<[RegExp, string]> = [
  [/times\s*new\s*roman|timesnewroman|times-?roman|\btimes\b/i, 'Libre Baskerville'],
  [/helvetica|arial|liberation\s*sans|freesans/i, 'Plus Jakarta Sans'],
  [/calibri|carlito/i, 'Carlito'],
  [/cambria|caladea/i, 'Caladea'],
  [/georgia/i, 'Merriweather'],
  [/garamond|eb\s*garamond/i, 'EB Garamond'],
  [/palatino|book\s*antiqua/i, 'Lora'],
  [/baskerville/i, 'Libre Baskerville'],
  [/courier|consolas|monaco|menlo|dejavu\s*sans\s*mono/i, 'Courier Prime'],
  [/verdana|tahoma/i, 'Open Sans'],
  [/trebuchet/i, 'Fira Sans'],
  [/segoe\s*ui/i, 'Public Sans'],
  [/comic\s*sans/i, 'Patrick Hand'],
  [/impact/i, 'Anton'],
  [/century\s*gothic|futura|avant\s*garde/i, 'DM Sans'],
  [/optima/i, 'Outfit'],
  [/rockwell/i, 'Arvo'],
  [/didot|bodoni/i, 'Bodoni Moda'],
  [/franklin\s*gothic/i, 'Libre Franklin'],
  [/gill\s*sans/i, 'Lato'],
  [/minion/i, 'Crimson Pro'],
  [/myriad/i, 'Source Serif 4'],
  [/caslon/i, 'Libre Caslon Text'],
  [/sabon/i, 'Spectral'],
  [/pt\s*serif/i, 'PT Serif'],
  [/roboto/i, 'Roboto'],
  [/open\s*sans/i, 'Open Sans'],
  [/montserrat/i, 'Montserrat'],
  [/poppins/i, 'Poppins'],
  [/inter/i, 'Inter'],
  [/lato/i, 'Lato'],
  [/playfair/i, 'Playfair Display'],
  [/oswald/i, 'Oswald'],
  [/raleway/i, 'Raleway'],
  [/ubuntu/i, 'Ubuntu'],
  [/nunito/i, 'Nunito'],
  [/source\s*code/i, 'Source Code Pro'],
  [/jetbrains/i, 'JetBrains Mono'],
  [/ibm\s*plex\s*mono/i, 'IBM Plex Mono'],
  [/ibm\s*plex\s*sans/i, 'IBM Plex Sans'],
];

function cleanFontName(raw: string): string {
  // Strip PDF subset prefix like "ABCDEF+"
  let s = raw.replace(/^[A-Z]{6}\+/, '');
  // Strip PostScript weight/style suffixes
  s = s.replace(/[-_,](Bold|Italic|Oblique|Regular|Medium|Light|SemiBold|ExtraBold|Black|Thin|MT|PS|PSMT|Std|Pro|Text|Display|Condensed|Narrow)+$/gi, '');
  s = s.replace(/([a-z])([A-Z])/g, '$1 $2');
  s = s.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s;
}

export function matchDocumentFont(rawName: string): DetectedFont {
  const cleaned = cleanFontName(rawName);
  const lower = cleaned.toLowerCase();

  // 1. Exact case-insensitive match in our 1,198 Google Fonts catalog
  const exact = GOOGLE_FONTS.find((f) => f.family.toLowerCase() === lower);
  if (exact) {
    return { rawName, matchedFamily: exact.family, confidence: 'exact' };
  }

  // 2. Partial match (longest matching family name wins)
  const partial = GOOGLE_FONTS.filter(
    (f) => lower.includes(f.family.toLowerCase()) || f.family.toLowerCase().startsWith(lower)
  ).sort((a, b) => b.family.length - a.family.length)[0];
  if (partial && lower.length >= 4) {
    return { rawName, matchedFamily: partial.family, confidence: 'exact' };
  }

  // 3. Mapped desktop/PostScript font equivalence
  for (const [regex, target] of DESKTOP_TO_GOOGLE) {
    if (regex.test(rawName) || regex.test(cleaned)) {
      return { rawName, matchedFamily: target, confidence: 'mapped' };
    }
  }

  // 4. Generic family hint
  if (/mono|code|fixed|console/i.test(rawName)) {
    return { rawName, matchedFamily: 'IBM Plex Mono', confidence: 'fallback' };
  }
  if (/serif|roman|garamond|antiqua/i.test(rawName) && !/sans/i.test(rawName)) {
    return { rawName, matchedFamily: 'Lora', confidence: 'fallback' };
  }
  if (/script|brush|hand|cursive|callig/i.test(rawName)) {
    return { rawName, matchedFamily: 'Dancing Script', confidence: 'fallback' };
  }

  return { rawName, matchedFamily: 'Plus Jakarta Sans', confidence: 'fallback' };
}

export async function detectFontsFromPdf(pdfBytes: Uint8Array): Promise<DetectedFont[]> {
  try {
    await ensurePdfWorker(pdfjsLib);
    let pdf;
    try {
      pdf = await pdfjsLib.getDocument({ data: pdfBytes.slice(), stopAtErrors: false }).promise;
    } catch (err) {
      if (isPdfWorkerLoadError(err)) {
        await activateBundledPdfWorker(pdfjsLib);
        pdf = await pdfjsLib.getDocument({ data: pdfBytes.slice(), stopAtErrors: false }).promise;
      } else {
        const repaired = await PDFDocument.load(pdfBytes.slice(), { ignoreEncryption: true, throwOnInvalidObject: false });
        const saved = await repaired.save({ useObjectStreams: false });
        pdf = await pdfjsLib.getDocument({ data: saved.slice(), stopAtErrors: false }).promise;
      }
    }
    const seen = new Set<string>();
    const results: DetectedFont[] = [];
    const maxPages = Math.min(pdf.numPages, 5);

    for (let i = 1; i <= maxPages; i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      const styles = (tc.styles || {}) as Record<string, { fontFamily?: string }>;
      const usedKeys = new Set<string>();
      for (const item of tc.items as any[]) {
        if (item.fontName) usedKeys.add(item.fontName);
      }

      for (const key of usedKeys) {
        const fam = styles[key]?.fontFamily || key;
        if (!fam || fam === 'sans-serif' || fam === 'serif' || fam === 'monospace') continue;
        const matched = matchDocumentFont(fam);
        if (!seen.has(matched.matchedFamily)) {
          seen.add(matched.matchedFamily);
          results.push(matched);
          loadGoogleFont(matched.matchedFamily);
        }
      }
    }

    return results.slice(0, 8);
  } catch {
    return [];
  }
}

export async function detectFontsFromDocx(file: File): Promise<DetectedFont[]> {
  try {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const found = new Set<string>();

    const scanXml = (xml: string) => {
      for (const m of xml.matchAll(/w:(?:ascii|hAnsi|cs|eastAsia)="([^"]+)"/g)) {
        if (m[1]) found.add(m[1]);
      }
      for (const m of xml.matchAll(/a:(?:latin|ea|cs)[^>]*typeface="([^"]+)"/g)) {
        if (m[1] && !m[1].startsWith('+')) found.add(m[1]);
      }
    };

    const docXml = zip.file('word/document.xml');
    if (docXml) scanXml(await docXml.async('text'));

    const stylesXml = zip.file('word/styles.xml');
    if (stylesXml) scanXml(await stylesXml.async('text'));

    const themeXml = zip.file('word/theme/theme1.xml');
    if (themeXml) scanXml(await themeXml.async('text'));

    const seen = new Set<string>();
    const results: DetectedFont[] = [];
    for (const raw of found) {
      const matched = matchDocumentFont(raw);
      if (!seen.has(matched.matchedFamily)) {
        seen.add(matched.matchedFamily);
        results.push(matched);
        loadGoogleFont(matched.matchedFamily);
      }
    }
    return results.slice(0, 8);
  } catch {
    return [];
  }
}
