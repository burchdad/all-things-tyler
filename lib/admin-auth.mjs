import { createClerkClient } from '@clerk/backend';

// These are deployment configuration values, never supplied by the browser.
// Authorization is separate from Clerk authentication; only named, verified accounts may administer.
export function readAdminConfig(env = process.env) {
  const publishableKey = env.CLERK_PUBLISHABLE_KEY || env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const secretKey = env.CLERK_SECRET_KEY;
  const origins = (env.ADMIN_AUTH_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean);
  const emails = new Set((env.ADMIN_AUTH_EMAILS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean));
  if (!publishableKey || !secretKey || !origins.length || !emails.size) return null;
  if (origins.some(origin => { try { const u = new URL(origin); return u.origin !== origin || u.protocol !== 'https:'; } catch { return true; } })) return null;
  // Never accept development identity credentials in a production deployment.
  if (!/^pk_(test|live)_/.test(publishableKey) || !/^sk_(test|live)_/.test(secretKey)) return null;
  if (publishableKey.split('_')[1] !== secretKey.split('_')[1]) return null;
  if (env.VERCEL_ENV === 'production' && !publishableKey.startsWith('pk_live_')) return null;
  return { publishableKey, secretKey, origins, emails };
}

export function verifiedAdminEmail(user, allowedEmails) {
  if (!user || user.banned || user.locked || !user.primaryEmailAddressId) return null;
  const primary = user.emailAddresses?.find(email => email.id === user.primaryEmailAddressId);
  if (primary?.verification?.status !== 'verified' || typeof primary.emailAddress !== 'string') return null;
  const email = primary.emailAddress.trim().toLowerCase();
  return allowedEmails.has(email) ? email : null;
}

export async function requireAdmin(req, res, { env = process.env, clientFactory = createClerkClient } = {}) {
  const unauthorized = () => { res.status(401).json({ error: 'Sign in to continue.' }); return null; };
  const forbidden = () => { res.status(403).json({ error: 'This account is not authorized for directory administration.' }); return null; };
  const unavailable = () => { res.status(503).json({ error: 'Admin authentication is unavailable.' }); return null; };
  res.setHeader('Cache-Control', 'no-store');
  const config = readAdminConfig(env);
  if (!config) return unavailable();
  const authorization = req.headers.authorization;
  if (typeof authorization !== 'string' || !/^Bearer [^\s]+$/.test(authorization)) return unauthorized();
  // Require requests to use one of the explicitly configured deployment hosts.
  const origin = config.origins.find(o => new URL(o).host === req.headers.host);
  if (!origin || (req.headers.origin && req.headers.origin !== origin)) return forbidden();
  try {
    const client = clientFactory({secretKey: config.secretKey, publishableKey: config.publishableKey});
    const request = new Request(origin + '/api/admin', {headers: {Authorization: authorization}});
    const state = await client.authenticateRequest(request, {authorizedParties: config.origins, acceptsToken: 'session_token'});
    if (!state.isAuthenticated) return unauthorized();
    const auth = state.toAuth();
    if (!auth.userId || !auth.sessionId) return unauthorized();
    // Read canonical user record instead of trusting a user-supplied or unsigned email.
    const user = await client.users.getUser(auth.userId);
    const email = verifiedAdminEmail(user, config.emails);
    if (!email) return forbidden();
    return { userId: auth.userId, email };
  } catch {
    // Never include tokens, provider error bodies, secrets, or private member information in logs.
    return unavailable();
  }
}
