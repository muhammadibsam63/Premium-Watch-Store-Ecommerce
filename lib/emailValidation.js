// Real-email validation for signup / newsletter / staff creation.
//
// Honest scope: DNS checks prove the *domain* can receive mail (MX records,
// or an A/AAAA record as implicit MX per RFC 5321). They cannot prove the
// exact mailbox exists at Gmail/Yahoo/etc. — the emailed verification code
// is the mailbox proof. So: fake/non-existent domain -> clear error before
// any account is created; real domain -> account + code page as before.
import dns from 'dns/promises';

export const EMAIL_MESSAGES = {
  invalid: 'Please enter a valid email address.',
  notExist: 'This email address does not exist. Please check and enter a real email.',
  disposable: 'Please use a real email address — temporary emails are not allowed.',
};

// Well-known disposable / temporary inbox providers (domain + subdomains).
const DISPOSABLE = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org',
  'guerrillamailblock.com', 'sharklasers.com', 'grr.la', 'pokemail.net', 'spam4.me',
  '10minutemail.com', '10minutemail.net', 'tempmail.com', 'temp-mail.org',
  'tempmailo.com', 'tempail.com', 'tempinbox.com', 'mytemp.email', 'tmpmail.org',
  'tmpmail.net', 'mail.tm', 'yopmail.com', 'yopmail.net', 'throwawaymail.com',
  'fakeinbox.com', 'fakemail.net', 'generator.email', 'getnada.com', 'nada.email',
  'trashmail.com', 'trashmail.net', 'maildrop.cc', 'dispostable.com',
  'mintemail.com', 'mailnesia.com', 'mailcatch.com', 'inboxkitten.com',
  'emailondeck.com', 'mohmal.com', 'luxusmail.org', 'disposablemail.com',
  'mail-temp.com', 'e4ward.com', 'anonbox.net', 'burnermail.io', 'inboxbear.com',
  'mailgolem.com', 'spamgourmet.com', 'mailexpire.com', 'tempemail.co',
  'crazymailing.com', 'mailsac.com', 'dropmail.me', 'harakirimail.com',
]);

// Common misspellings of major mailbox providers -> intended domain.
const TYPOS = {
  'gmial.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmal.com': 'gmail.com',
  'gnail.com': 'gmail.com', 'gmaill.com': 'gmail.com', 'gmeil.com': 'gmail.com',
  'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com',
  'gmail.ocm': 'gmail.com', 'gmail.coom': 'gmail.com', 'googlemail.con': 'gmail.com',
  'yaho.com': 'yahoo.com', 'yahho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'ymail.con': 'yahoo.com',
  'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmail.con': 'hotmail.com',
  'hotmail.co': 'hotmail.com', 'hotmaill.com': 'hotmail.com',
  'outlok.com': 'outlook.com', 'outloo.com': 'outlook.com', 'outlook.con': 'outlook.com',
  'outlook.co': 'outlook.com', 'live.con': 'live.com', 'msn.con': 'msn.com',
  'icloud.con': 'icloud.com', 'iclould.com': 'icloud.com', 'iclod.com': 'icloud.com',
  'aol.con': 'aol.com', 'protonmail.con': 'protonmail.com', 'proton.con': 'proton.me',
};

const FORMAT = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

export function parseEmail(raw) {
  const email = String(raw || '').trim().toLowerCase();
  if (!email || email.length > 254 || !FORMAT.test(email)) return null;
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null;
  const labels = domain.split('.');
  const tld = labels[labels.length - 1];
  if (labels.length < 2 || !/^[a-z]{2,}$/.test(tld)) return null;
  if (labels.some((l) => !l || l.length > 63 || l.startsWith('-') || l.endsWith('-'))) return null;
  return { email, local, domain };
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('DNS timeout'), { code: 'ETIMEOUT' })), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Small per-instance cache so repeat signups on one warm instance stay fast.
const cache = new Map(); // domain -> { ok, at }
const CACHE_TTL = 10 * 60 * 1000;

/**
 * Validate that an email address is real enough to send a code to.
 * Returns { ok:true, email } or { ok:false, code, error, suggestion? }.
 * Resolver failures other than ENOTFOUND/ENODATA fail OPEN (allow) — a DNS
 * hiccup must not block real customers; the verification code still proves
 * the mailbox. opts.resolvers is injectable for tests.
 */
export async function validateEmailAddress(raw, opts = {}) {
  const parsed = parseEmail(raw);
  if (!parsed) return { ok: false, code: 'EMAIL_INVALID', error: EMAIL_MESSAGES.invalid };
  const { email, local, domain } = parsed;

  const typo = TYPOS[domain];
  if (typo) {
    const suggestion = `${local}@${typo}`;
    return { ok: false, code: 'EMAIL_TYPO', suggestion, error: `This email looks like a typo. Did you mean ${suggestion}?` };
  }

  if (DISPOSABLE.has(domain) || [...DISPOSABLE].some((d) => domain.endsWith('.' + d))) {
    return { ok: false, code: 'EMAIL_DISPOSABLE', error: EMAIL_MESSAGES.disposable };
  }

  const cached = cache.get(domain);
  if (cached && Date.now() - cached.at < CACHE_TTL && !opts.resolvers) {
    return cached.ok ? { ok: true, email } : { ok: false, code: 'EMAIL_NOT_EXIST', error: EMAIL_MESSAGES.notExist };
  }

  const resolvers = opts.resolvers || dns;
  const timeoutMs = opts.timeoutMs || 3000;
  const log = opts.logger || ((m) => console.warn(m));
  const remember = (ok) => { if (!opts.resolvers) cache.set(domain, { ok, at: Date.now() }); };
  const notExist = () => { remember(false); return { ok: false, code: 'EMAIL_NOT_EXIST', error: EMAIL_MESSAGES.notExist }; };
  const allow = () => { remember(true); return { ok: true, email }; };

  let mx;
  try {
    mx = await withTimeout(resolvers.resolveMx(domain), timeoutMs);
  } catch (e) {
    if (e?.code === 'ENOTFOUND') return notExist(); // domain does not exist
    if (e?.code !== 'ENODATA') {
      // SERVFAIL / timeout / refused etc: resolver problem, not proof the
      // domain is fake. Fail open; the emailed code is the mailbox proof.
      log(`[email-validation] MX lookup failed for ${domain} (${e?.code || e?.message}); allowing signup`);
      return { ok: true, email, dnsUnverified: true };
    }
    mx = null; // ENODATA: domain exists but has no MX -> implicit MX check
  }

  if (Array.isArray(mx) && mx.length) {
    // Null MX (RFC 7505): a single "." exchange means "accepts no mail".
    if (mx.length === 1 && (mx[0].exchange === '.' || mx[0].exchange === '')) return notExist();
    return allow();
  }

  // No MX records: RFC 5321 implicit MX — an A/AAAA record can receive mail.
  let sawDefinitiveNo = false;
  for (const fn of ['resolve4', 'resolve6']) {
    if (typeof resolvers[fn] !== 'function') continue;
    try {
      const addrs = await withTimeout(resolvers[fn](domain), timeoutMs);
      if (Array.isArray(addrs) && addrs.length) return allow();
      sawDefinitiveNo = true;
    } catch (e) {
      if (e?.code === 'ENOTFOUND' || e?.code === 'ENODATA') sawDefinitiveNo = true;
      else {
        log(`[email-validation] ${fn} lookup failed for ${domain} (${e?.code || e?.message}); allowing signup`);
        return { ok: true, email, dnsUnverified: true };
      }
    }
  }
  if (sawDefinitiveNo) return notExist();
  return { ok: true, email, dnsUnverified: true };
}
