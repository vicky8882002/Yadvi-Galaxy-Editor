import type {
  LoginBgPattern,
  LoginCardShape,
  LoginDesignCategory,
  LoginDesignSpec,
  LoginLayoutType,
} from '../types.ts';

interface PaletteSeed {
  prefix: string;
  primary: string;
  secondary: string;
  pageBg: string;
  cardBg: string;
  panelBg: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  buttonText: string;
  isDark: boolean;
}

interface StyleVariant {
  suffix: string;
  layout: LoginLayoutType;
  bgPattern: LoginBgPattern;
  cardShape: LoginCardShape;
  fontStyle: 'sans' | 'serif' | 'mono' | 'display';
  description: string;
  tagline: string;
  badge: string;
}

const CATEGORY_PALETTES: Record<LoginDesignCategory, PaletteSeed[]> = {
  Minimal: [
    { prefix: 'Swiss Alabaster', primary: '#111827', secondary: '#e11d48', pageBg: '#f8fafc', cardBg: '#ffffff', panelBg: '#f1f5f9', textColor: '#0f172a', mutedColor: '#64748b', borderColor: '#e2e8f0', buttonText: '#ffffff', isDark: false },
    { prefix: 'Paper Linen', primary: '#292524', secondary: '#a8a29e', pageBg: '#fafaf9', cardBg: '#ffffff', panelBg: '#f5f5f4', textColor: '#1c1917', mutedColor: '#78716c', borderColor: '#e7e5e4', buttonText: '#ffffff', isDark: false },
    { prefix: 'Cloud Frost', primary: '#0f172a', secondary: '#3b82f6', pageBg: '#f1f5f9', cardBg: '#ffffff', panelBg: '#e2e8f0', textColor: '#0f172a', mutedColor: '#64748b', borderColor: '#cbd5e1', buttonText: '#ffffff', isDark: false },
    { prefix: 'Quartz Line', primary: '#e11d48', secondary: '#18181b', pageBg: '#ffffff', cardBg: '#ffffff', panelBg: '#fafafa', textColor: '#18181b', mutedColor: '#71717a', borderColor: '#e4e4e7', buttonText: '#ffffff', isDark: false },
  ],
  Corporate: [
    { prefix: 'Boardroom Navy', primary: '#1e3a8a', secondary: '#0284c7', pageBg: '#f0f4f8', cardBg: '#ffffff', panelBg: '#0f172a', textColor: '#0f172a', mutedColor: '#64748b', borderColor: '#cbd5e1', buttonText: '#ffffff', isDark: false },
    { prefix: 'Enterprise Slate', primary: '#0f766e', secondary: '#1e293b', pageBg: '#f8fafc', cardBg: '#ffffff', panelBg: '#134e4a', textColor: '#0f172a', mutedColor: '#64748b', borderColor: '#e2e8f0', buttonText: '#ffffff', isDark: false },
    { prefix: 'Ledger Indigo', primary: '#3730a3', secondary: '#6366f1', pageBg: '#eef2ff', cardBg: '#ffffff', panelBg: '#1e1b4b', textColor: '#1e1b4b', mutedColor: '#64748b', borderColor: '#c7d2fe', buttonText: '#ffffff', isDark: false },
    { prefix: 'Civic Steel', primary: '#334155', secondary: '#0ea5e9', pageBg: '#f1f5f9', cardBg: '#ffffff', panelBg: '#1e293b', textColor: '#0f172a', mutedColor: '#475569', borderColor: '#cbd5e1', buttonText: '#ffffff', isDark: false },
  ],
  Gradient: [
    { prefix: 'Aurora Rose', primary: '#e11d48', secondary: '#7c3aed', pageBg: '#fff1f2', cardBg: '#ffffff', panelBg: '#be123c', textColor: '#0f172a', mutedColor: '#64748b', borderColor: '#fecdd3', buttonText: '#ffffff', isDark: false },
    { prefix: 'Sunset Coral', primary: '#ea580c', secondary: '#db2777', pageBg: '#fff7ed', cardBg: '#ffffff', panelBg: '#c2410c', textColor: '#1c1917', mutedColor: '#78716c', borderColor: '#fed7aa', buttonText: '#ffffff', isDark: false },
    { prefix: 'Lagoon Pulse', primary: '#0891b2', secondary: '#4f46e5', pageBg: '#ecfeff', cardBg: '#ffffff', panelBg: '#0e7490', textColor: '#083344', mutedColor: '#475569', borderColor: '#a5f3fc', buttonText: '#ffffff', isDark: false },
    { prefix: 'Iris Bloom', primary: '#6d28d9', secondary: '#ec4899', pageBg: '#f5f3ff', cardBg: '#ffffff', panelBg: '#5b21b6', textColor: '#2e1065', mutedColor: '#6b7280', borderColor: '#ddd6fe', buttonText: '#ffffff', isDark: false },
  ],
  Dark: [
    { prefix: 'Obsidian Crimson', primary: '#f43f5e', secondary: '#fb7185', pageBg: '#09090b', cardBg: '#18181b', panelBg: '#0f0f12', textColor: '#fafafa', mutedColor: '#a1a1aa', borderColor: '#27272a', buttonText: '#ffffff', isDark: true },
    { prefix: 'Midnight Cyan', primary: '#06b6d4', secondary: '#3b82f6', pageBg: '#020617', cardBg: '#0f172a', panelBg: '#0b1120', textColor: '#f8fafc', mutedColor: '#94a3b8', borderColor: '#1e293b', buttonText: '#020617', isDark: true },
    { prefix: 'Carbon Emerald', primary: '#10b981', secondary: '#34d399', pageBg: '#050807', cardBg: '#0f1714', panelBg: '#07120e', textColor: '#ecfdf5', mutedColor: '#9ca3af', borderColor: '#1f2937', buttonText: '#052e16', isDark: true },
    { prefix: 'Noir Violet', primary: '#a78bfa', secondary: '#f472b6', pageBg: '#0b0714', cardBg: '#161026', panelBg: '#120a21', textColor: '#f5f3ff', mutedColor: '#a78bfa', borderColor: '#2e2249', buttonText: '#0b0714', isDark: true },
  ],
  Editorial: [
    { prefix: 'Press Cream', primary: '#1c1917', secondary: '#b91c1c', pageBg: '#faf6f0', cardBg: '#fffdfa', panelBg: '#f3ece2', textColor: '#1c1917', mutedColor: '#78716c', borderColor: '#e5dccf', buttonText: '#ffffff', isDark: false },
    { prefix: 'Monograph Ink', primary: '#18181b', secondary: '#ca8a04', pageBg: '#f5f2eb', cardBg: '#fdfcf9', panelBg: '#18181b', textColor: '#18181b', mutedColor: '#71717a', borderColor: '#dfd8cc', buttonText: '#ffffff', isDark: false },
    { prefix: 'Gallery Sage', primary: '#14532d', secondary: '#a16207', pageBg: '#f4f6f2', cardBg: '#ffffff', panelBg: '#e8eee4', textColor: '#14291a', mutedColor: '#5c6b5f', borderColor: '#d4dfd0', buttonText: '#ffffff', isDark: false },
    { prefix: 'Broadsheet Blue', primary: '#1e3a5f', secondary: '#c2410c', pageBg: '#f7f7f5', cardBg: '#ffffff', panelBg: '#1e3a5f', textColor: '#111827', mutedColor: '#6b7280', borderColor: '#d1d5db', buttonText: '#ffffff', isDark: false },
  ],
  Split: [
    { prefix: 'Crimson Studio', primary: '#e11d48', secondary: '#0f172a', pageBg: '#ffffff', cardBg: '#ffffff', panelBg: '#18181b', textColor: '#0f172a', mutedColor: '#64748b', borderColor: '#e2e8f0', buttonText: '#ffffff', isDark: false },
    { prefix: 'Nordic Teal', primary: '#0d9488', secondary: '#115e59', pageBg: '#f8fafc', cardBg: '#ffffff', panelBg: '#0f766e', textColor: '#0f172a', mutedColor: '#64748b', borderColor: '#cbd5e1', buttonText: '#ffffff', isDark: false },
    { prefix: 'Cobalt Split', primary: '#2563eb', secondary: '#1e3a8a', pageBg: '#ffffff', cardBg: '#ffffff', panelBg: '#1e40af', textColor: '#0f172a', mutedColor: '#64748b', borderColor: '#dbeafe', buttonText: '#ffffff', isDark: false },
    { prefix: 'Charcoal Gold', primary: '#d97706', secondary: '#18181b', pageBg: '#fafaf9', cardBg: '#ffffff', panelBg: '#1c1917', textColor: '#1c1917', mutedColor: '#78716c', borderColor: '#e7e5e4', buttonText: '#ffffff', isDark: false },
  ],
  Glass: [
    { prefix: 'Frost Pearl', primary: '#4f46e5', secondary: '#06b6d4', pageBg: '#e0e7ff', cardBg: 'rgba(255,255,255,0.78)', panelBg: '#312e81', textColor: '#0f172a', mutedColor: '#475569', borderColor: 'rgba(255,255,255,0.7)', buttonText: '#ffffff', isDark: false },
    { prefix: 'Rose Quartz', primary: '#e11d48', secondary: '#f97316', pageBg: '#ffe4e6', cardBg: 'rgba(255,255,255,0.8)', panelBg: '#9f1239', textColor: '#1f2937', mutedColor: '#6b7280', borderColor: 'rgba(255,255,255,0.75)', buttonText: '#ffffff', isDark: false },
    { prefix: 'Smoked Glass', primary: '#38bdf8', secondary: '#818cf8', pageBg: '#0f172a', cardBg: 'rgba(15,23,42,0.72)', panelBg: '#020617', textColor: '#f8fafc', mutedColor: '#cbd5e1', borderColor: 'rgba(148,163,184,0.28)', buttonText: '#020617', isDark: true },
    { prefix: 'Mint Vapor', primary: '#059669', secondary: '#0ea5e9', pageBg: '#d1fae5', cardBg: 'rgba(255,255,255,0.78)', panelBg: '#065f46', textColor: '#064e3b', mutedColor: '#4b5563', borderColor: 'rgba(255,255,255,0.7)', buttonText: '#ffffff', isDark: false },
  ],
  Creative: [
    { prefix: 'Studio Berry', primary: '#c026d3', secondary: '#fb7185', pageBg: '#fdf4ff', cardBg: '#ffffff', panelBg: '#86198f', textColor: '#3b0764', mutedColor: '#6b7280', borderColor: '#f5d0fe', buttonText: '#ffffff', isDark: false },
    { prefix: 'Pop Cobalt', primary: '#1d4ed8', secondary: '#facc15', pageBg: '#eff6ff', cardBg: '#ffffff', panelBg: '#1e3a8a', textColor: '#111827', mutedColor: '#4b5563', borderColor: '#111827', buttonText: '#ffffff', isDark: false },
    { prefix: 'Coral Pop', primary: '#f43f5e', secondary: '#0ea5e9', pageBg: '#fff1f2', cardBg: '#ffffff', panelBg: '#be123c', textColor: '#18181b', mutedColor: '#52525b', borderColor: '#fda4af', buttonText: '#ffffff', isDark: false },
    { prefix: 'Citrus Ink', primary: '#65a30d', secondary: '#18181b', pageBg: '#f7fee7', cardBg: '#ffffff', panelBg: '#1a2e05', textColor: '#1a2e05', mutedColor: '#4d7c0f', borderColor: '#bef264', buttonText: '#ffffff', isDark: false },
  ],
  Warm: [
    { prefix: 'Terracotta Sun', primary: '#c2410c', secondary: '#b45309', pageBg: '#fff7ed', cardBg: '#fffcf7', panelBg: '#9a3412', textColor: '#431407', mutedColor: '#9a3412', borderColor: '#fed7aa', buttonText: '#ffffff', isDark: false },
    { prefix: 'Sandstone Calm', primary: '#92400e', secondary: '#57534e', pageBg: '#f5f0e6', cardBg: '#ffffff', panelBg: '#78350f', textColor: '#292524', mutedColor: '#78716c', borderColor: '#e7e0d2', buttonText: '#ffffff', isDark: false },
    { prefix: 'Honey Amber', primary: '#d97706', secondary: '#7c2d12', pageBg: '#fffbeb', cardBg: '#ffffff', panelBg: '#b45309', textColor: '#451a03', mutedColor: '#92400e', borderColor: '#fde68a', buttonText: '#ffffff', isDark: false },
    { prefix: 'Clay Rose', primary: '#be123c', secondary: '#b45309', pageBg: '#fdf2f4', cardBg: '#fffbfb', panelBg: '#881337', textColor: '#4c0519', mutedColor: '#9f1239', borderColor: '#fecdd3', buttonText: '#ffffff', isDark: false },
  ],
  Tech: [
    { prefix: 'Terminal Green', primary: '#22c55e', secondary: '#14b8a6', pageBg: '#030712', cardBg: '#0b1220', panelBg: '#050a14', textColor: '#ecfdf5', mutedColor: '#94a3b8', borderColor: '#1f2937', buttonText: '#052e16', isDark: true },
    { prefix: 'Cyber Grid', primary: '#38bdf8', secondary: '#c084fc', pageBg: '#050816', cardBg: '#0f172a', panelBg: '#0a0f24', textColor: '#f8fafc', mutedColor: '#94a3b8', borderColor: '#1e293b', buttonText: '#020617', isDark: true },
    { prefix: 'Blueprint Pro', primary: '#0284c7', secondary: '#1d4ed8', pageBg: '#f0f9ff', cardBg: '#ffffff', panelBg: '#0c4a6e', textColor: '#0c4a6e', mutedColor: '#0369a1', borderColor: '#bae6fd', buttonText: '#ffffff', isDark: false },
    { prefix: 'Signal Orange', primary: '#f97316', secondary: '#0ea5e9', pageBg: '#09090b', cardBg: '#121215', panelBg: '#0c0c0f', textColor: '#fafafa', mutedColor: '#a1a1aa', borderColor: '#27272a', buttonText: '#09090b', isDark: true },
  ],
};

