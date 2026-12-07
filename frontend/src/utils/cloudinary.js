import { adminAPI, mediaAPI } from './api';

export const MAX_PRODUCT_IMAGE_BYTES = 1.5 * 1024 * 1024;
const TARGET_MAX_BYTES = MAX_PRODUCT_IMAGE_BYTES;
const INITIAL_MAX_SIDE = 1920;
const MIN_MAX_SIDE = 720;
const MIN_QUALITY = 0.48;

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

function blobToJpegFile(blob, baseName) {
  return new File([blob], `${baseName}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });
}

export const compressImageForUpload = (file) => {
  return new Promise((resolve) => {
    if (file.size <= TARGET_MAX_BYTES || !['image/jpeg', 'image/jpg'].includes(file.type)) {
      resolve(file);
      return;
    }
    const baseName = file.name.replace(/\.[^.]+$/i, '') || 'image';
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
          canvas.toBlob((blob) => res(blob), 'image/jpeg', quality);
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
          resolve(blob.size < file.size ? blobToJpegFile(blob, baseName) : file);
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

// Upload image to ImageKit
const uploadImage = async (file, onProgress, getAuth, expectedUrlPrefix) => {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Choose an image file.');
  }
  const fileToUpload = await compressImageForUpload(file);
  const auth = validateUploadAuth(await getAuth());

  const formData = new FormData();
  formData.append('file', fileToUpload);
  formData.append('fileName', fileToUpload.name);
  formData.append('publicKey', auth.publicKey);
  formData.append('signature', auth.signature);
  formData.append('expire', auth.expire);
  formData.append('token', auth.token);
  formData.append('folder', '/uploads/');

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
        if (expectedUrlPrefix && !response.url.startsWith(expectedUrlPrefix)) {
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
    xhr.onerror = () => reject(new Error('Could not connect to ImageKit.'));
    xhr.ontimeout = () => reject(new Error('Image upload timed out.'));
    xhr.send(formData);
  });
};

export const uploadImageToCloudinary = (file, onProgress) =>
  uploadImage(file, onProgress, getImageKitAuth);

export const uploadProductImage = (file, onProgress) =>
  uploadImage(file, onProgress, async () => {
    try {
      return await adminAPI.getProductImageUploadAuth();
    } catch (error) {
      if (error.response?.status === 404) {
        throw new Error('The API is missing the product image upload route. Deploy the updated backend.');
      }
      throw error;
    }
  }, 'https://ik.imagekit.io/sumitb9767/uploads/');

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
