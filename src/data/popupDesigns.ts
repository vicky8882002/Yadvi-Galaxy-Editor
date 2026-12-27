import type {
  PopupDesignCategory,
  PopupDesignSpec,
  PopupLayoutType,
} from '../types.ts';

interface PopupPalette {
  prefix: string;
  primary: string;
  secondary: string;
  cardBg: string;
  accentBg: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  buttonText: string;
  isDark: boolean;
}

interface PopupVariant {
  suffix: string;
  layout: PopupLayoutType;
  radius: number;
  shadow: 'soft' | 'bold' | 'flat' | 'glow';
  fontStyle: 'sans' | 'serif' | 'mono' | 'display';
  borderWidth: number;
  hasAccentStripe: boolean;
}

export const POPUP_CATEGORIES: PopupDesignCategory[] = [
  'Minimal',
  'Offer',
  'Glass',
  'Dark',
  'Editorial',
  'Gradient',
  'Corporate',
  'Coupon',
  'Corner',
  'Announcement',
];

const PALETTES: Record<PopupDesignCategory, PopupPalette[]> = {
  Minimal: [
    { prefix: 'Crisp White', primary: '#111827', secondary: '#e11d48', cardBg: '#ffffff', accentBg: '#f8fafc', textColor: '#0f172a', mutedColor: '#64748b', borderColor: '#e2e8f0', buttonText: '#ffffff', isDark: false },
    { prefix: 'Warm Paper', primary: '#292524', secondary: '#d97706', cardBg: '#fafaf9', accentBg: '#f5f5f4', textColor: '#1c1917', mutedColor: '#78716c', borderColor: '#e7e5e4', buttonText: '#ffffff', isDark: false },
    { prefix: 'Mist Blue', primary: '#0f172a', secondary: '#2563eb', cardBg: '#ffffff', accentBg: '#eff6ff', textColor: '#0f172a', mutedColor: '#475569', borderColor: '#cbd5e1', buttonText: '#ffffff', isDark: false },
    { prefix: 'Clean Mono', primary: '#18181b', secondary: '#52525b', cardBg: '#ffffff', accentBg: '#f4f4f5', textColor: '#18181b', mutedColor: '#71717a', borderColor: '#d4d4d8', buttonText: '#ffffff', isDark: false },
  ],
  Offer: [
    { prefix: 'Flash Rose', primary: '#e11d48', secondary: '#be123c', cardBg: '#fff1f2', accentBg: '#ffe4e6', textColor: '#0f172a', mutedColor: '#881337', borderColor: '#fda4af', buttonText: '#ffffff', isDark: false },
    { prefix: 'Sunset Deal', primary: '#ea580c', secondary: '#db2777', cardBg: '#fff7ed', accentBg: '#ffedd5', textColor: '#1c1917', mutedColor: '#9a3412', borderColor: '#fdba74', buttonText: '#ffffff', isDark: false },
    { prefix: 'Emerald Drop', primary: '#059669', secondary: '#0d9488', cardBg: '#ecfdf5', accentBg: '#d1fae5', textColor: '#064e3b', mutedColor: '#047857', borderColor: '#6ee7b7', buttonText: '#ffffff', isDark: false },
    { prefix: 'Cobalt Sale', primary: '#2563eb', secondary: '#4f46e5', cardBg: '#eff6ff', accentBg: '#dbeafe', textColor: '#1e3a8a', mutedColor: '#1d4ed8', borderColor: '#93c5fd', buttonText: '#ffffff', isDark: false },
  ],
  Glass: [
    { prefix: 'Frost Pearl', primary: '#4f46e5', secondary: '#06b6d4', cardBg: 'rgba(255,255,255,0.88)', accentBg: 'rgba(238,242,255,0.9)', textColor: '#0f172a', mutedColor: '#475569', borderColor: 'rgba(255,255,255,0.8)', buttonText: '#ffffff', isDark: false },
    { prefix: 'Rose Glass', primary: '#e11d48', secondary: '#f97316', cardBg: 'rgba(255,241,242,0.9)', accentBg: 'rgba(255,228,230,0.8)', textColor: '#1f2937', mutedColor: '#6b7280', borderColor: 'rgba(253,164,175,0.7)', buttonText: '#ffffff', isDark: false },
    { prefix: 'Midnight Blur', primary: '#38bdf8', secondary: '#818cf8', cardBg: 'rgba(15,23,42,0.88)', accentBg: 'rgba(30,41,59,0.85)', textColor: '#f8fafc', mutedColor: '#cbd5e1', borderColor: 'rgba(148,163,184,0.35)', buttonText: '#020617', isDark: true },
    { prefix: 'Mint Frost', primary: '#10b981', secondary: '#0ea5e9', cardBg: 'rgba(236,253,245,0.9)', accentBg: 'rgba(209,250,229,0.85)', textColor: '#064e3b', mutedColor: '#047857', borderColor: 'rgba(110,231,183,0.7)', buttonText: '#ffffff', isDark: false },
  ],
  Dark: [
    { prefix: 'Obsidian Rose', primary: '#f43f5e', secondary: '#fb7185', cardBg: '#18181b', accentBg: '#27272a', textColor: '#fafafa', mutedColor: '#a1a1aa', borderColor: '#3f3f46', buttonText: '#ffffff', isDark: true },
    { prefix: 'Deep Cyan', primary: '#06b6d4', secondary: '#3b82f6', cardBg: '#0f172a', accentBg: '#1e293b', textColor: '#f8fafc', mutedColor: '#94a3b8', borderColor: '#334155', buttonText: '#020617', isDark: true },
    { prefix: 'Carbon Mint', primary: '#10b981', secondary: '#34d399', cardBg: '#07120e', accentBg: '#0f241c', textColor: '#ecfdf5', mutedColor: '#9ca3af', borderColor: '#1f3a2e', buttonText: '#052e16', isDark: true },
    { prefix: 'Noir Violet', primary: '#a78bfa', secondary: '#f472b6', cardBg: '#140f24', accentBg: '#21193a', textColor: '#f5f3ff', mutedColor: '#c4b5fd', borderColor: '#3b2d63', buttonText: '#0b0714', isDark: true },
  ],
  Editorial: [
    { prefix: 'Cream Press', primary: '#1c1917', secondary: '#b91c1c', cardBg: '#faf6f0', accentBg: '#f3ece2', textColor: '#1c1917', mutedColor: '#78716c', borderColor: '#e5dccf', buttonText: '#ffffff', isDark: false },
    { prefix: 'Gold Leaf', primary: '#18181b', secondary: '#ca8a04', cardBg: '#f8f5ef', accentBg: '#ede8dd', textColor: '#18181b', mutedColor: '#57534e', borderColor: '#d6cfc2', buttonText: '#ffffff', isDark: false },
    { prefix: 'Botanical Sage', primary: '#14532d', secondary: '#a16207', cardBg: '#f4f6f2', accentBg: '#e4ebe0', textColor: '#14291a', mutedColor: '#4b5c4f', borderColor: '#c7d5c1', buttonText: '#ffffff', isDark: false },
    { prefix: 'Ink Broadsheet', primary: '#1e3a5f', secondary: '#c2410c', cardBg: '#f7f7f5', accentBg: '#eaedf1', textColor: '#111827', mutedColor: '#4b5563', borderColor: '#cbd5e1', buttonText: '#ffffff', isDark: false },
  ],
  Gradient: [
    { prefix: 'Aurora Berry', primary: '#e11d48', secondary: '#7c3aed', cardBg: '#ffffff', accentBg: '#fff1f2', textColor: '#0f172a', mutedColor: '#64748b', borderColor: '#fecdd3', buttonText: '#ffffff', isDark: false },
    { prefix: 'Peach Glow', primary: '#f97316', secondary: '#e11d48', cardBg: '#ffffff', accentBg: '#fff7ed', textColor: '#1c1917', mutedColor: '#78716c', borderColor: '#fed7aa', buttonText: '#ffffff', isDark: false },
    { prefix: 'Ocean Neon', primary: '#0891b2', secondary: '#4f46e5', cardBg: '#0b1120', accentBg: '#162038', textColor: '#f8fafc', mutedColor: '#94a3b8', borderColor: '#1e3a5f', buttonText: '#ffffff', isDark: true },
    { prefix: 'Violet Dream', primary: '#7c3aed', secondary: '#ec4899', cardBg: '#f5f3ff', accentBg: '#ede9fe', textColor: '#2e1065', mutedColor: '#6d28d9', borderColor: '#ddd6fe', buttonText: '#ffffff', isDark: false },
  ],
  Corporate: [
    { prefix: 'Boardroom Navy', primary: '#1e3a8a', secondary: '#0284c7', cardBg: '#ffffff', accentBg: '#f0f4f8', textColor: '#0f172a', mutedColor: '#475569', borderColor: '#cbd5e1', buttonText: '#ffffff', isDark: false },
    { prefix: 'Executive Teal', primary: '#0f766e', secondary: '#1e293b', cardBg: '#ffffff', accentBg: '#f0fdfa', textColor: '#0f172a', mutedColor: '#475569', borderColor: '#99f6e4', buttonText: '#ffffff', isDark: false },
    { prefix: 'Slate Summit', primary: '#334155', secondary: '#0ea5e9', cardBg: '#f8fafc', accentBg: '#e2e8f0', textColor: '#0f172a', mutedColor: '#475569', borderColor: '#cbd5e1', buttonText: '#ffffff', isDark: false },
    { prefix: 'Ledger Indigo', primary: '#3730a3', secondary: '#6366f1', cardBg: '#ffffff', accentBg: '#eef2ff', textColor: '#1e1b4b', mutedColor: '#4f46e5', borderColor: '#c7d2fe', buttonText: '#ffffff', isDark: false },
  ],
  Coupon: [
    { prefix: 'Ticket Crimson', primary: '#be123c', secondary: '#f43f5e', cardBg: '#fff1f2', accentBg: '#ffffff', textColor: '#881337', mutedColor: '#9f1239', borderColor: '#e11d48', buttonText: '#ffffff', isDark: false },
    { prefix: 'Ticket Gold', primary: '#b45309', secondary: '#f59e0b', cardBg: '#fffbeb', accentBg: '#fef3c7', textColor: '#78350f', mutedColor: '#92400e', borderColor: '#d97706', buttonText: '#ffffff', isDark: false },
    { prefix: 'Ticket Forest', primary: '#15803d', secondary: '#22c55e', cardBg: '#f0fdf4', accentBg: '#dcfce7', textColor: '#14532d', mutedColor: '#166534', borderColor: '#16a34a', buttonText: '#ffffff', isDark: false },
    { prefix: 'Ticket Noir', primary: '#facc15', secondary: '#fb923c', cardBg: '#18181b', accentBg: '#27272a', textColor: '#fafafa', mutedColor: '#d4d4d8', borderColor: '#facc15', buttonText: '#18181b', isDark: true },
  ],
  Corner: [
    { prefix: 'Dock Slate', primary: '#0f172a', secondary: '#e11d48', cardBg: '#ffffff', accentBg: '#f1f5f9', textColor: '#0f172a', mutedColor: '#64748b', borderColor: '#cbd5e1', buttonText: '#ffffff', isDark: false },
    { prefix: 'Dock Rose', primary: '#e11d48', secondary: '#fb7185', cardBg: '#ffffff', accentBg: '#fff1f2', textColor: '#0f172a', mutedColor: '#64748b', borderColor: '#fecdd3', buttonText: '#ffffff', isDark: false },
    { prefix: 'Dock Night', primary: '#38bdf8', secondary: '#a78bfa', cardBg: '#0f172a', accentBg: '#1e293b', textColor: '#f8fafc', mutedColor: '#94a3b8', borderColor: '#334155', buttonText: '#020617', isDark: true },
    { prefix: 'Dock Emerald', primary: '#059669', secondary: '#14b8a6', cardBg: '#ffffff', accentBg: '#ecfdf5', textColor: '#064e3b', mutedColor: '#475569', borderColor: '#a7f3d0', buttonText: '#ffffff', isDark: false },
  ],
  Announcement: [
    { prefix: 'Alert Amber', primary: '#d97706', secondary: '#f59e0b', cardBg: '#fffbeb', accentBg: '#fef3c7', textColor: '#78350f', mutedColor: '#92400e', borderColor: '#fcd34d', buttonText: '#ffffff', isDark: false },
    { prefix: 'Signal Indigo', primary: '#4f46e5', secondary: '#818cf8', cardBg: '#ffffff', accentBg: '#eef2ff', textColor: '#1e1b4b', mutedColor: '#475569', borderColor: '#c7d2fe', buttonText: '#ffffff', isDark: false },
    { prefix: 'Bulletin Dark', primary: '#f43f5e', secondary: '#fb923c', cardBg: '#111827', accentBg: '#1f2937', textColor: '#f9fafb', mutedColor: '#d1d5db', borderColor: '#374151', buttonText: '#ffffff', isDark: true },
    { prefix: 'Civic Info', primary: '#0284c7', secondary: '#06b6d4', cardBg: '#f0f9ff', accentBg: '#e0f2fe', textColor: '#0c4a6e', mutedColor: '#0369a1', borderColor: '#7dd3fc', buttonText: '#ffffff', isDark: false },
  ],
};

