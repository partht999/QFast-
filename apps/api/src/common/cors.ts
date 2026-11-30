/**
 * Browser origins allowed to call the API with credentials.
 * CORS_ORIGINS is a comma-separated list; FRONTEND_URL is always included.
 * In development, localhost and private-LAN origins on any port are allowed so
 * tablets on the same Wi-Fi can reach a dev server.
 */
export function allowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const list = [env.FRONTEND_URL, ...(env.CORS_ORIGINS || '').split(',')]
    .map((value) => (value || '').trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return Array.from(new Set(list));
}

const DEV_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

export function originIsAllowed(
  origin: string | undefined,
  allowed: string[],
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  // Non-browser clients (curl, server-to-server, partner webhooks) send no Origin.
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, '');
  if (allowed.includes(normalized)) return true;
  return env.NODE_ENV !== 'production' && DEV_ORIGIN.test(normalized);
}
