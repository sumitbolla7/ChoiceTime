import copies from './catalogMirror.json' with { type: 'json' };
import site from './siteMirror.json' with { type: 'json' };

const source = 'https://ik.imagekit.io/sujatha8979/';
const originals = new Map(Object.entries(copies).map(([path, url]) => [url, source + path]));
for (const [url, backup] of Object.entries(site)) originals.set(backup, url);
const failures = new Set();
let retryAt = 0;

function mirror(url) {
  if (!url.startsWith(source)) return site[url];
  const path = url.slice(source.length).split(/[?#]/)[0];
  return Object.hasOwn(copies, path) ? copies[path] : undefined;
}

export function preferredCatalogUrl(url) {
  if (failures.size < 2 || Date.now() >= retryAt) return url;
  return mirror(url) || url;
}

// Capture before React runs individual placeholder handlers. A direct retry
// also covers components that display an API URL without a helper.
export function retryCatalogImage(event) {
  const img = event.target;
  if (img?.tagName !== 'IMG') return;
  const current = img.src;
  const backup = mirror(current);
  const original = originals.get(current);
  if (!backup && !original) return;
  if (original?.startsWith(source)) {
    failures.clear();
    retryAt = 0;
  }
  if (img.dataset.catalogRetry === current) {
    delete img.dataset.catalogRetry;
    if (original) {
      // Both failed. Resume the existing ImageKit fallback chain.
      img.dataset.imageFallbackOriginal = original;
      img.dataset.imageFallbackLast = current;
      img.dataset.imageFallbackTried = original;
    }
    return;
  }
  if (backup && current.startsWith(source)) {
    const now = Date.now();
    if (now >= retryAt) {
      failures.clear();
      retryAt = now + 60000;
    }
    failures.add(current);
    if (failures.size >= 2) retryAt = now + 5 * 60000;
  }
  event.stopImmediatePropagation();
  img.dataset.catalogRetry = backup || original;
  img.src = backup || original;
  img.addEventListener('load', () => { delete img.dataset.catalogRetry; }, { once: true });
}
