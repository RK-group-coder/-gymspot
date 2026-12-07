/**
 * One-time migration script:
 * Moves all Base64 data URLs in `gym_applications.cover_image` and `gym_applications.photos`
 * into Supabase Storage (`gym-photos` public bucket) and replaces them with CDN URLs.
 *
 * Usage:
 *   node scripts/migrate-images-to-storage.mjs
 */
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://jvckxwyvrwmxhikttfvz.supabase.co';

const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2Y2t4d3l2cndteGhpa3R0ZnZ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0ODU3ODMsImV4cCI6MjEwODA2MTc4M30.33rupcxWpjNCOLLCVtvZgL1X5iBSpljBwT5rngpA5k4';

const BUCKET = 'gym-photos';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

function parseDataUrl(dataUrl) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl || '');
  if (!match) return null;
  const contentType = match[1];
  const buffer = Buffer.from(match[2], 'base64');
  const extMap = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif'
  };
  const ext = extMap[contentType.toLowerCase()] || 'jpg';
  return { contentType, buffer, ext };
}

async function uploadDataUrl(dataUrl, pathPrefix, maxRetries = 4) {
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return null;

  const filePath = `${pathPrefix}.${parsed.ext}`;
  let lastError = null;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(filePath, parsed.buffer, {
        contentType: parsed.contentType,
        cacheControl: '31536000',
        upsert: true
      });

    if (!error) {
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(filePath);
      return { url: data.publicUrl, bytes: parsed.buffer.length };
    }

    lastError = error;
    console.warn(`  Retry ${attempt}/${maxRetries} for ${filePath}: ${error.message}`);
    await new Promise((r) => setTimeout(r, attempt * 1500));
  }

  throw new Error(`Upload failed for ${filePath}: ${lastError?.message || 'Unknown error'}`);
}

async function main() {
  console.log('Fetching gym_applications...');
  const { data: rows, error } = await supabase
    .from('gym_applications')
    .select('id, name, cover_image, photos');

  if (error) {
    console.error('Failed to read gym_applications:', error.message);
    process.exit(1);
  }

  console.log(`Found ${rows.length} gym rows.`);
  let totalMigratedImages = 0;
  let totalBytesMoved = 0;

  for (const row of rows) {
    let newCover = row.cover_image || '';
    let newPhotos = Array.isArray(row.photos) ? [...row.photos] : [];
    let changed = false;

    const safeId = String(row.id).replace(/[^a-zA-Z0-9_-]/g, '');

    if (typeof newCover === 'string' && newCover.startsWith('data:image/')) {
      const res = await uploadDataUrl(newCover, `migrated/${safeId}/cover`);
      if (res) {
        newCover = res.url;
        changed = true;
        totalMigratedImages++;
        totalBytesMoved += res.bytes;
        console.log(`  [cover] ${row.name} -> ${(res.bytes / 1024).toFixed(1)} KB`);
      }
    }

    for (let i = 0; i < newPhotos.length; i++) {
      const item = newPhotos[i];
      if (typeof item === 'string' && item.startsWith('data:image/')) {
        const res = await uploadDataUrl(item, `migrated/${safeId}/photo-${i + 1}`);
        if (res) {
          newPhotos[i] = res.url;
          changed = true;
          totalMigratedImages++;
          totalBytesMoved += res.bytes;
          console.log(`  [photo ${i + 1}] ${row.name} -> ${(res.bytes / 1024).toFixed(1)} KB`);
        }
      }
    }

    // Fix broken legacy blob: URLs by promoting first valid photo if available
    if (typeof newCover === 'string' && newCover.startsWith('blob:')) {
      const firstValid = newPhotos.find((p) => typeof p === 'string' && p.startsWith('https://'));
      newCover = firstValid || '';
      changed = true;
      console.log(`  [fix blob cover] ${row.name} -> ${newCover || '(cleared)'}`);
    }

    if (changed) {
      const { error: updErr } = await supabase
        .from('gym_applications')
        .update({ cover_image: newCover, photos: newPhotos })
        .eq('id', row.id);

      if (updErr) {
        console.error(`  Failed to update DB row ${row.id}:`, updErr.message);
      } else {
        console.log(`  Updated DB row: ${row.name}`);
      }
    }
  }

  console.log(
    `\nDone! Migrated ${totalMigratedImages} images (${(totalBytesMoved / 1024 / 1024).toFixed(2)} MB moved out of Postgres into Supabase Storage).`
  );
}

main().catch((err) => {
  console.error('Migration error:', err);
  process.exit(1);
});

