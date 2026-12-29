import type { EmailTemplateConfig } from '../types';

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeColor(raw: string, fallback: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test((raw || '').trim()) ? raw.trim() : fallback;
}

function safeUrl(raw?: string): string {
  const t = (raw || '').trim();
  return /^https?:\/\//i.test(t) ? escapeHtml(t) : '';
}

function fillText(raw: string, vars: Record<string, string | number>): string {
  return String(raw || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k: string) =>
    vars[k] !== undefined ? String(vars[k]) : ''
  );
}

function fillHtml(raw: string, vars: Record<string, string | number>): string {
  return escapeHtml(fillText(raw, vars)).replace(/\n/g, '<br/>');
}

function fontStack(f: EmailTemplateConfig['fontFamily']): string {
  switch (f) {
    case 'georgia':
      return "Georgia, 'Times New Roman', serif";
    case 'mono':
      return "'SFMono-Regular', Consolas, monospace";
    case 'inter':
      return "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    default:
      return "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  }
}

export function buildClientEmailPreviewHtml(
  template: EmailTemplateConfig,
  brandName: string
): string {
  const vars: Record<string, string | number> = {
    name: 'Aarav Sharma',
    email: 'aarav@example.com',
    brandName: brandName || 'Yadvi Galaxy',
    code: '482915',
    actionUrl: 'https://yadvigalaxy.app/login',
    expiresMinutes: 15,
  };

  const isDark = template.layout === 'petal_dark_card';
  const brand = safeColor(template.brandColor, '#e11d48');
  const bg = safeColor(isDark ? '#0b0f19' : template.bgColor, isDark ? '#0b0f19' : '#f8fafc');
  const cardBg = safeColor(isDark ? '#111827' : template.cardBgColor, isDark ? '#111827' : '#ffffff');
  const textColor = safeColor(isDark ? '#f8fafc' : template.textColor, isDark ? '#f8fafc' : '#0f172a');
  const muted = isDark ? '#94a3b8' : '#64748b';
  const border = isDark ? '#1f2937' : '#e2e8f0';
  const btnText = safeColor(template.buttonTextColor, '#ffffff');
  const radius = Math.min(28, Math.max(0, Number(template.borderRadius) || 14));
  const font = fontStack(template.layout === 'petal_editorial' ? 'georgia' : template.fontFamily);
  const logoUrl = safeUrl(template.logoUrl);

  const center = template.layout === 'petal_badge_center';
  const brandHeader = template.layout === 'petal_brand_header';
  const gradientHeader = template.layout === 'petal_soft_gradient';
  const leftAccent = template.layout === 'petal_split_accent';
  const outline = template.layout === 'petal_outline';
  const compact = template.layout === 'petal_compact';
  const twoCol = template.layout === 'petal_two_col_footer';

  const pad = compact ? '22px' : '34px';
  const cardBorder = outline
    ? `2px solid ${textColor}`
    : leftAccent
      ? `1px solid ${border}; border-left: 5px solid ${brand}`
      : `1px solid ${border}`;

  const escBrand = escapeHtml(vars.brandName as string);
  const badge = escapeHtml(fillText(template.badgeText, vars));

  const topHtml = brandHeader
    ? `<tr><td style="background:${brand};padding:20px ${pad};color:#fff;">
         ${logoUrl ? `<img src="${logoUrl}" height="26" alt="${escBrand}" style="display:block;max-height:26px;" />` : `<div style="font-size:18px;font-weight:800;">${escBrand}</div>`}
         ${badge ? `<div style="margin-top:6px;font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">${badge}</div>` : ''}
       </td></tr>`
    : gradientHeader
      ? `<tr><td style="background:linear-gradient(135deg,${brand},#4f46e5);height:8px;font-size:0;">&nbsp;</td></tr>`
      : '';

  const headerHtml = brandHeader
    ? ''
    : `<div style="text-align:${center ? 'center' : 'left'};margin-bottom:20px;">
         ${logoUrl ? `<img src="${logoUrl}" height="28" alt="${escBrand}" style="height:28px;display:${center ? 'inline-block' : 'block'};margin-bottom:8px;" />` : `<div style="font-size:18px;font-weight:800;color:${textColor};margin-bottom:${badge ? '8px' : '0'};">${escBrand}</div>`}
         ${badge ? `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9'};color:${brand};font-size:10px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;">${badge}</span>` : ''}
       </div>`;

  const codeHtml = template.showCodeBox
    ? `<div style="margin:20px 0;padding:16px;border-radius:${Math.min(14, radius)}px;background:${isDark ? '#0f172a' : '#f8fafc'};border:1px dashed ${brand};text-align:center;">
         <div style="font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${muted};margin-bottom:6px;">One-Time Code</div>
         <div style="font-family:monospace;font-size:26px;font-weight:800;letter-spacing:0.24em;color:${textColor};">${vars.code}</div>
       </div>`
    : '';

  const footerHtml = twoCol
    ? `<table role="presentation" width="100%" style="margin-top:16px;"><tr>
         <td style="font-size:11px;color:${muted};line-height:1.5;"><strong style="color:${textColor};">${escBrand}</strong><br/>${fillHtml(template.footerNote, vars)}</td>
         <td align="right" style="font-size:11px;color:${muted};white-space:nowrap;vertical-align:top;">30-Day Vault<br/>&copy; ${new Date().getFullYear()} ${escBrand}</td>
       </tr></table>`
    : `<div style="margin-top:16px;text-align:center;font-size:11px;color:${muted};line-height:1.6;">${fillHtml(template.footerNote, vars)}<br/>&copy; ${new Date().getFullYear()} ${escBrand}</div>`;

  return `<!doctype html><html><head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:${bg};font-family:${font};color:${textColor};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};padding:${compact ? '18px' : '30px'} 14px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:${cardBg};border:${cardBorder};border-radius:${radius}px;overflow:hidden;${outline ? '' : 'box-shadow:0 8px 24px rgba(15,23,42,0.06);'}">
        ${topHtml}
        <tr><td style="padding:${pad};text-align:${center ? 'center' : 'left'};">
          ${headerHtml}
          <h1 style="margin:0 0 10px;font-size:${compact ? '19px' : '22px'};color:${textColor};line-height:1.25;">${fillHtml(template.heading, vars)}</h1>
          <p style="margin:0 0 10px;font-size:13px;color:${textColor};line-height:1.6;">${fillHtml(template.greeting, vars)}</p>
          <p style="margin:0 0 16px;font-size:13px;color:${muted};line-height:1.6;">${fillHtml(template.bodyText, vars)}</p>
          ${codeHtml}
          ${template.ctaLabel ? `<div style="margin:20px 0;text-align:${center ? 'center' : 'left'};"><a href="#preview" style="display:inline-block;padding:12px 22px;background:${brand};color:${btnText};text-decoration:none;font-size:13px;font-weight:700;border-radius:${Math.min(12, radius)}px;">${escapeHtml(fillText(template.ctaLabel, vars))}</a></div>` : ''}
          ${template.secondaryText ? `<p style="margin:0;padding-top:14px;border-top:1px solid ${border};font-size:11px;color:${muted};line-height:1.55;">${fillHtml(template.secondaryText, vars)}</p>` : ''}
        </td></tr>
      </table>
      <table role="presentation" width="100%" style="max-width:520px;"><tr><td>${footerHtml}</td></tr></table>
    </td></tr>
  </table>
</body></html>`;
}
