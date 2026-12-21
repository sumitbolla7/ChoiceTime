import { adminAPI, mediaAPI } from './api';
import { withBackup } from './catalogDelivery';

export const MAX_PRODUCT_IMAGE_BYTES = 1.5 * 1024 * 1024;
const TARGET_MAX_BYTES = MAX_PRODUCT_IMAGE_BYTES;
const INITIAL_MAX_SIDE = 1920;
const MIN_MAX_SIDE = 720;
const MIN_QUALITY = 0.48;
const COMPRESSIBLE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

function computeDrawSize(naturalWidth, naturalHeight, maxSide) {
  let w = naturalWidth;
  let h = naturalHeight;
  if (w <= 0 || h <= 0) return { w: maxSide, h: maxSide };
  if (Math.max(w, h) <= maxSide) return { w, h };
  if (w > h) {
    h = Math.round((h * maxSide) / w);
    w = maxSide;
  } else {
    w = Math.round((w * maxSide) / h);
    h = maxSide;
  }
  return { w: Math.max(1, w), h: Math.max(1, h) };
}

function compressedFile(blob, baseName) {
  const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
  return new File([blob], `${baseName}.${extension}`, {
    type: blob.type,
    lastModified: Date.now(),
  });
}

export const compressImageForUpload = (file) => {
  return new Promise((resolve) => {
    if (file.size <= TARGET_MAX_BYTES || !COMPRESSIBLE_TYPES.has(file.type)) {
      resolve(file);
      return;
    }
    const baseName = file.name.replace(/\.[^.]+$/i, '') || 'image';
    const outputType = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const nw = img.naturalWidth || img.width;
      const nh = img.naturalHeight || img.height;
      const encode = (maxSide, quality) =>
        new Promise((res) => {
          const { w, h } = computeDrawSize(nw, nh, maxSide);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) { res(null); return; }
          ctx.drawImage(img, 0, 0, w, h);
          canvas.toBlob((blob) => res(blob?.type === outputType ? blob : null), outputType, quality);
        });
      (async () => {
        try {
          let maxSide = INITIAL_MAX_SIDE;
          let quality = 0.85;
          let blob = await encode(maxSide, quality);
          if (!blob) { resolve(file); return; }
          while (blob.size > TARGET_MAX_BYTES && quality > MIN_QUALITY + 0.01) {
            quality = Math.max(MIN_QUALITY, quality - 0.07);
            const next = await encode(maxSide, quality);
            if (!next) break;
            blob = next;
          }
          while (blob.size > TARGET_MAX_BYTES && maxSide > MIN_MAX_SIDE) {
            maxSide = Math.floor(maxSide * 0.82);
            const next = await encode(maxSide, quality);
            if (!next) break;
            blob = next;
          }
          resolve(blob.size < file.size ? compressedFile(blob, baseName) : file);
        } catch { resolve(file); }
      })();
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
};

// Get auth token from your backend
const getImageKitAuth = async () => {
  const auth = await mediaAPI.getUploadAuth();
  return { ...auth, publicKey: auth.publicKey || import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY };
};

function validateUploadAuth(auth) {
  if (!auth?.signature || !auth.token || !auth.expire || !auth.publicKey) {
    throw new Error('ImageKit upload authorization is incomplete.');
  }
  return auth;
}

// Product uploads use a server-signed destination. Return photos keep ImageKit.
const uploadImage = async (file, onProgress, getAuth, mirrorProduct = false) => {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Choose an image file.');
  }
  if (/\.(heic|heif)$/i.test(file.name) || /^image\/hei[cf]/i.test(file.type)) {
    throw new Error('Convert this HEIC or HEIF photo to JPEG, PNG, or WebP before uploading.');
  }
  const fileToUpload = await compressImageForUpload(file);
  const auth = await getAuth();
  const cloud = auth.provider === 'cloudinary';
  if (cloud && mirrorProduct) {
    const [main, backup] = await Promise.allSettled([
      sendImage(fileToUpload, onProgress, auth),
      getImageKitAuth().then(credentials => sendImage(fileToUpload, null, credentials)),
    ]);
    if (main.status === 'rejected') {
      if (backup.status === 'rejected') throw main.reason;
      return { ...backup.value, warning: 'Saved to ImageKit only. Cloudinary upload failed.' };
    }
    if (backup.status === 'rejected') {
      return { ...main.value, warning: 'Saved to Cloudinary only. ImageKit backup failed.' };
    }
    return { ...main.value, url: withBackup(main.value.url, backup.value.url) };
  }
  return sendImage(fileToUpload, onProgress, auth);
};