const STYLE_VARIANTS: StyleVariant[] = [
  {
    suffix: 'Center Card',
    layout: 'centered',
    bgPattern: 'radial-glow',
    cardShape: 'rounded',
    fontStyle: 'sans',
    description: 'Focused centered card with soft ambient glow and balanced spacing.',
    tagline: 'Edit PDFs, convert 72 formats, and share securely.',
    badge: 'Secure Studio Access',
  },
  {
    suffix: 'Left Showcase',
    layout: 'split-left',
    bgPattern: 'mesh-gradient',
    cardShape: 'soft',
    fontStyle: 'display',
    description: 'Wide brand showcase on the left paired with a crisp sign-in panel.',
    tagline: '1,000+ Google fonts, hybrid OCR, and 30-day privacy vault.',
    badge: 'Yadvi Galaxy Cloud',
  },
  {
    suffix: 'Right Showcase',
    layout: 'split-right',
    bgPattern: 'dot-grid',
    cardShape: 'elevated',
    fontStyle: 'sans',
    description: 'Action-first form on the left with an expressive feature rail on the right.',
    tagline: 'Every document tool in one fast, private workspace.',
    badge: 'All-in-One Suite',
  },
  {
    suffix: 'Framed Border',
    layout: 'framed-border',
    bgPattern: 'line-grid',
    cardShape: 'outlined',
    fontStyle: 'serif',
    description: 'Architectural grid canvas framing a crisp hairline authentication card.',
    tagline: 'Crafted for clarity, speed, and zero clutter.',
    badge: 'Edition 2026',
  },
  {
    suffix: 'Floating Glass',
    layout: 'floating-card',
    bgPattern: 'wave-band',
    cardShape: 'pill',
    fontStyle: 'mono',
    description: 'Floating pill-input panel over layered geometric bands.',
    tagline: 'Fast encrypted sign-in with automatic 30-day cleanup.',
    badge: 'Encrypted Auth',
  },
];

