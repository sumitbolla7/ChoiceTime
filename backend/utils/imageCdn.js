const MIRRORED_IMAGEKIT_ACCOUNTS = new Set(['sujatha8979', 'pyd0fawt1', 'sumitbvalorant', 'l6od6mlo3j']);

export function rewriteIkUrl(url) {
  if (typeof url !== 'string') return url;
  const source = /^https:\/\/ik\.imagekit\.io\/([^/]+)\//.exec(url)?.[1];
  if (!MIRRORED_IMAGEKIT_ACCOUNTS.has(source)) return url;
  const account = process.env.IMAGEKIT_DELIVERY_ACCOUNT || 'sujatha8979';
  return url.replace(/ik\.imagekit\.io\/[^/]+\//, `ik.imagekit.io/${account}/`);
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
