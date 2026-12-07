import { supabase } from './supabase';

export const GYM_PHOTOS_BUCKET = 'gym-photos';

/**
 * Compress an image File to WebP (with JPEG fallback) via HTML5 Canvas.
 * Returns { blob, dataUrl, ext, contentType } or null if unsupported (e.g. HEIC).
 */
export function compressImageFile(file, maxDimension = 1200, quality = 0.8) {
  return new Promise((resolve) => {
    if (
      !file ||
      /\.(heic|heif)$/i.test(file.name || '') ||
      file.type === 'image/heic' ||
      file.type === 'image/heif'
    ) {
      resolve(null);
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // Prefer WebP (~40-60KB); fallback to JPEG if browser lacks WebP encoding
        let contentType = 'image/webp';
        let ext = 'webp';
        let dataUrl = canvas.toDataURL('image/webp', quality);
        if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
          contentType = 'image/jpeg';
          ext = 'jpg';
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (canvas.toBlob) {
          canvas.toBlob(
            (blob) => {
              resolve({ blob, dataUrl, ext, contentType });
            },
            contentType,
            quality
          );
        } else {
          resolve({ blob: null, dataUrl, ext, contentType });
        }
      };
      img.onerror = () => resolve(null);
      img.src = ev.target?.result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

/**
 * Compress an image file and upload it to Supabase Storage (`gym-photos` bucket).
 * Returns the public CDN URL on success, or falls back to compressed dataUrl if Storage is unavailable.
 */
export async function uploadGymImageToStorage(file, folder = 'gyms', maxDimension = 1200, quality = 0.8) {
  const compressed = await compressImageFile(file, maxDimension, quality);
  if (!compressed || !compressed.dataUrl) return null;

  if (!compressed.blob) {
    return compressed.dataUrl;
  }

  try {
    const rand = Math.random().toString(36).slice(2, 9);
    const safeFolder = String(folder || 'gyms').replace(/[^a-zA-Z0-9_-]/g, '');
    const filePath = `${safeFolder}/${Date.now()}-${rand}.${compressed.ext}`;

    const { error } = await supabase.storage
      .from(GYM_PHOTOS_BUCKET)
      .upload(filePath, compressed.blob, {
        contentType: compressed.contentType,
        cacheControl: '31536000',
        upsert: false
      });

    if (error) {
      console.warn('[GYMspot] Storage upload fallback to dataUrl:', error.message);
      return compressed.dataUrl;
    }

    const { data } = supabase.storage.from(GYM_PHOTOS_BUCKET).getPublicUrl(filePath);
    return data?.publicUrl || compressed.dataUrl;
  } catch (err) {
    console.warn('[GYMspot] Storage upload exception, fallback to dataUrl:', err);
    return compressed.dataUrl;
  }
}

