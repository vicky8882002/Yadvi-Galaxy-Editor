import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import type {
  AdminProviderStatusItem,
  EmailOutboxEntry,
  EmailProviderId,
  EmailSettingsConfig,
  EmailTemplateConfig,
  EmailTemplateId,
} from '../src/types.ts';
import { EMAIL_PROVIDER_META } from '../src/data/defaultAuthEmailConfig.ts';

export interface EmailAttachmentItem {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface EmailTemplateVars {
  name: string;
  email: string;
  brandName: string;
  code?: string;
  actionUrl?: string;
  expiresMinutes?: number;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return escapeHtml(trimmed);
  return '';
}

function safeColor(raw: string, fallback: string): string {
  const trimmed = (raw || '').trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
  return fallback;
}

function interpolateText(raw: string, vars: EmailTemplateVars): string {
  return String(raw || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, key: string) => {
    const val = (vars as unknown as Record<string, unknown>)[key];
    return val === undefined || val === null ? '' : String(val);
  });
}

function interpolateHtml(raw: string, vars: EmailTemplateVars): string {
  return escapeHtml(interpolateText(raw, vars)).replace(/\n/g, '<br/>');
}

function getFontStack(family: EmailTemplateConfig['fontFamily']): string {
  switch (family) {
    case 'georgia':
      return "Georgia, 'Times New Roman', serif";
    case 'mono':
      return "'SFMono-Regular', Consolas, 'Liberation Mono', monospace";
    case 'inter':
      return "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
    default:
      return "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  }
}

export function renderEmailSubject(template: EmailTemplateConfig, vars: EmailTemplateVars): string {
  return interpolateText(template.subject, vars).replace(/[\r\n]+/g, ' ').trim();
}

export function renderPetalEmailHtml(
  template: EmailTemplateConfig,
  vars: EmailTemplateVars
): string {
  const isDark = template.layout === 'petal_dark_card';
  const brand = safeColor(template.brandColor, '#e11d48');
  const bg = safeColor(isDark ? '#0b0f19' : template.bgColor, isDark ? '#0b0f19' : '#f8fafc');
  const cardBg = safeColor(isDark ? '#111827' : template.cardBgColor, isDark ? '#111827' : '#ffffff');
  const textColor = safeColor(isDark ? '#f8fafc' : template.textColor, isDark ? '#f8fafc' : '#0f172a');
  const mutedColor = isDark ? '#94a3b8' : '#64748b';
  const borderColor = isDark ? '#1f2937' : '#e2e8f0';
  const btnText = safeColor(template.buttonTextColor, '#ffffff');
  const radius = Math.min(28, Math.max(0, Number(template.borderRadius) || 14));
  const font = getFontStack(template.layout === 'petal_editorial' ? 'georgia' : template.fontFamily);

  const logoUrl = safeHttpUrl(template.logoUrl);
  const actionUrl = safeHttpUrl(vars.actionUrl) || '#';
  const brandName = escapeHtml(vars.brandName || 'Yadvi Galaxy');
  const preheader = escapeHtml(interpolateText(template.preheader, vars));
  const badgeText = escapeHtml(interpolateText(template.badgeText, vars));
  const greeting = interpolateHtml(template.greeting, vars);
  const heading = interpolateHtml(template.heading, vars);
  const bodyHtml = interpolateHtml(template.bodyText, vars);
  const secondaryHtml = interpolateHtml(template.secondaryText, vars);
  const ctaLabel = escapeHtml(interpolateText(template.ctaLabel, vars));
  const footerHtml = interpolateHtml(template.footerNote, vars);
  const code = vars.code ? escapeHtml(vars.code) : '';

  const centerHeader = template.layout === 'petal_badge_center';
  const hasBrandHeader = template.layout === 'petal_brand_header';
  const hasGradientHeader = template.layout === 'petal_soft_gradient';
  const hasLeftAccent = template.layout === 'petal_split_accent';
  const isOutline = template.layout === 'petal_outline';
  const isCompact = template.layout === 'petal_compact';
  const twoColFooter = template.layout === 'petal_two_col_footer';

  const padX = isCompact ? '24px' : '36px';
  const padY = isCompact ? '24px' : '36px';
  const cardBorder = isOutline
    ? `2px solid ${textColor}`
    : hasLeftAccent
      ? `1px solid ${borderColor}; border-left: 5px solid ${brand}`
      : `1px solid ${borderColor}`;

  const topBannerHtml = hasBrandHeader
    ? `<tr><td style="background:${brand};padding:22px ${padX};color:#ffffff;">
         ${logoUrl ? `<img src="${logoUrl}" alt="${brandName}" height="28" style="display:block;max-height:28px;border:0;" />` : `<span style="font-size:18px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">${brandName}</span>`}
         ${badgeText ? `<div style="margin-top:8px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">${badgeText}</div>` : ''}
       </td></tr>`
    : hasGradientHeader
      ? `<tr><td style="background:linear-gradient(135deg, ${brand}, #4f46e5);height:8px;font-size:0;line-height:0;">&nbsp;</td></tr>`
      : '';

  const innerHeaderHtml = hasBrandHeader
    ? ''
    : `<div style="text-align:${centerHeader ? 'center' : 'left'};margin-bottom:22px;">
         ${
           logoUrl
             ? `<img src="${logoUrl}" alt="${brandName}" height="30" style="height:30px;display:${centerHeader ? 'inline-block' : 'block'};border:0;margin-bottom:10px;" />`
             : `<div style="font-size:19px;font-weight:800;letter-spacing:-0.03em;color:${textColor};margin-bottom:${badgeText ? '8px' : '0'};">${brandName}</div>`
         }
         ${
           badgeText
             ? `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9'};color:${brand};font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">${badgeText}</span>`
             : ''
         }
       </div>`;

  const codeBoxHtml =
    template.showCodeBox && code
      ? `<div style="margin:22px 0;padding:18px 20px;border-radius:${Math.min(14, radius)}px;background:${isDark ? '#0f172a' : '#f8fafc'};border:1px dashed ${brand};text-align:center;">
           <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${mutedColor};margin-bottom:6px;">One-Time Code</div>
           <div style="font-family:'SFMono-Regular',Consolas,monospace;font-size:28px;font-weight:800;letter-spacing:0.24em;color:${textColor};">${code}</div>
         </div>`
      : '';

  const footerSection = twoColFooter
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;">
         <tr>
           <td style="font-size:12px;line-height:1.5;color:${mutedColor};vertical-align:top;padding-right:12px;">
             <strong style="color:${textColor};">${brandName}</strong><br/>${footerHtml}
           </td>
           <td align="right" style="font-size:12px;line-height:1.5;color:${mutedColor};vertical-align:top;white-space:nowrap;">
             Secure Wallet<br/>&copy; ${new Date().getFullYear()} ${brandName}
           </td>
         </tr>
       </table>`
    : `<div style="margin-top:20px;text-align:center;font-size:12px;line-height:1.6;color:${mutedColor};">
         ${footerHtml}<br/>&copy; ${new Date().getFullYear()} ${brandName}
       </div>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${renderEmailSubject(template, vars)}</title>
</head>
<body style="margin:0;padding:0;background:${bg};font-family:${font};color:${textColor};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};padding:${isCompact ? '20px' : '38px'} 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${cardBg};border:${cardBorder};border-radius:${radius}px;overflow:hidden;${isOutline ? '' : 'box-shadow:0 8px 28px rgba(15,23,42,0.06);'}">
          ${topBannerHtml}
          <tr>
            <td style="padding:${padY} ${padX};text-align:${centerHeader ? 'center' : 'left'};">
              ${innerHeaderHtml}
              <h1 style="margin:0 0 12px;font-size:${isCompact ? '20px' : '24px'};line-height:1.25;letter-spacing:-0.02em;color:${textColor};">${heading}</h1>
              <p style="margin:0 0 12px;font-size:14px;line-height:1.65;color:${textColor};">${greeting}</p>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:${mutedColor};">${bodyHtml}</p>
              ${codeBoxHtml}
              ${
                ctaLabel
                  ? `<div style="margin:24px 0 22px;text-align:${centerHeader ? 'center' : 'left'};">
                       <a href="${actionUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;background:${brand};color:${btnText};text-decoration:none;font-size:14px;font-weight:700;border-radius:${Math.min(12, radius)}px;">${ctaLabel}</a>
                     </div>`
                  : ''
              }
              ${secondaryHtml ? `<p style="margin:0;padding-top:16px;border-top:1px solid ${borderColor};font-size:12px;line-height:1.6;color:${mutedColor};">${secondaryHtml}</p>` : ''}
            </td>
          </tr>
        </table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
          <tr><td>${footerSection}</td></tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function getEmailProviderStatuses(): AdminProviderStatusItem[] {
  return EMAIL_PROVIDER_META.map((meta) => {
    const envVars = meta.envVars.map((name) => ({
      name,
      configured: Boolean((process.env[name] || '').trim()),
    }));
    const configured =
      meta.kind === 'preview' ? true : envVars.every((item) => item.configured);
    return {
      id: meta.id,
      label: meta.label,
      envVars,
      configured,
    };
  });
}

function isSmtpGreetingOrTlsMismatch(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('greeting never received') ||
    msg.includes('wrong version number') ||
    msg.includes('ssl3_get_record') ||
    msg.includes('esocket') ||
    msg.includes('etimedout') ||
    msg.includes('econnreset') ||
    msg.includes('econnrefused') ||
    msg.includes('timeout')
  );
}

async function sendViaSmtp(
  host: string,
  port: number,
  secure: boolean,
  user: string,
  pass: string,
  from: string,
  replyTo: string,
  to: string,
  subject: string,
  html: string,
  attachments?: EmailAttachmentItem[]
): Promise<void> {
  if (!host || !user || !pass) {
    throw new Error('Missing SMTP host, username, or password in server environment secrets.');
  }

  const normalizedPort = Number.isFinite(port) && port > 0 ? Math.round(port) : secure ? 465 : 587;
  const primarySecure =
    normalizedPort === 465
      ? true
      : normalizedPort === 587 || normalizedPort === 2525
        ? false
        : Boolean(secure);

  const attempts: Array<{ port: number; secure: boolean; requireTLS?: boolean }> = [
    {
      port: normalizedPort,
      secure: primarySecure,
      requireTLS: !primarySecure && (normalizedPort === 587 || normalizedPort === 2525),
    },
  ];

  // Auto-fallback between implicit TLS (465) and STARTTLS (587) when greeting/handshake fails
  if (normalizedPort === 465) {
    attempts.push({ port: 587, secure: false, requireTLS: true });
  } else if (normalizedPort === 587) {
    attempts.push({ port: 465, secure: true });
  } else {
    attempts.push({ port: primarySecure ? 587 : 465, secure: !primarySecure, requireTLS: primarySecure });
  }

  const mailOptions = {
    from,
    to,
    replyTo: replyTo || undefined,
    subject,
    html,
    attachments: attachments?.length
      ? attachments.map((a) => ({
          filename: a.filename,
          content: a.content,
          contentType: a.contentType,
        }))
      : undefined,
  };

  let lastErr: unknown = null;
  for (let i = 0; i < attempts.length; i++) {
    const cfg = attempts[i];
    const transporter = nodemailer.createTransport({
      host,
      port: cfg.port,
      secure: cfg.secure,
      requireTLS: cfg.requireTLS,
      auth: { user, pass },
      tls: { servername: host },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });
    try {
      await transporter.sendMail(mailOptions);
      return;
    } catch (err) {
      lastErr = err;
      if (!isSmtpGreetingOrTlsMismatch(err) || i === attempts.length - 1) {
        break;
      }
    } finally {
      try {
        transporter.close();
      } catch {
        // ignore close errors
      }
    }
  }

  const rawMsg = lastErr instanceof Error ? lastErr.message : String(lastErr || 'SMTP delivery failed');
  if (isSmtpGreetingOrTlsMismatch(lastErr)) {
    throw new Error(
      `${rawMsg} — verify SMTP host/port/SSL (tried ports ${attempts.map((a) => a.port).join(' & ')} on ${host}). If your host blocks outbound SMTP, use Resend, SendGrid, or Mailgun (HTTPS API).`
    );
  }
  throw lastErr instanceof Error ? lastErr : new Error(rawMsg);
}

export async function dispatchEmail(params: {
  provider: EmailProviderId;
  settings: EmailSettingsConfig;
  template: EmailTemplateConfig;
  templateId: EmailTemplateId | 'test';
  to: string;
  vars: EmailTemplateVars;
  attachments?: EmailAttachmentItem[];
  onLog: (entry: EmailOutboxEntry) => void;
}): Promise<EmailOutboxEntry> {
  const { provider, settings, template, templateId, to, vars, attachments, onLog } = params;
  const fromEmail = settings.fromEmail || 'no-reply@yadvigalaxy.app';
  const fromName = settings.fromName || vars.brandName || 'Yadvi Galaxy';
  const fromHeader = `"${fromName.replace(/"/g, '')}" <${fromEmail}>`;
  const subject = renderEmailSubject(template, vars);
  const html = renderPetalEmailHtml(template, vars);

  const entry: EmailOutboxEntry = {
    id: crypto.randomUUID(),
    timestamp: Date.now(),
    to,
    from: fromHeader,
    subject,
    templateId,
    provider,
    status: 'captured',
    html,
  };

  if (provider === 'preview_outbox') {
    onLog(entry);
    return entry;
  }

  try {
    switch (provider) {
      case 'custom_smtp':
        await sendViaSmtp(
          (process.env.SMTP_HOST || settings.smtpHost || '').trim(),
          Number(process.env.SMTP_PORT || settings.smtpPort || 587),
          process.env.SMTP_SECURE
            ? process.env.SMTP_SECURE === 'true'
            : Boolean(settings.smtpSecure),
          (process.env.SMTP_USER || '').trim(),
          (process.env.SMTP_PASS || '').trim(),
          fromHeader,
          settings.replyTo,
          to,
          subject,
          html,
          attachments
        );
        break;
      case 'gmail_smtp':
        await sendViaSmtp(
          'smtp.gmail.com',
          465,
          true,
          (process.env.GMAIL_USER || '').trim(),
          (process.env.GMAIL_APP_PASSWORD || '').trim(),
          fromHeader,
          settings.replyTo,
          to,
          subject,
          html,
          attachments
        );
        break;
      case 'outlook_smtp':
        await sendViaSmtp(
          'smtp.office365.com',
          587,
          false,
          (process.env.OUTLOOK_USER || '').trim(),
          (process.env.OUTLOOK_PASSWORD || '').trim(),
          fromHeader,
          settings.replyTo,
          to,
          subject,
          html,
          attachments
        );
        break;
      case 'yahoo_smtp':
        await sendViaSmtp(
          'smtp.mail.yahoo.com',
          465,
          true,
          (process.env.YAHOO_EMAIL || '').trim(),
          (process.env.YAHOO_APP_PASSWORD || '').trim(),
          fromHeader,
          settings.replyTo,
          to,
          subject,
          html,
          attachments
        );
        break;
      case 'zoho_smtp':
        await sendViaSmtp(
          'smtppro.zoho.com',
          465,
          true,
          (process.env.ZOHO_USER || '').trim(),
          (process.env.ZOHO_PASSWORD || '').trim(),
          fromHeader,
          settings.replyTo,
          to,
          subject,
          html,
          attachments
        );
        break;
      case 'icloud_smtp':
        await sendViaSmtp(
          'smtp.mail.me.com',
          587,
          false,
          (process.env.ICLOUD_USER || '').trim(),
          (process.env.ICLOUD_APP_PASSWORD || '').trim(),
          fromHeader,
          settings.replyTo,
          to,
          subject,
          html,
          attachments
        );
        break;
      case 'amazon_ses_smtp':
        await sendViaSmtp(
          (process.env.AWS_SES_SMTP_HOST || settings.smtpHost || '').trim(),
          Number(settings.smtpPort || 587),
          Boolean(settings.smtpSecure),
          (process.env.AWS_SES_SMTP_USER || '').trim(),
          (process.env.AWS_SES_SMTP_PASS || '').trim(),
          fromHeader,
          settings.replyTo,
          to,
          subject,
          html,
          attachments
        );
        break;
      case 'resend': {
        const key = (process.env.RESEND_API_KEY || '').trim();
        if (!key) throw new Error('RESEND_API_KEY is not configured in server secrets.');
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: fromHeader,
            to: [to],
            reply_to: settings.replyTo || undefined,
            subject,
            html,
            attachments: attachments?.length
              ? attachments.map((a) => ({ filename: a.filename, content: a.content.toString('base64') }))
              : undefined,
          }),
        });
        if (!res.ok) throw new Error(`Resend API error (${res.status}).`);
        break;
      }
      case 'sendgrid': {
        const key = (process.env.SENDGRID_API_KEY || '').trim();
        if (!key) throw new Error('SENDGRID_API_KEY is not configured in server secrets.');
        const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalizations: [{ to: [{ email: to }] }],
            from: { email: fromEmail, name: fromName },
            reply_to: settings.replyTo ? { email: settings.replyTo } : undefined,
            subject,
            content: [{ type: 'text/html', value: html }],
            attachments: attachments?.length
              ? attachments.map((a) => ({
                  filename: a.filename,
                  type: a.contentType,
                  content: a.content.toString('base64'),
                  disposition: 'attachment',
                }))
              : undefined,
          }),
        });
        if (!res.ok) throw new Error(`SendGrid API error (${res.status}).`);
        break;
      }
      case 'mailgun': {
        const key = (process.env.MAILGUN_API_KEY || '').trim();
        const domain = (process.env.MAILGUN_DOMAIN || settings.mailgunDomain || '').trim();
        if (!key || !domain) {
          throw new Error('MAILGUN_API_KEY or MAILGUN_DOMAIN is not configured.');
        }
        const host =
          settings.mailgunRegion === 'eu'
            ? 'https://api.eu.mailgun.net'
            : 'https://api.mailgun.net';
        const form = new URLSearchParams({ from: fromHeader, to, subject, html });
        if (settings.replyTo) form.set('h:Reply-To', settings.replyTo);
        const res = await fetch(`${host}/v3/${encodeURIComponent(domain)}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from(`api:${key}`).toString('base64')}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });
        if (!res.ok) throw new Error(`Mailgun API error (${res.status}).`);
        break;
      }
      case 'brevo': {
        const key = (process.env.BREVO_API_KEY || '').trim();
        if (!key) throw new Error('BREVO_API_KEY is not configured in server secrets.');
        const res = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: { 'api-key': key, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sender: { name: fromName, email: fromEmail },
            to: [{ email: to }],
            replyTo: settings.replyTo ? { email: settings.replyTo } : undefined,
            subject,
            htmlContent: html,
          }),
        });
        if (!res.ok) throw new Error(`Brevo API error (${res.status}).`);
        break;
      }
      case 'postmark': {
        const token = (process.env.POSTMARK_SERVER_TOKEN || '').trim();
        if (!token) throw new Error('POSTMARK_SERVER_TOKEN is not configured in server secrets.');
        const res = await fetch('https://api.postmarkapp.com/email', {
          method: 'POST',
          headers: {
            'X-Postmark-Server-Token': token,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            From: fromHeader,
            To: to,
            ReplyTo: settings.replyTo || undefined,
            Subject: subject,
            HtmlBody: html,
          }),
        });
        if (!res.ok) throw new Error(`Postmark API error (${res.status}).`);
        break;
      }
      case 'mailjet': {
        const apiKey = (process.env.MAILJET_API_KEY || '').trim();
        const secretKey = (process.env.MAILJET_SECRET_KEY || '').trim();
        if (!apiKey || !secretKey) {
          throw new Error('MAILJET_API_KEY or MAILJET_SECRET_KEY is not configured.');
        }
        const res = await fetch('https://api.mailjet.com/v3.1/send', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from(`${apiKey}:${secretKey}`).toString('base64')}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            Messages: [
              {
                From: { Email: fromEmail, Name: fromName },
                To: [{ Email: to }],
                Subject: subject,
                HTMLPart: html,
              },
            ],
          }),
        });
        if (!res.ok) throw new Error(`Mailjet API error (${res.status}).`);
        break;
      }
      case 'outlook_graph': {
        const clientId = (process.env.OUTLOOK_GRAPH_CLIENT_ID || '').trim();
        const clientSecret = (process.env.OUTLOOK_GRAPH_CLIENT_SECRET || '').trim();
        const tenantId = (process.env.OUTLOOK_GRAPH_TENANT_ID || '').trim();
        const sender = (process.env.OUTLOOK_GRAPH_SENDER || fromEmail).trim();
        if (!clientId || !clientSecret || !tenantId || !sender) {
          throw new Error('Microsoft Graph Mail API secrets are missing.');
        }
        const tokRes = await fetch(
          `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              client_id: clientId,
              client_secret: clientSecret,
              scope: 'https://graph.microsoft.com/.default',
              grant_type: 'client_credentials',
            }).toString(),
          }
        );
        if (!tokRes.ok) throw new Error(`Microsoft Graph token error (${tokRes.status}).`);
        const tokJson = (await tokRes.json()) as { access_token?: string };
        const mailRes = await fetch(
          `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${tokJson.access_token || ''}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              message: {
                subject,
                body: { contentType: 'HTML', content: html },
                toRecipients: [{ emailAddress: { address: to } }],
              },
              saveToSentItems: false,
            }),
          }
        );
        if (!mailRes.ok) throw new Error(`Microsoft Graph send error (${mailRes.status}).`);
        break;
      }
      default:
        throw new Error(`Unsupported email provider: ${provider}`);
    }
    entry.status = 'sent';
  } catch (err) {
    entry.status = 'failed';
    entry.error = err instanceof Error ? err.message : 'Email delivery failed.';
  }

  onLog(entry);
  return entry;
}