const VARIANTS: PopupVariant[] = [
  { suffix: 'Classic Modal', layout: 'center-modal', radius: 16, shadow: 'soft', fontStyle: 'sans', borderWidth: 1, hasAccentStripe: false },
  { suffix: 'Ribbon Header', layout: 'ribbon-modal', radius: 18, shadow: 'bold', fontStyle: 'display', borderWidth: 1, hasAccentStripe: true },
  { suffix: 'Split Left', layout: 'split-left', radius: 20, shadow: 'soft', fontStyle: 'sans', borderWidth: 1, hasAccentStripe: false },
  { suffix: 'Corner Right', layout: 'bottom-right', radius: 14, shadow: 'bold', fontStyle: 'sans', borderWidth: 1, hasAccentStripe: true },
  { suffix: 'Sharp Editorial', layout: 'compact-toast', radius: 6, shadow: 'flat', fontStyle: 'serif', borderWidth: 2, hasAccentStripe: true },
];

export const POPUP_DESIGNS: PopupDesignSpec[] = (() => {
  const list: PopupDesignSpec[] = [];
  let index = 1;
  for (const category of POPUP_CATEGORIES) {
    const palettes = PALETTES[category];
    for (let pIdx = 0; pIdx < palettes.length; pIdx++) {
      const pal = palettes[pIdx];
      for (let vIdx = 0; vIdx < VARIANTS.length; vIdx++) {
        const v = VARIANTS[vIdx];
        const layoutOverride: PopupLayoutType =
          category === 'Corner'
            ? vIdx % 2 === 0
              ? 'bottom-right'
              : 'bottom-left'
            : category === 'Announcement' && vIdx === 4
              ? 'top-banner'
              : category === 'Offer' && vIdx === 2
                ? 'split-right'
                : category === 'Coupon' && vIdx === 0
                  ? 'floating-card'
                  : v.layout;
        const id = `popup-${String(index).padStart(3, '0')}`;
        list.push({
          id,
          index,
          name: `${pal.prefix} · ${v.suffix}`,
          category,
          layout: layoutOverride,
          isDark: pal.isDark,
          primaryColor: pal.primary,
          secondaryColor: pal.secondary,
          cardBg: pal.cardBg,
          accentBg: pal.accentBg,
          textColor: pal.textColor,
          mutedColor: pal.mutedColor,
          borderColor: pal.borderColor,
          buttonText: pal.buttonText,
          radius: category === 'Coupon' ? 12 : v.radius,
          shadow: v.shadow,
          fontStyle: v.fontStyle,
          borderWidth: category === 'Coupon' ? 2 : v.borderWidth,
          hasAccentStripe: v.hasAccentStripe,
          dashedBorder: category === 'Coupon',
        });
        index += 1;
      }
    }
  }
  return list;
})();

export function getPopupDesignById(id?: string): PopupDesignSpec {
  if (!id) return POPUP_DESIGNS[0];
  return POPUP_DESIGNS.find((d) => d.id === id) || POPUP_DESIGNS[0];
}
