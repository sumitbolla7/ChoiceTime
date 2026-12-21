import copies from './catalogMirror.json' with { type: 'json' };
import site from './siteMirror.json' with { type: 'json' };
import accounts from './catalogBackups.json' with { type: 'json' };

const ik = 'https://ik.imagekit.io/';
const cloud = 'https://res.cloudinary.com/ekj3ck7y/image/upload/';
const pairs = new Map();
const failures = new Set();
let retryAt = 0;

function register(primary, backup) {
  const pair = { primary, backup };
  pairs.set(primary, pair);
  pairs.set(backup, pair);
  return pair;
}
for (const [path, url] of Object.entries(copies)) {
  const pair = register(url, ik + (accounts[path] || 'sujatha8979') + '/' + path);
  // Home sections and product details can return different legacy account IDs.
  for (const account of ['sujatha8979', 'sumitchoicetime', 'pyd0fawt1', 'sumitbvalorant', 'l6od6mlo3j']) {
    pairs.set(ik + account + '/' + path, pair);
  }
}
for (const [url, primary] of Object.entries(site)) register(primary, url);

// The fragment travels with the stored product URL but is never sent to Cloudinary.
export function withBackup(primary, backup) {
  if (!primary.startsWith(cloud) || !backup.startsWith(ik)) return primary;
  return primary + '#backup=' + encodeURIComponent(backup);
}

function lookup(url) {
  if (pairs.has(url)) return pairs.get(url);
  if (!url.startsWith(cloud) || !url.includes('#backup=')) return;
  try {
    const backup = decodeURIComponent(url.split('#backup=')[1]);
    if (backup.startsWith(ik)) return register(url, backup);
  } catch { return; }
}

export function preferredCatalogUrl(url) {
  const pair = lookup(url);
  if (!pair) return url;
  return failures.size >= 2 && Date.now() < retryAt ? pair.backup : pair.primary;
}

// Retry once before handing off to existing component error handlers.
export function retryCatalogImage(event) {
  const img = event.target;
  if (img?.tagName !== 'IMG') return;
  const current = img.src;
  if (img.dataset.imageFallbackLast === current) return;
  const pair = lookup(current);
  if (!pair) return;
  const { primary, backup } = pair;
  if (img.dataset.catalogRetry === current) {
    delete img.dataset.catalogRetry;
    img.dataset.imageFallbackOriginal = backup;
    img.dataset.imageFallbackLast = current;
    img.dataset.imageFallbackTried = backup;
    return;
  }
  if (current === primary) {
    const now = Date.now();
    if (now >= retryAt) {
      failures.clear();
      retryAt = now + 60000;
    }
    failures.add(primary);
    if (failures.size >= 2) retryAt = now + 5 * 60000;
  }
  event.stopImmediatePropagation();
  img.dataset.catalogRetry = current === primary ? backup : primary;
  img.src = img.dataset.catalogRetry;
  img.addEventListener('load', () => { delete img.dataset.catalogRetry; }, { once: true });
}
