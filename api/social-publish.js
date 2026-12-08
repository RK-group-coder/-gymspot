const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function publishToInstagram({ imageUrl, imageUrls, caption }) {
  const igUserId = process.env.IG_USER_ID;
  const accessToken = process.env.IG_ACCESS_TOKEN || process.env.META_PAGE_ACCESS_TOKEN;

  if (!igUserId || !accessToken) {
    return {
      ok: false,
      error: '尚未設定 IG_USER_ID 或 IG_ACCESS_TOKEN 環境變數'
    };
  }

  const urls = (Array.isArray(imageUrls) && imageUrls.length > 0 ? imageUrls : [imageUrl])
    .filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u))
    .slice(0, 10);

  if (urls.length === 0) {
    return {
      ok: false,
      error: 'Instagram 貼文必須提供公開的 https:// 圖片網址'
    };
  }

  const waitContainer = async (id) => {
    for (let i = 0; i < 6; i++) {
      await sleep(2000);
      const statusRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(id)}?fields=status_code&access_token=${encodeURIComponent(accessToken)}`
      );
      const statusData = await statusRes.json().catch(() => ({}));
      if (statusData?.status_code === 'FINISHED') return true;
      if (statusData?.status_code === 'ERROR') return false;
    }
    return true;
  };

  let creationId = '';

  if (urls.length === 1) {
    // Single image post
    const createParams = new URLSearchParams({
      image_url: urls[0],
      caption: caption || '',
      access_token: accessToken
    });
    const createRes = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media`,
      { method: 'POST', body: createParams }
    );
    const createData = await createRes.json();
    if (!createRes.ok || !createData?.id) {
      return {
        ok: false,
        error: createData?.error?.message || `IG 建立貼文容器失敗 (${createRes.status})`
      };
    }
    creationId = createData.id;
    const ok = await waitContainer(creationId);
    if (!ok) return { ok: false, error: 'IG 圖片處理失敗，請確認圖片為公開 JPG/PNG/WebP' };
  } else {
    // Multi-image Carousel post
    const childIds = [];
    for (const u of urls) {
      const itemParams = new URLSearchParams({
        image_url: u,
        is_carousel_item: 'true',
        access_token: accessToken
      });
      const itemRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media`,
        { method: 'POST', body: itemParams }
      );
      const itemData = await itemRes.json();
      if (itemRes.ok && itemData?.id) {
        childIds.push(itemData.id);
      }
    }
    if (childIds.length === 0) {
      return { ok: false, error: 'IG 輪播圖片建立失敗' };
    }
    await sleep(3000);
    const carouselParams = new URLSearchParams({
      media_type: 'CAROUSEL',
      children: childIds.join(','),
      caption: caption || '',
      access_token: accessToken
    });
    const carouselRes = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media`,
      { method: 'POST', body: carouselParams }
    );
    const carouselData = await carouselRes.json();
    if (!carouselRes.ok || !carouselData?.id) {
      return {
        ok: false,
        error: carouselData?.error?.message || `IG 輪播容器建立失敗 (${carouselRes.status})`
      };
    }
    creationId = carouselData.id;
    await waitContainer(creationId);
  }

  // Step 3: Publish media container
  const pubParams = new URLSearchParams({
    creation_id: creationId,
    access_token: accessToken
  });
  const pubRes = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media_publish`,
    { method: 'POST', body: pubParams }
  );
  const pubData = await pubRes.json();
  if (!pubRes.ok || !pubData?.id) {
    return {
      ok: false,
      error: pubData?.error?.message || `IG 發佈失敗 (${pubRes.status})`
    };
  }

  return { ok: true, id: pubData.id };
}

export async function publishToThreads({ imageUrl, text }) {
  const threadsUserId = process.env.THREADS_USER_ID;
  const accessToken = process.env.THREADS_ACCESS_TOKEN;

  if (!threadsUserId || !accessToken) {
    return {
      ok: false,
      error: '尚未設定 THREADS_USER_ID 或 THREADS_ACCESS_TOKEN 環境變數'
    };
  }

  const hasImage = Boolean(imageUrl && /^https?:\/\//i.test(imageUrl));
  const createParams = new URLSearchParams({
    media_type: hasImage ? 'IMAGE' : 'TEXT',
    text: String(text || '').slice(0, 500),
    access_token: accessToken
  });
  if (hasImage) {
    createParams.set('image_url', imageUrl);
  }

  // Step 1: Create Threads container
  const createRes = await fetch(
    `https://graph.threads.net/v1.0/${encodeURIComponent(threadsUserId)}/threads`,
    { method: 'POST', body: createParams }
  );
  const createData = await createRes.json();
  if (!createRes.ok || !createData?.id) {
    return {
      ok: false,
      error: createData?.error?.message || `Threads 建立貼文失敗 (${createRes.status})`
    };
  }

  const creationId = createData.id;
  if (hasImage) {
    await sleep(3000);
  }

  // Step 2: Publish Threads container
  const pubParams = new URLSearchParams({
    creation_id: creationId,
    access_token: accessToken
  });
  const pubRes = await fetch(
    `https://graph.threads.net/v1.0/${encodeURIComponent(threadsUserId)}/threads_publish`,
    { method: 'POST', body: pubParams }
  );
  const pubData = await pubRes.json();
  if (!pubRes.ok || !pubData?.id) {
    return {
      ok: false,
      error: pubData?.error?.message || `Threads 發佈失敗 (${pubRes.status})`
    };
  }

  return { ok: true, id: pubData.id };
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      igConfigured: Boolean(process.env.IG_USER_ID && (process.env.IG_ACCESS_TOKEN || process.env.META_PAGE_ACCESS_TOKEN)),
      threadsConfigured: Boolean(process.env.THREADS_USER_ID && process.env.THREADS_ACCESS_TOKEN)
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const {
      platforms = ['instagram', 'threads'],
      imageUrl = '',
      imageUrls = [],
      igCaption = '',
      threadsText = ''
    } = req.body || {};

    const results = {};
    const targetList = Array.isArray(platforms) ? platforms : [];

    if (targetList.includes('instagram')) {
      results.instagram = await publishToInstagram({ imageUrl, imageUrls, caption: igCaption });
    }
    if (targetList.includes('threads')) {
      results.threads = await publishToThreads({ imageUrl, text: threadsText });
    }

    const allOk = Object.values(results).length > 0 && Object.values(results).every((r) => r.ok);
    return res.status(allOk ? 200 : 207).json({ ok: allOk, results });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || '發佈過程發生錯誤' });
  }
}

