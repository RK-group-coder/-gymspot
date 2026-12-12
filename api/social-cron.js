import { publishToInstagram, publishToThreads } from './social-publish.js';

export default async function handler(req, res) {
  // Allow Vercel Cron (GET) or authorized manual trigger
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && req.headers.authorization !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const supabaseUrl =
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    'https://jvckxwyvrwmxhikttfvz.supabase.co';
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2Y2t4d3l2cndteGhpa3R0ZnZ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0ODU3ODMsImV4cCI6MjEwODA2MTc4M30.33rupcxWpjNCOLLCVtvZgL1X5iBSpljBwT5rngpA5k4';

  const nowIso = new Date().toISOString();
  const queryUrl = `${supabaseUrl}/rest/v1/social_posts?status=eq.scheduled&scheduled_at=lte.${encodeURIComponent(nowIso)}&order=scheduled_at.asc&limit=5`;

  try {
    const fetchRes = await fetch(queryUrl, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`
      }
    });

    if (!fetchRes.ok) {
      return res.status(200).json({ processed: 0, note: 'social_posts table not ready or empty' });
    }

    const duePosts = await fetchRes.json();
    if (!Array.isArray(duePosts) || duePosts.length === 0) {
      return res.status(200).json({ processed: 0, message: 'No due posts' });
    }

    const summary = [];
    for (const post of duePosts) {
      const rowImages = Array.isArray(post.publish_result?.imageUrls) && post.publish_result.imageUrls.length > 0
        ? post.publish_result.imageUrls
        : (post.image_url ? [post.image_url] : []);
      const hasIgText = Boolean((post.ig_caption || '').trim());
      const hasThreadsText = Boolean((post.threads_text || '').trim());
      const hasImages = rowImages.length > 0;

      // 依實際填寫內容決定要發佈的平台，避免純 Threads 文字貼文誤觸 IG 沒圖報錯
      const platforms = [];
      if (hasIgText || (hasImages && !hasThreadsText)) platforms.push('instagram');
      if (hasThreadsText) platforms.push('threads');
      if (platforms.length === 0) continue;

      const results = {};

      if (platforms.includes('instagram')) {
        results.instagram = await publishToInstagram({
          imageUrl: rowImages[0] || post.image_url,
          imageUrls: rowImages,
          caption: post.ig_caption
        });
      }
      if (platforms.includes('threads')) {
        results.threads = await publishToThreads({
          imageUrl: rowImages[0] || post.image_url,
          imageUrls: rowImages,
          text: post.threads_text
        });
      }

      const allOk = Object.values(results).every((r) => r.ok);
      const errors = Object.entries(results)
        .filter(([, r]) => !r.ok)
        .map(([k, r]) => `${k}: ${r.error}`)
        .join(' | ');

      await fetch(`${supabaseUrl}/rest/v1/social_posts?id=eq.${encodeURIComponent(post.id)}`, {
        method: 'PATCH',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          platforms,
          status: allOk ? 'published' : 'failed',
          published_at: allOk ? new Date().toISOString() : null,
          publish_result: { ...results, imageUrls: rowImages },
          error_message: errors || null
        })
      });

      summary.push({ id: post.id, ok: allOk, errors });
    }

    return res.status(200).json({ processed: summary.length, summary });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Cron execution failed' });
  }
}

