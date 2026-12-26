/**
 * Client-side XSS-safe HTML sanitizer, video embed URL normalizer,
 * and WordPress-style shortcode tokenizer for Posts and Pages.
 */

const ALLOWED_TAGS = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'div', 'span', 'br', 'hr',
  'b', 'strong', 'i', 'em', 'u', 's', 'del', 'ins', 'mark', 'small', 'sub', 'sup',
  'blockquote', 'pre', 'code',
  'ul', 'ol', 'li',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
  'a', 'img', 'figure', 'figcaption',
  'video', 'audio', 'source', 'iframe',
  'details', 'summary',
  'section', 'article', 'aside', 'header', 'footer',
]);

const DROP_ENTIRELY_TAGS = new Set([
  'script', 'style', 'object', 'embed', 'applet', 'form', 'input', 'textarea', 'select', 'option', 'meta', 'link', 'base', 'noscript',
]);

const ALLOWED_IFRAME_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'player.vimeo.com',
  'www.dailymotion.com',
  'dailymotion.com',
]);

const ALLOWED_STYLE_PROPS = new Set([
  'color', 'background', 'background-color',
  'font-size', 'font-weight', 'font-style', 'font-family',
  'text-align', 'text-decoration', 'text-transform',
  'line-height', 'letter-spacing',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius', 'border-color', 'border-width', 'border-style',
  'width', 'max-width', 'min-width', 'height', 'max-height', 'min-height',
  'display', 'gap', 'flex', 'flex-direction', 'flex-wrap', 'justify-content', 'align-items',
  'grid-template-columns', 'box-shadow', 'object-fit', 'aspect-ratio', 'overflow', 'overflow-x', 'opacity', 'vertical-align',
]);

export function sanitizeSafeUrlForCms(raw: string | undefined | null, allowDataImage = false): string {
  if (!raw) return '';
  const url = String(raw).trim();
  if (!url) return '';
  if (url.startsWith('#')) return url;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  if (allowDataImage && /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(url)) {
    return url;
  }
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    ) {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function normalizeVideoEmbed(rawUrl: string): { kind: 'iframe' | 'video' | 'none'; src: string } {
  const safe = sanitizeSafeUrlForCms(rawUrl, false);
  if (!safe) return { kind: 'none', src: '' };
  try {
    const u = new URL(safe);
    const host = u.hostname.toLowerCase();

    // YouTube watch / shorts / youtu.be / embed
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      if (/^[A-Za-z0-9_-]{6,20}$/.test(id)) {
        return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` };
      }
    }
    if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      if (u.pathname.startsWith('/embed/')) {
        const id = u.pathname.split('/embed/')[1]?.split(/[?/]/)[0] || '';
        if (/^[A-Za-z0-9_-]{6,20}$/.test(id)) {
          return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` };
        }
      }
      if (u.pathname.startsWith('/shorts/')) {
        const id = u.pathname.split('/shorts/')[1]?.split(/[?/]/)[0] || '';
        if (/^[A-Za-z0-9_-]{6,20}$/.test(id)) {
          return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` };
        }
      }
      const v = u.searchParams.get('v') || '';
      if (/^[A-Za-z0-9_-]{6,20}$/.test(v)) {
        return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${v}` };
      }
    }

    // Vimeo
    if (host === 'vimeo.com' || host === 'www.vimeo.com') {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      if (/^\d{5,15}$/.test(id)) {
        return { kind: 'iframe', src: `https://player.vimeo.com/video/${id}` };
      }
    }
    if (host === 'player.vimeo.com' && /^\/video\/\d{5,15}/.test(u.pathname)) {
      return { kind: 'iframe', src: u.toString() };
    }

    // Dailymotion
    if (host.includes('dailymotion.com')) {
      const match = u.pathname.match(/\/video\/([A-Za-z0-9]+)/);
      if (match?.[1]) {
        return { kind: 'iframe', src: `https://www.dailymotion.com/embed/video/${match[1]}` };
      }
    }

    // Direct video file (.mp4, .webm, .ogg, .mov)
    if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(u.pathname + u.search)) {
      return { kind: 'video', src: u.toString() };
    }

    return { kind: 'video', src: u.toString() };
  } catch {
    return { kind: 'none', src: '' };
  }
}

