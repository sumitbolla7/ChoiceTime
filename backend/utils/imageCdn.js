const MIRRORED_IMAGEKIT_ACCOUNTS = new Set(['sujatha8979', 'pyd0fawt1', 'sumitbvalorant', 'l6od6mlo3j']);
const FILES_MISSING_FROM_PRIMARY = new Set([
  'dvhsjdjt8c7l1jxf2x0m_PmxJgKhtL_J5gdhiC5D.jpg',
  'hqhw9vedqnejpatabeg8_lRfirb4a1t_3w-rf1_vh.jpg',
  'ib1ugfqndnzni3uvuytk_6a6GmyXss_jW2OQKO1f.jpg',
]);

export function rewriteIkUrl(url) {
  if (typeof url !== 'string') return url;
  const source = /^https:\/\/ik\.imagekit\.io\/([^/]+)\//.exec(url)?.[1];
  if (!MIRRORED_IMAGEKIT_ACCOUNTS.has(source)) return url;
  const account = process.env.IMAGEKIT_DELIVERY_ACCOUNT || 'sujatha8979';
  const path = url.slice(`https://ik.imagekit.io/${source}/`.length).split('?')[0];
  const deliveryAccount = account === 'sujatha8979' && FILES_MISSING_FROM_PRIMARY.has(path)
    ? 'sumitchoicetime'
    : account;
  return url.replace(/ik\.imagekit\.io\/[^/]+\//, `ik.imagekit.io/${deliveryAccount}/`);
}

function rewriteVariants(variants) {
  if (!Array.isArray(variants)) return variants;
  return variants.map((variant) => {
    if (!variant || typeof variant !== 'object') return variant;
    return {
      ...variant,
      image: rewriteIkUrl(variant.image),
      images: Array.isArray(variant.images) ? variant.images.map(rewriteIkUrl) : variant.images,
    };
  });
}

export function rewriteProductImages(product) {
  if (!product || typeof product !== 'object') return product;
  if (process.env.IMAGEKIT_DELIVERY_ONLY === 'true') {
    const details = product.productDetails;
    return {
      ...product,
      image: rewriteIkUrl(product.image),
      thumbnail: rewriteIkUrl(product.thumbnail),
      images: Array.isArray(product.images) ? product.images.map(rewriteIkUrl) : product.images,
      colorVariants: rewriteVariants(product.colorVariants),
      ...(Array.isArray(details?.colorVariants) && {
        productDetails: { ...details, colorVariants: rewriteVariants(details.colorVariants) },
      }),
    };
  }
  // Color uploads can be stored in a different account from the mirrored catalog.
  const colorImages = new Set(
    [product.colorVariants, product.productDetails?.colorVariants].flatMap((variants) =>
      Array.isArray(variants)
        ? variants.flatMap((variant) => [
            variant?.image,
            ...(Array.isArray(variant?.images) ? variant.images : []),
          ])
        : []
    )
  );
  const deliveryUrl = (url) => colorImages.has(url) ? url : rewriteIkUrl(url);
  return {
    ...product,
    image: deliveryUrl(product.image),
    thumbnail: deliveryUrl(product.thumbnail),
    images: Array.isArray(product.images) ? product.images.map(deliveryUrl) : product.images,
  };
}
