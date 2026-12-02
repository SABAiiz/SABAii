const PUSH_HOSTS = new Set([
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
  'notify.windows.com',
]);

// Send only to browser push services. The subscription path is opaque.
export function normalizePushEndpoint(endpoint) {
  if (typeof endpoint !== 'string') return null;
  let url;
  try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return null;
  const supported = PUSH_HOSTS.has(url.hostname)
    || url.hostname.endsWith('.push.apple.com')
    || url.hostname.endsWith('.notify.windows.com');
  return supported ? url.href : null;
}
