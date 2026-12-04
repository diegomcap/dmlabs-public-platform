/**
 * Verified Cloudflare Access origin-side identity.
 * Never trust a request-supplied email or unverified JWT claims.
 * Signature, issuer, audience, expiration and an explicit email allowlist are mandatory.
 */
import { createHash } from 'node:crypto';

export function cloudflareConfig({teamDomain, audience, allowedEmails}) {
  if (typeof teamDomain !== 'string' || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(teamDomain))
    throw Error('ACCESS_TEAM_DOMAIN must be https://<team>.cloudflareaccess.com');
  if (typeof audience !== 'string' || !/^[a-f0-9]{64}$/i.test(audience))
    throw Error('ACCESS_AUD must be the 64-character Application Audience (AUD) tag');
  const emails = allowedEmails instanceof Set ? allowedEmails : new Set();
  if (!emails.size || [...emails].some(x => typeof x !== 'string' || x !== x.trim().toLowerCase() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)))
    throw Error('ALLOWED_EMAILS must contain normalized explicit email addresses');
  return {teamDomain, audience, emails};
}

export async function verifyAccessAssertion({assertion, verifyJwt, keys, config}) {
  if (typeof assertion !== 'string' || assertion.length < 50 || assertion.length > 10000) return null;
  try {
    const {payload} = await verifyJwt(assertion, keys, {
      issuer: config.teamDomain,
      audience: config.audience,
      algorithms: ['RS256']
    });
    if (!payload || typeof payload.sub !== 'string' || !payload.sub ||
        typeof payload.email !== 'string' || !config.emails.has(payload.email.toLowerCase()) ||
        !Number.isSafeInteger(payload.exp) || payload.exp * 1000 <= Date.now()) return null;
    // Bind allocation to THIS signed Access assertion, not just email + expiry.
    // Two distinct logins belonging to the same account must not share a sandbox.
    const sessionId = createHash('sha256').update(assertion).digest('hex');
    return { user: payload.email.toLowerCase(), exp: payload.exp * 1000, loginId: sessionId };
  } catch {
    return null;
  }
}
