// Provider-agnostic transactional mailer for AUREVÉ.
// Preferred: Brevo HTTP API (BREVO_API_KEY). Fallback: Resend (RESEND_API_KEY).
// Sender: EMAIL_FROM, default "AUREVÉ <muhammadibsam63@gmail.com>".
// Every attempt is logged to EmailLogs (provider + status only — never codes/tokens).
// Test capture: when EMAIL_TEST_CAPTURE_FILE is set AND not on Vercel, mail is
// appended as JSON lines to that file instead of being sent (local smoke tests).
import fs from 'fs';

export function parseFrom(raw) {
  const v = (raw || '').trim() || 'AUREVÉ <muhammadibsam63@gmail.com>';
  const m = v.match(/^(.*?)\s*<\s*([^>]+)\s*>$/);
  if (m) return { name: m[1].replace(/^"|"$/g, '') || 'AUREVÉ', email: m[2].trim() };
  return { name: 'AUREVÉ', email: v };
}
export function mailerConfigured() {
  return !!(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY ||
    (process.env.EMAIL_TEST_CAPTURE_FILE && !process.env.VERCEL));
}
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Defence in depth: a logged subject/error must never reveal a live
// verification code, reset token or similar secret to anyone with log access.
export function redactSecrets(s) {
  return String(s ?? '')
    .replace(/\b\d{6}\b/g, '••••••')
    .replace(/([?&](?:token|code)=)[^\s&'"]+/gi, '$1[redacted]')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[redacted]');
}

async function logEmail(entry) {
  try {
    const { EmailLog } = await import('../models/index.js');
    await EmailLog.create({
      ...entry,
      subject: redactSecrets(entry.subject),
      ...(entry.error ? { error: redactSecrets(entry.error) } : {}),
    });
  } catch {}
}

async function sendViaBrevo({ to, subject, html, text }) {
  const from = parseFrom(process.env.EMAIL_FROM);
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: from.name, email: from.email },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      ...(text ? { textContent: text } : {}),
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Brevo ${res.status}${detail ? ': ' + detail.slice(0, 200) : ''}`);
  }
}
async function sendViaResend({ to, subject, html, text }) {
  const from = parseFrom(process.env.EMAIL_FROM);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `${from.name} <${from.email}>`, to: [to], subject, html, ...(text ? { text } : {}) }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Resend ${res.status}${detail ? ': ' + detail.slice(0, 200) : ''}`);
  }
}

export async function sendEmail({ to, template, subject, html, text }) {
  // Test hook: MAILER_FORCE_FAIL=1 simulates a provider failure so the
  // pending-registration mail-failure path can be exercised locally.
  // Env-only (never reachable from request data) and ignored on Vercel, so
  // it cannot affect production even if the variable is set there by mistake.
  if (process.env.MAILER_FORCE_FAIL === '1' && !process.env.VERCEL) {
    await logEmail({ to, template, subject, status: 'failed', provider: 'forced-fail', error: 'Simulated mail failure (MAILER_FORCE_FAIL)' });
    return { sent: false, reason: 'failed', error: 'Simulated mail failure (MAILER_FORCE_FAIL)' };
  }
  if (process.env.EMAIL_TEST_CAPTURE_FILE && !process.env.VERCEL) {
    try {
      fs.appendFileSync(process.env.EMAIL_TEST_CAPTURE_FILE,
        JSON.stringify({ to, template, subject, html, text: text || '', at: new Date().toISOString() }) + '\n');
    } catch {}
    await logEmail({ to, template, subject, status: 'sent', provider: 'test-capture' });
    return { sent: true, provider: 'test-capture' };
  }
  const providers = [];
  if (process.env.BREVO_API_KEY) providers.push(['brevo', sendViaBrevo]);
  if (process.env.RESEND_API_KEY) providers.push(['resend', sendViaResend]);
  if (!providers.length) {
    await logEmail({ to, template, subject, status: 'not_configured', error: 'No email provider configured (BREVO_API_KEY / RESEND_API_KEY)' });
    return { sent: false, reason: 'not_configured' };
  }
  let lastError = null;
  for (const [name, fn] of providers) {
    try {
      await fn({ to, subject, html, text });
      await logEmail({ to, template, subject, status: 'sent', provider: name });
      return { sent: true, provider: name };
    } catch (e) {
      lastError = e;
      await logEmail({ to, template, subject, status: 'failed', provider: name, error: String(e.message || e).slice(0, 300) });
    }
  }
  return { sent: false, reason: 'failed', error: String(lastError?.message || lastError || 'send failed') };
}