function sanitizeInlineStyle(rawStyle: string): string {
  const out: string[] = [];
  for (const decl of rawStyle.split(';')) {
    const colon = decl.indexOf(':');
    if (colon <= 0) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    const val = decl.slice(colon + 1).trim();
    if (!ALLOWED_STYLE_PROPS.has(prop)) continue;
    if (!val || /url\s*\(|expression\s*\(|@import|javascript:|vbscript:/i.test(val)) continue;
    out.push(`${prop}: ${val}`);
  }
  return out.join('; ');
}

function sanitizeIframeSrc(raw: string): string {
  const safe = sanitizeSafeUrlForCms(raw, false);
  if (!safe) return '';
  try {
    const u = new URL(safe);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    if (!ALLOWED_IFRAME_HOSTS.has(u.hostname.toLowerCase())) return '';
    return u.toString();
  } catch {
    return '';
  }
}

export function sanitizeCmsHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return rawHtml.replace(/<script[\s\S]*?<\/script>/gi, '');
  }

  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');

  const cleanNode = (node: Node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (DROP_ENTIRELY_TAGS.has(tag)) {
        el.remove();
        continue;
      }

      if (!ALLOWED_TAGS.has(tag)) {
        // Unwrap disallowed container while keeping safe text children
        cleanNode(el);
        const frag = document.createDocumentFragment();
        while (el.firstChild) frag.appendChild(el.firstChild);
        el.replaceWith(frag);
        continue;
      }

      // Filter attributes
      let removeElement = false;
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const val = attr.value;

        if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction') {
          el.removeAttribute(attr.name);
          continue;
        }

        if (name === 'style') {
          const cleanStyle = sanitizeInlineStyle(val);
          if (cleanStyle) el.setAttribute('style', cleanStyle);
          else el.removeAttribute('style');
          continue;
        }

        if (name === 'href') {
          const cleanHref = sanitizeSafeUrlForCms(val, false);
          if (cleanHref) el.setAttribute('href', cleanHref);
          else el.removeAttribute('href');
          continue;
        }

        if (name === 'src') {
          if (tag === 'iframe') {
            const iframeSrc = sanitizeIframeSrc(val);
            if (!iframeSrc) {
              removeElement = true;
              break;
            }
            el.setAttribute('src', iframeSrc);
            el.setAttribute('loading', 'lazy');
            el.setAttribute('allowfullscreen', 'true');
            el.setAttribute(
              'sandbox',
              'allow-scripts allow-same-origin allow-presentation allow-popups'
            );
          } else {
            const cleanSrc = sanitizeSafeUrlForCms(val, tag === 'img');
            if (cleanSrc) el.setAttribute('src', cleanSrc);
            else el.removeAttribute('src');
          }
          continue;
        }

        if (name === 'target') {
          if (val === '_blank') {
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener noreferrer');
          } else {
            el.removeAttribute('target');
          }
          continue;
        }

        // Allow safe semantic & layout attributes
        const safeAttrs = new Set([
          'class', 'id', 'title', 'alt', 'width', 'height', 'colspan', 'rowspan',
          'controls', 'autoplay', 'muted', 'loop', 'playsinline', 'poster', 'type',
          'open', 'loading', 'rel', 'allow', 'allowfullscreen', 'frameborder',
          'aria-label', 'role', 'start',
        ]);
        if (!safeAttrs.has(name)) {
          el.removeAttribute(attr.name);
        }
      }

      if (removeElement || (tag === 'iframe' && !el.getAttribute('src'))) {
        el.remove();
        continue;
      }

      cleanNode(el);
    }
  };

  cleanNode(doc.body);
  return doc.body.innerHTML;
}

export type ShortcodeToken =
  | { type: 'html'; html: string }
  | {
      type: 'shortcode';
      name: string;
      attrs: Record<string, string>;
      body?: string;
    };

function parseShortcodeAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

/**
 * Splits WordPress-style HTML content into HTML chunks and structured shortcodes.
 * Supports both self-closing ([yadvi_ad slot="home_mid"]) and paired ([yadvi_callout ...]text[/yadvi_callout]).
 */
export function tokenizeShortcodes(content: string): ShortcodeToken[] {
  if (!content) return [];
  const tokens: ShortcodeToken[] = [];
  const re = /\[(yadvi_[a-z_]+)(\s+[^\]]*)?\](?:([\s\S]*?)\[\/\1\])?/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = re.exec(content)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'html', html: content.slice(lastIndex, match.index) });
    }
    tokens.push({
      type: 'shortcode',
      name: match[1].toLowerCase(),
      attrs: parseShortcodeAttrs(match[2] || ''),
      body: match[3],
    });
    lastIndex = re.lastIndex;
  }

  if (lastIndex < content.length) {
    tokens.push({ type: 'html', html: content.slice(lastIndex) });
  }
  return tokens;
}

export const SHORTCODE_REFERENCE: Array<{ label: string; code: string; desc: string }> = [
  { label: 'Ad Slot', code: '[yadvi_ad slot="home_mid"]', desc: 'Inserts a Google AdSense / sponsor slot' },
  { label: 'Video Embed', code: '[yadvi_video url="https://www.youtube.com/watch?v=dQw4w9WgXcQ" title="Video Tutorial"]', desc: 'Embeds YouTube, Vimeo, or MP4 video' },
  { label: 'Image Figure', code: '[yadvi_image url="https://example.com/photo.jpg" alt="Guide image" caption="Step 1 preview" width="100%"]', desc: 'Responsive image with optional caption' },
  { label: 'Button CTA', code: '[yadvi_button url="/pdf-editor" label="Open PDF Editor" color="rose"]', desc: 'Styled call-to-action button link' },
  { label: 'Callout Box', code: '[yadvi_callout title="Pro Tip" type="tip"]You can edit 1,000+ fonts right inside PDF Editor.[/yadvi_callout]', desc: 'Highlighted info, tip, or warning box' },
  { label: 'Tool Card', code: '[yadvi_tool id="pdf-to-docx"]', desc: 'Embeds any converter/editor tool card with custom slug' },
  { label: 'Image Gallery', code: '[yadvi_gallery urls="https://example.com/1.jpg,https://example.com/2.jpg" cols="2"]', desc: 'Responsive multi-column photo gallery' },
  { label: 'Latest Posts', code: '[yadvi_posts count="3"]', desc: 'Shows latest published blog posts grid' },
  { label: 'Pages List', code: '[yadvi_pages]', desc: 'Lists all published site pages' },
  { label: 'Site Brand', code: '[yadvi_brand]', desc: 'Outputs your current site brand name' },
  { label: 'Current Year', code: '[yadvi_year]', desc: 'Outputs the current year dynamically' },
];