const CATEGORIES: LoginDesignCategory[] = [
  'Minimal',
  'Corporate',
  'Gradient',
  'Dark',
  'Editorial',
  'Split',
  'Glass',
  'Creative',
  'Warm',
  'Tech',
];

const ALT_PATTERNS: LoginBgPattern[] = [
  'solid',
  'mesh-gradient',
  'dot-grid',
  'line-grid',
  'radial-glow',
  'stripe',
  'wave-band',
  'spotlight',
  'duotone',
  'paper-grain',
];

const ALT_LAYOUTS: LoginLayoutType[] = [
  'centered',
  'split-left',
  'split-right',
  'floating-card',
  'minimal-line',
  'framed-border',
  'top-banner',
  'glass-overlay',
  'editorial-grid',
  'offset-right',
];

const ALT_SHAPES: LoginCardShape[] = [
  'sharp',
  'soft',
  'rounded',
  'pill',
  'outlined',
  'elevated',
  'flat',
];

export const LOGIN_DESIGNS: LoginDesignSpec[] = (() => {
  const list: LoginDesignSpec[] = [];
  let index = 1;
  for (const category of CATEGORIES) {
    const palettes = CATEGORY_PALETTES[category];
    for (let pIdx = 0; pIdx < palettes.length; pIdx++) {
      const palette = palettes[pIdx];
      for (let vIdx = 0; vIdx < STYLE_VARIANTS.length; vIdx++) {
        const variant = STYLE_VARIANTS[vIdx];
        const layout =
          category === 'Split'
            ? vIdx % 2 === 0
              ? 'split-left'
              : 'split-right'
            : vIdx === 4 && pIdx % 2 === 1
              ? ALT_LAYOUTS[(index + pIdx) % ALT_LAYOUTS.length]
              : vIdx === 3 && pIdx === 2
                ? 'top-banner'
                : variant.layout;

        const bgPattern =
          vIdx === 0 && pIdx === 0
            ? 'radial-glow'
            : ALT_PATTERNS[(index * 3 + pIdx + vIdx) % ALT_PATTERNS.length];

        const cardShape = ALT_SHAPES[(index + pIdx * 2 + vIdx) % ALT_SHAPES.length];

        const fontStyle: LoginDesignSpec['fontStyle'] =
          category === 'Editorial'
            ? 'serif'
            : category === 'Tech' && vIdx % 2 === 0
              ? 'mono'
              : variant.fontStyle;

        const id = `design-${String(index).padStart(3, '0')}`;
        list.push({
          id,
          index,
          name: `${palette.prefix} ${variant.suffix}`,
          category,
          description: variant.description,
          isDark: palette.isDark,
          layout,
          bgPattern,
          cardShape,
          fontStyle,
          primaryColor: palette.primary,
          secondaryColor: palette.secondary,
          pageBg: palette.pageBg,
          cardBg: palette.cardBg,
          panelBg: palette.panelBg,
          textColor: palette.textColor,
          mutedColor: palette.mutedColor,
          borderColor: palette.borderColor,
          buttonText: palette.buttonText,
          tagline: variant.tagline,
          badge: variant.badge,
        });
        index++;
      }
    }
  }
  return list;
})();

export const LOGIN_DESIGN_CATEGORIES: Array<'All' | LoginDesignCategory> = [
  'All',
  ...CATEGORIES,
];

export function getLoginDesignById(id?: string): LoginDesignSpec {
  if (!id) return LOGIN_DESIGNS[0];
  return LOGIN_DESIGNS.find((d) => d.id === id) || LOGIN_DESIGNS[0];
}