function sendImage(fileToUpload, onProgress, auth) {
  const cloud = auth.provider === 'cloudinary';
  if (!cloud) validateUploadAuth(auth);

  const formData = new FormData();
  formData.append('file', fileToUpload);
  const fields = cloud ? auth.fields : {
    fileName: fileToUpload.name, publicKey: auth.publicKey, signature: auth.signature,
    expire: auth.expire, token: auth.token, folder: '/uploads/',
  };
  for (const [key, value] of Object.entries(fields)) formData.append(key, value);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', cloud ? 'https://api.cloudinary.com/v1_1/' + auth.cloudName + '/image/upload'
      : 'https://upload.imagekit.io/api/v1/files/upload');
    xhr.responseType = 'json';
    xhr.timeout = 90000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const progress = Math.round((event.loaded / event.total) * 100);
        onProgress(progress);
      }
    };
    xhr.onload = () => {
      if (cloud) {
        const url = xhr.response?.secure_url;
        if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.public_id === fields.public_id &&
            url?.startsWith('https://res.cloudinary.com/' + auth.cloudName + '/image/upload/')) {
          resolve({ success: true, url, publicId: fields.public_id });
        } else reject(new Error(xhr.response?.error?.message || 'Cloudinary image upload failed.'));
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.url) {
        const response = xhr.response;
        if (auth.expectedUrlPrefix && !response.url.startsWith(auth.expectedUrlPrefix)) {
          reject(new Error('ImageKit returned an unexpected upload account.'));
          return;
        }
        resolve({
          success: true,
          url: response.url,
          publicId: response.fileId,
        });
      } else {
        reject(new Error(xhr.response?.message || `ImageKit upload failed (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error('Could not connect to the image host.'));
    xhr.ontimeout = () => reject(new Error('Image upload timed out.'));
    xhr.send(formData);
  });
};

export const uploadImageToCloudinary = (file, onProgress) =>
  uploadImage(file, onProgress, getImageKitAuth);

export const uploadProductImage = (file, onProgress) =>
  uploadImage(file, onProgress, async () => {
    try {
      const auth = await adminAPI.getProductImageUploadAuth();
      if (auth.provider === 'cloudinary') return auth;
      return { ...auth, expectedUrlPrefix: 'https://ik.imagekit.io/sumitb9767/uploads/' };
    } catch (error) {
      if (error.response?.status === 404) {
        // Keep uploads working while the backend still exposes only the legacy route.
        const auth = await getImageKitAuth();
        if (!auth.publicKey) throw new Error('The legacy upload public key is missing. Deploy the updated image API or configure VITE_IMAGEKIT_PUBLIC_KEY.');
        return auth;
      }
      throw error;
    }
  }, true);

// Upload video to ImageKit
export const uploadVideoToCloudinary = async (file, onProgress) => {
  const auth = validateUploadAuth(await getImageKitAuth());

  const formData = new FormData();
  formData.append('file', file);
  formData.append('fileName', file.name);
  formData.append('publicKey', auth.publicKey);
  formData.append('signature', auth.signature);
  formData.append('expire', auth.expire);
  formData.append('token', auth.token);
  formData.append('folder', '/videos/');

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', 'https://upload.imagekit.io/api/v1/files/upload');
    xhr.responseType = 'json';
    xhr.timeout = 90000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const progress = Math.round((event.loaded / event.total) * 100);
        onProgress(progress);
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.url) {
        const response = xhr.response;
        resolve({
          success: true,
          url: response.url,
          publicId: response.fileId,
          duration: null,
          format: response.fileType,
        });
      } else {
        reject(new Error(xhr.response?.message || `ImageKit upload failed (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error('Could not connect to ImageKit.'));
    xhr.ontimeout = () => reject(new Error('Video upload timed out.'));
    xhr.send(formData);
  });
};