// ---- Branded templates (Emerald Royal) ----
export function emailShell(title, bodyHtml) {
  return `<!doctype html><html><body style="margin:0;padding:0;background:#031B15;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#031B15;padding:36px 16px;">
<tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#063D32;border:1px solid rgba(214,179,106,.45);border-radius:18px;overflow:hidden;">
<tr><td style="padding:34px 40px 8px;text-align:center;">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:30px;letter-spacing:8px;color:#F4EFE4;">AUREVÉ</div>
<div style="font-family:Arial,sans-serif;font-size:10px;letter-spacing:4px;color:#D6B36A;margin-top:6px;">TIMELESS BY DESIGN</div>
<div style="width:64px;height:1px;background:#D6B36A;margin:20px auto 0;"></div>
</td></tr>
<tr><td style="padding:18px 40px 8px;text-align:center;">
<h1 style="font-family:Georgia,serif;font-weight:500;font-size:24px;color:#F4EFE4;margin:0;">${esc(title)}</h1>
</td></tr>
<tr><td style="padding:10px 40px 30px;font-family:Arial,sans-serif;font-size:15px;line-height:1.75;color:#E9E2D0;">
${bodyHtml}
</td></tr>
<tr><td style="padding:20px 40px 30px;border-top:1px solid rgba(214,179,106,.3);text-align:center;font-family:Arial,sans-serif;font-size:12px;line-height:1.8;color:#A9B1AA;">
AUREVÉ WATCHES · TIMELESS BY DESIGN<br/>
<a href="mailto:muhammadibsam63@gmail.com" style="color:#D6B36A;text-decoration:none;">muhammadibsam63@gmail.com</a> ·
<a href="https://wa.me/923228742404" style="color:#D6B36A;text-decoration:none;">WhatsApp 03228742404</a> ·
<a href="https://www.instagram.com/muhammad_ibsam_09/" style="color:#D6B36A;text-decoration:none;">@muhammad_ibsam_09</a>
</td></tr>
</table>
</td></tr></table></body></html>`;
}

function goldButton(href, label) {
  return `<p style="text-align:center;margin:26px 0;"><a href="${esc(href)}" style="display:inline-block;background:linear-gradient(135deg,#D6B36A,#E8CC91);color:#241a05;font-family:Arial,sans-serif;font-weight:bold;font-size:13px;letter-spacing:2px;text-decoration:none;padding:15px 34px;border-radius:999px;">${esc(label)}</a></p>`;
}

export function verificationEmail({ name, code, link }) {
  const first = esc((name || '').split(' ')[0] || 'there');
  const spaced = String(code).split('').join('  ');
  const html = emailShell('Verify Your Email', `
<p style="margin:0 0 14px;">Dear ${first},</p>
<p style="margin:0 0 6px;">Welcome to AUREVÉ. Enter this verification code to confirm your email address and unlock checkout:</p>
<p style="text-align:center;margin:24px 0 8px;"><span style="display:inline-block;font-family:'Courier New',monospace;font-size:38px;font-weight:bold;letter-spacing:6px;color:#E8CC91;background:#031B15;border:1px solid rgba(214,179,106,.55);border-radius:14px;padding:16px 28px;">${esc(spaced)}</span></p>
<p style="text-align:center;margin:0 0 6px;color:#A9B1AA;font-size:13px;">This code expires in <strong style="color:#E9E2D0;">10 minutes</strong>. Never share it with anyone — AUREVÉ will never ask for it.</p>
<p style="margin:18px 0 0;text-align:center;">Prefer one tap? Use the secure link instead (valid for 60 minutes):</p>
${goldButton(link, 'VERIFY MY EMAIL')}
<p style="margin:0;color:#A9B1AA;font-size:13px;">If you did not create an AUREVÉ account, you can safely ignore this email.</p>`);
  const text = `Dear ${name || 'there'},\n\nWelcome to AUREVÉ. Your email verification code is: ${code}\nIt expires in 10 minutes. Never share it with anyone.\n\nOr verify with this secure link (valid 60 minutes):\n${link}\n\nIf you did not create an AUREVÉ account, ignore this email.\n\nAUREVÉ WATCHES — TIMELESS BY DESIGN\nmuhammadibsam63@gmail.com · WhatsApp 03228742404 · Instagram @muhammad_ibsam_09`;
  // Code lives in the body only — never in the subject (subjects get logged).
  return { subject: 'Your AUREVÉ verification code', html, text };
}

export function resetEmail({ name, link }) {
  const first = esc((name || '').split(' ')[0] || 'there');
  const html = emailShell('Reset Your Password', `
<p style="margin:0 0 14px;">Dear ${first},</p>
<p style="margin:0;">We received a request to reset your AUREVÉ password. Use the secure button below within <strong>one hour</strong> to choose a new password.</p>
${goldButton(link, 'RESET MY PASSWORD')}
<p style="margin:0;color:#A9B1AA;font-size:13px;">If you did not request this, ignore this email — your password stays unchanged. Never share this link with anyone.</p>`);
  const text = `Dear ${name || 'there'},\n\nReset your AUREVÉ password with this secure link (valid one hour):\n${link}\n\nIf you did not request this, ignore this email.\n\nAUREVÉ WATCHES — TIMELESS BY DESIGN`;
  return { subject: 'Reset your AUREVÉ password', html, text };
}

export function welcomeEmail({ name, appUrl }) {
  const first = esc((name || '').split(' ')[0] || 'there');
  const html = emailShell('Welcome to the House', `
<p style="margin:0 0 14px;">Dear ${first},</p>
<p style="margin:0;">Your email is verified and your AUREVÉ account is complete. The boutique is yours — explore the collections, or compose a timepiece of your own in Build Your Watch.</p>
${goldButton(`${appUrl}/shop`, 'EXPLORE THE COLLECTION')}
<p style="margin:0;color:#A9B1AA;font-size:13px;">Timeless by design.</p>`);
  const text = `Dear ${name || 'there'},\n\nYour email is verified and your AUREVÉ account is complete.\nExplore: ${appUrl}/shop\n\nAUREVÉ WATCHES — TIMELESS BY DESIGN`;
  return { subject: 'Welcome to AUREVÉ — your email is verified', html, text };
}
