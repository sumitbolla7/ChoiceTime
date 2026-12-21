import { preferredCatalogUrl } from './catalogDelivery';

// Generate a simple SVG placeholder as data URI
export const getPlaceholderImage = (width = 400, height = 400) => {
  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#f3f4f6"/><text x="50%" y="50%" font-family="Arial, sans-serif" font-size="14" fill="#9ca3af" text-anchor="middle" dy=".3em">No Image</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

/**
 * Image CDN routing:
 * Try legacy catalog mirrors for known mirrored accounts before showing a placeholder.
 */

const configuredEndpoint = import.meta.env.VITE_IMAGEKIT_URL_ENDPOINT;
const deliveryAccount = import.meta.env.VITE_IMAGEKIT_DELIVERY_ONLY === 'true'
  ? /^https:\/\/ik\.imagekit\.io\/([\w-]+)\/?$/.exec(configuredEndpoint || '')?.[1]
  : undefined;
const IK_ACCOUNTS = [
  'sujatha8979',
  'sumitchoicetime',
  'pyd0fawt1',
  'sumitbvalorant',
  'l6od6mlo3j',
];

function getIkAccount(src) {
  const m = String(src).match(/^https:\/\/ik\.imagekit\.io\/([^/]+)\//);
  return m ? m[1] : '';
}

function swapIkAccount(src, newAccount) {
  return String(src).replace(/ik\.imagekit\.io\/[^/]+\//, `ik.imagekit.io/${newAccount}/`);
}

function fileNameFromSrc(src) {
  const name = String(src).split('?')[0].split('/').pop() || '';
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/** Select a verified Cloudinary copy before applying legacy delivery routing. */
export const getLiveImageUrl = (src) => {
  if (!src || typeof src !== 'string') return src;
  const preferred = preferredCatalogUrl(src);
  if (preferred !== src) return preferred;
  if (deliveryAccount && src.startsWith('https://i.ibb.co/')) {
    return src.replace('https://i.ibb.co/', `https://ik.imagekit.io/${deliveryAccount}/site/imgbb/`);
  }
  return src;
};

function extraPathsForAccount(src, account) {
  const fileName = fileNameFromSrc(src);
  if (!fileName) return [];
  return [
    `https://ik.imagekit.io/${account}/${encodeURIComponent(fileName)}`,
    `https://ik.imagekit.io/${account}/uploads/${encodeURIComponent(fileName)}`,
  ];
}

export const handleImageError = (event, width = 400, height = 400) => {
  const img = event.currentTarget || event.target;
  const current = img?.src || '';
  if (!current || current.startsWith('data:image/svg+xml')) return;

  const fallbackInProgress = img.dataset.imageFallbackLast === current;
  const original = fallbackInProgress ? img.dataset.imageFallbackOriginal : current;
  const tried = new Set(fallbackInProgress ? img.dataset.imageFallbackTried.split('|') : []);
  tried.add(current);

  const account = getIkAccount(original);
  const mirrored = IK_ACCOUNTS.includes(account);
  const candidates = mirrored ? IK_ACCOUNTS.map((candidate) => swapIkAccount(original, candidate)) : [];
  const mirroredImgbbPrefix = deliveryAccount && `https://ik.imagekit.io/${deliveryAccount}/site/imgbb/`;
  if (mirroredImgbbPrefix && original.startsWith(mirroredImgbbPrefix)) {
    candidates.unshift(original.replace(mirroredImgbbPrefix, 'https://i.ibb.co/'));
  }
  if (mirrored && !deliveryAccount) {
    candidates.push(...IK_ACCOUNTS.flatMap((candidate) => extraPathsForAccount(original, candidate)));
    const publicId = fileNameFromSrc(original).split('.')[0].split('_')[0];
    if (publicId.length > 3) {
      candidates.push('https://res.cloudinary.com/dndqnoxqg/image/upload/' + encodeURIComponent(publicId) + '.jpg');
    }
  }

  const next = candidates.find((candidate) => !tried.has(candidate));
  if (next) {
    img.dataset.imageFallbackOriginal = original;
    img.dataset.imageFallbackTried = [...tried].join('|');
    img.src = next;
    img.dataset.imageFallbackLast = img.src;
    return;
  }
  img.src = getPlaceholderImage(width, height);
};
