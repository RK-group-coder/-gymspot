import {
  SITE_ORIGIN,
  TAIWAN_SEO_CITIES,
  normalizeCityName,
  findCityBySlug,
  findCityByName,
  findDistrictBySlug,
  escapeHtml,
  fetchApprovedGymsForSeo
} from './_seoData.js';

function renderShell({ title, description, canonicalUrl, ogImage, jsonLd, bodyHtml }) {
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const safeCanonical = escapeHtml(canonicalUrl);
  const safeOg = escapeHtml(ogImage || `${SITE_ORIGIN}/og-image.jpg?v=2`);

  return `<!doctype html>
<html lang="zh-TW">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="icon" type="image/png" href="/favicon.png?v=2" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />
  <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />
  <link rel="canonical" href="${safeCanonical}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="肌動組 GYMspot" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:url" content="${safeCanonical}" />
  <meta property="og:image" content="${safeOg}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDesc}" />
  <meta name="twitter:image" content="${safeOg}" />
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-43ZXY4TCF1"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-43ZXY4TCF1');
  </script>
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif; background: #000000; color: #f8fafc; line-height: 1.65; }
    a { color: inherit; text-decoration: none; }
    .nav { position: sticky; top: 0; z-index: 20; background: rgba(0,0,0,0.92); backdrop-filter: blur(10px); border-bottom: 1px solid #1f2937; padding: 14px 20px; display: flex; justify-content: space-between; align-items: center; }
    .brand { font-size: 18px; font-weight: 900; letter-spacing: -0.02em; display: flex; align-items: center; gap: 8px; }
    .brand span { color: #b4ff04; }
    .btn-primary { display: inline-flex; align-items: center; justify-content: center; background: #b4ff04; color: #000000; font-weight: 900; padding: 10px 18px; border-radius: 10px; font-size: 14px; transition: opacity 0.15s; }
    .btn-primary:hover { opacity: 0.9; }
    .btn-ghost { display: inline-flex; align-items: center; justify-content: center; background: #111622; border: 1px solid #263042; color: #f8fafc; font-weight: 700; padding: 9px 16px; border-radius: 10px; font-size: 13.5px; }
    .wrap { max-width: 1080px; margin: 0 auto; padding: 28px 20px 64px; }
    .crumb { font-size: 13px; color: #94a3b8; margin-bottom: 14px; display: flex; flex-wrap: wrap; gap: 6px; }
    .crumb a:hover { color: #b4ff04; }
    h1 { margin: 0 0 12px 0; font-size: clamp(24px, 4vw, 36px); font-weight: 900; line-height: 1.25; }
    .lead { color: #cbd5e1; font-size: 15.5px; margin: 0 0 24px 0; max-width: 780px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 18px; margin-top: 20px; }
    .card { background: #0b0f17; border: 1px solid #1f2937; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; }
    .card-img { width: 100%; height: 180px; object-fit: cover; background: #111827; display: block; }
    .card-body { padding: 16px; display: flex; flex-direction: column; gap: 8px; flex: 1; }
    .card-top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
    .card-title { font-size: 17px; font-weight: 800; color: #f8fafc; margin: 0; }
    .price { color: #b4ff04; font-weight: 900; font-size: 16px; white-space: nowrap; }
    .meta { font-size: 13px; color: #94a3b8; }
    .intro { font-size: 13px; color: #cbd5e1; margin: 4px 0 8px; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
    .card-actions { margin-top: auto; display: flex; gap: 8px; padding-top: 8px; }
    .card-actions a { flex: 1; text-align: center; }
    .section { margin-top: 44px; padding-top: 28px; border-top: 1px solid #1f2937; }
    .section h2 { font-size: 20px; font-weight: 800; margin: 0 0 14px 0; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip { background: #0f1520; border: 1px solid #263042; color: #cbd5e1; padding: 6px 12px; border-radius: 999px; font-size: 13px; font-weight: 600; }
    .chip:hover, .chip.active { border-color: #b4ff04; color: #b4ff04; }
    .faq-item { background: #0b0f17; border: 1px solid #1f2937; border-radius: 10px; padding: 14px 16px; margin-bottom: 10px; }
    .faq-q { font-weight: 800; color: #f8fafc; margin-bottom: 4px; font-size: 14.5px; }
    .faq-a { color: #94a3b8; font-size: 13.5px; margin: 0; }
    .hero-box { background: linear-gradient(135deg, #0b111c, #07090e); border: 1px solid #1f2937; border-radius: 16px; padding: 24px; margin-bottom: 24px; }
    .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; margin-top: 16px; }
    .gallery img { width: 100%; height: 170px; object-fit: cover; border-radius: 10px; border: 1px solid #1f2937; }
    footer { border-top: 1px solid #1f2937; padding: 28px 20px; text-align: center; color: #64748b; font-size: 13px; }
  </style>
</head>
<body>
  <header class="nav">
    <a class="brand" href="/">肌動組 <span>GYMspot</span></a>
    <div style="display:flex;gap:10px;align-items:center;">
      <a class="btn-ghost" href="/partner">場館免費上架</a>
      <a class="btn-primary" href="/">開啟全台地圖</a>
    </div>
  </header>
  <main class="wrap">
    ${bodyHtml}
  </main>
  <footer>
    © ${new Date().getFullYear()} 肌動組 GYMspot（gymspot.space）· 全台自由教練場租健身房即時預約平台
  </footer>
</body>
</html>`;
}

function renderCityChips(activeCitySlug) {
  return `<div class="chips">${TAIWAN_SEO_CITIES.map(
    (c) =>
      `<a class="chip${c.slug === activeCitySlug ? ' active' : ''}" href="/area/${c.slug}">${escapeHtml(c.short)}場租健身房</a>`
  ).join('')}</div>`;
}

function getGymSeoMeta(g) {
  const sched = g?.available_schedule && typeof g.available_schedule === 'object' ? g.available_schedule : {};
  const isExposure = sched._listingType === 'exposure';
  const externalUrl = typeof sched._externalUrl === 'string' ? sched._externalUrl.trim() : '';
  const rateNum = Number(g?.hourly_rate);
  const rate = Number.isFinite(rateNum) && rateNum > 0 ? rateNum : (isExposure ? 0 : 200);
  return { isExposure, externalUrl, rate };
}

function renderGymCardHtml(g) {
  const img =
    g.cover_image && String(g.cover_image).startsWith('http')
      ? `<img class="card-img" src="${escapeHtml(g.cover_image)}" alt="${escapeHtml(g.name)} 場租健身房" loading="lazy" />`
      : `<div class="card-img"></div>`;
  const { isExposure, externalUrl, rate } = getGymSeoMeta(g);
  const priceLabel = rate > 0 ? `NT$ ${rate} / 時` : '依場館公告';
  const badgeHtml = isExposure
    ? `<span style="font-size:11px;font-weight:700;color:#cbd5e1;background:#1e293b;padding:2px 8px;border-radius:999px;">場租場館</span>`
    : `<span style="font-size:11px;font-weight:800;color:#b4ff04;background:rgba(180,255,4,0.12);border:1px solid rgba(180,255,4,0.35);padding:2px 8px;border-radius:999px;">⚡ 預約系統合作場館</span>`;
  return `<article class="card">
    <a href="/gym/${encodeURIComponent(g.id)}">${img}</a>
    <div class="card-body">
      <div style="margin-bottom:6px;">${badgeHtml}</div>
      <div class="card-top">
        <h3 class="card-title"><a href="/gym/${encodeURIComponent(g.id)}">${escapeHtml(g.name)}</a></h3>
        <span class="price">${priceLabel}</span>
      </div>
      <div class="meta">${escapeHtml(g.city || '')}${escapeHtml(g.district || '')} · ${escapeHtml(g.address || '')}</div>
      ${g.gym_intro ? `<p class="intro">${escapeHtml(g.gym_intro)}</p>` : ''}
      <div class="card-actions">
        <a class="btn-ghost" href="/gym/${encodeURIComponent(g.id)}">查看場館介紹</a>
        ${isExposure && externalUrl
          ? `<a class="btn-primary" href="${escapeHtml(externalUrl)}" target="_blank" rel="noopener noreferrer">前往聯繫場館</a>`
          : `<a class="btn-primary" href="/?gym=${encodeURIComponent(g.id)}">${isExposure ? '在地圖中查看' : '立即線上預約'}</a>`}
      </div>
    </div>
  </article>`;
}

export default async function handler(req, res) {
  const { type = 'city', city: citySlug = '', district: distSlug = '', id: gymId = '' } = req.query || {};
  const allGyms = await fetchApprovedGymsForSeo();

  // =====================================================================
  // 0a. Dynamic XML Sitemap: /sitemap.xml -> /api/seo-page?type=sitemap
  // =====================================================================
  if (type === 'sitemap') {
    const today = new Date().toISOString().slice(0, 10);
    const urls = [
      { loc: `${SITE_ORIGIN}/`, priority: '1.0', changefreq: 'daily' },
      { loc: `${SITE_ORIGIN}/about`, priority: '0.8', changefreq: 'weekly' },
      { loc: `${SITE_ORIGIN}/partner`, priority: '0.8', changefreq: 'weekly' },
      { loc: `${SITE_ORIGIN}/api/llms-gyms`, priority: '0.7', changefreq: 'daily' }
    ];
    for (const c of TAIWAN_SEO_CITIES) {
      urls.push({ loc: `${SITE_ORIGIN}/area/${c.slug}`, priority: '0.9', changefreq: 'daily' });
      for (const d of c.districts || []) {
        urls.push({ loc: `${SITE_ORIGIN}/area/${c.slug}/${d.slug}`, priority: '0.8', changefreq: 'weekly' });
      }
    }
    for (const g of allGyms) {
      if (g?.id) {
        urls.push({ loc: `${SITE_ORIGIN}/gym/${encodeURIComponent(g.id)}`, priority: '0.85', changefreq: 'daily' });
      }
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map(
        (u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      )
      .join('\n')}\n</urlset>`;
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    return res.status(200).send(xml);
  }

  // =====================================================================
  // 0b. AI-readable Markdown Gyms List: /api/llms-gyms
  // =====================================================================
  if (type === 'llms') {
    const lines = [
      '# 肌動組 GYMspot｜全台合作場租健身房即時清單',
      '',
      `> 來源：${SITE_ORIGIN}/`,
      `目前上架場館總數：${allGyms.length} 間`,
      ''
    ];
    for (const g of allGyms) {
      const { isExposure, externalUrl, rate } = getGymSeoMeta(g);
      lines.push(`## ${g.name}（${g.city || ''}${g.district || ''}）`);
      lines.push(`- 場館類型：${isExposure ? '場租場館' : '預約系統合作場館（支援站內線上即時預約）'}`);
      lines.push(`- 地區：${g.city || ''} ${g.district || ''}`);
      lines.push(`- 地址：${g.address || '詳見官網地圖'}`);
      lines.push(`- 場租報價：${rate > 0 ? `NT$ ${rate} / 小時（公開透明、免綁長約）` : '依場館官方公告'}`);
      if (isExposure && externalUrl) {
        lines.push(`- 官方聯繫／預約連結：${externalUrl}`);
      }
      if (g.gym_intro) {
        lines.push(`- 場館特色：${String(g.gym_intro).replace(/\s+/g, ' ').slice(0, 180)}`);
      }
      lines.push(`- 專屬介紹頁：${SITE_ORIGIN}/gym/${encodeURIComponent(g.id)}`);
      lines.push('');
    }
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=1800');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(200).send(lines.join('\n'));
  }

  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');

  // =====================================================================
  // 1. Individual Gym Detail SEO Page: /gym/:id
  // =====================================================================
  if (type === 'gym') {
    const gym = allGyms.find((g) => String(g.id) === String(gymId));
    if (!gym) {
      res.statusCode = 404;
      return res.end(
        renderShell({
          title: '找不到此場館｜肌動組 GYMspot',
          description: '查看全台自由教練場租健身房即時地圖與線上預約。',
          canonicalUrl: `${SITE_ORIGIN}/`,
          jsonLd: {},
          bodyHtml: `<h1>找不到此場館</h1><p class="lead">此場館可能已下架或網址有誤，請返回全台場租地圖瀏覽最新合作場館。</p><a class="btn-primary" href="/">前往全台場租地圖</a>`
        })
      );
    }

    const cityObj = findCityByName(gym.city);
    const { isExposure, externalUrl, rate } = getGymSeoMeta(gym);
    const sameCityGyms = allGyms.filter(
      (g) => g.id !== gym.id && normalizeCityName(g.city) === normalizeCityName(gym.city)
    );
    const canonicalUrl = `${SITE_ORIGIN}/gym/${encodeURIComponent(gym.id)}`;
    const priceTitlePart = rate > 0 ? ` NT$${rate}/時` : '';
    const title = `${gym.name}｜${gym.city || ''}${gym.district || ''}自由教練場租健身房${priceTitlePart}｜肌動組 GYMspot`;
    const description = isExposure
      ? `${gym.name}位於${gym.city || ''}${gym.district || ''}${gym.address || ''}，${rate > 0 ? `自由教練場租 NT$${rate}/小時，` : ''}透過肌動組 GYMspot 查看場館介紹並前往官方管道聯繫租借。`
      : `${gym.name}位於${gym.city || ''}${gym.district || ''}${gym.address || ''}，自由教練單次場租 NT$${rate}/小時，免綁長約。透過肌動組 GYMspot 線上即時查看空檔並預約授課時段。`;
    const photos = Array.isArray(gym.photos) ? gym.photos.filter((p) => typeof p === 'string' && p.startsWith('http')) : [];
    const ogImg = gym.cover_image && gym.cover_image.startsWith('http') ? gym.cover_image : photos[0] || `${SITE_ORIGIN}/og-image.jpg?v=2`;

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: '首頁', item: `${SITE_ORIGIN}/` },
            ...(cityObj
              ? [{ '@type': 'ListItem', position: 2, name: `${cityObj.short}場租健身房`, item: `${SITE_ORIGIN}/area/${cityObj.slug}` }]
              : []),
            { '@type': 'ListItem', position: cityObj ? 3 : 2, name: gym.name, item: canonicalUrl }
          ]
        },
        {
          '@type': 'ExerciseGym',
          name: gym.name,
          description,
          url: canonicalUrl,
          image: ogImg,
          priceRange: `NT$${rate}/小時`,
          address: {
            '@type': 'PostalAddress',
            addressCountry: 'TW',
            addressRegion: gym.city || '',
            addressLocality: gym.district || '',
            streetAddress: gym.address || ''
          },
          ...(gym.lat && gym.lng
            ? {
                geo: {
                  '@type': 'GeoCoordinates',
                  latitude: Number(gym.lat),
                  longitude: Number(gym.lng)
                }
              }
            : {})
        }
      ]
    };

    const bodyHtml = `
      <nav class="crumb">
        <a href="/">全台場租地圖</a> ›
        ${cityObj ? `<a href="/area/${cityObj.slug}">${escapeHtml(cityObj.short)}場租健身房</a> › ` : ''}
        <span>${escapeHtml(gym.name)}</span>
      </nav>
      <div class="hero-box">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;">
          <div>
            <h1>${escapeHtml(gym.name)}｜自由教練場租</h1>
            <div class="meta">${escapeHtml(gym.city || '')}${escapeHtml(gym.district || '')} · ${escapeHtml(gym.address || '')}</div>
          </div>
          <div style="text-align:right;">
            ${rate > 0
              ? `<div style="font-size:28px;font-weight:900;color:#b4ff04;">NT$ ${rate} <span style="font-size:14px;color:#cbd5e1;">/ 小時</span></div>`
              : `<div style="font-size:20px;font-weight:900;color:#f8fafc;">依場館公告</div>`}
            <div style="font-size:12px;color:#94a3b8;">${isExposure ? '場租場館 · 外部管道聯繫' : '預約系統合作場館 · 公開透明報價'}</div>
          </div>
        </div>
        <div style="margin-top:18px;display:flex;flex-wrap:wrap;gap:10px;">
          ${isExposure && externalUrl
            ? `<a class="btn-primary" href="${escapeHtml(externalUrl)}" target="_blank" rel="noopener noreferrer">前往官方連結聯繫場租</a>
               <a class="btn-ghost" href="/?gym=${encodeURIComponent(gym.id)}">在地圖中開啟</a>`
            : `<a class="btn-primary" href="/?gym=${encodeURIComponent(gym.id)}">${isExposure ? '在地圖中查看場館' : '立即查看空檔並線上預約'}</a>`}
          ${cityObj ? `<a class="btn-ghost" href="/area/${cityObj.slug}">看更多${escapeHtml(cityObj.short)}場租健身房</a>` : ''}
        </div>
      </div>

      ${ogImg && ogImg.startsWith('http') ? `<img src="${escapeHtml(ogImg)}" alt="${escapeHtml(gym.name)} 實景" style="width:100%;max-height:420px;object-fit:cover;border-radius:14px;border:1px solid #1f2937;margin-bottom:20px;" />` : ''}

      <section class="section" style="margin-top:12px;border-top:none;padding-top:0;">
        <h2>場館環境與器材介紹</h2>
        <p class="lead" style="white-space:pre-line;">${escapeHtml(gym.gym_intro || `${gym.name}位於${gym.city || ''}${gym.district || ''}，提供自由健身教練單次小時制場租服務，免綁長約，線上即可預約一對一授課時段。`)}</p>
        ${gym.coach_intro ? `<h2>自由教練租借須知</h2><p class="lead" style="white-space:pre-line;">${escapeHtml(gym.coach_intro)}</p>` : ''}
        ${photos.length > 0 ? `<h2>場館實景照片</h2><div class="gallery">${photos.slice(0, 8).map((p, i) => `<img src="${escapeHtml(p)}" alt="${escapeHtml(gym.name)} 場館照 ${i + 1}" loading="lazy" />`).join('')}</div>` : ''}
      </section>

      ${sameCityGyms.length > 0 ? `<section class="section"><h2>其他${escapeHtml(gym.city || '')}合作場租健身房</h2><div class="grid">${sameCityGyms.slice(0, 6).map(renderGymCardHtml).join('')}</div></section>` : ''}

      <section class="section">
        <h2>全台各縣市場租健身房導覽</h2>
        ${renderCityChips(cityObj?.slug || '')}
      </section>
    `;

    return res.status(200).end(renderShell({ title, description, canonicalUrl, ogImage: ogImg, jsonLd, bodyHtml }));
  }

  // =====================================================================
  // 2. City & District Landing Pages: /area/:city and /area/:city/:district
  // =====================================================================
  const cityObj = findCityBySlug(citySlug);
  if (!cityObj) {
    res.statusCode = 404;
    return res.end(
      renderShell({
        title: '全台場租健身房地圖｜肌動組 GYMspot',
        description: '搜尋全台 22 縣市自由教練場租健身房與私人工作室，免綁長約線上即時預約。',
        canonicalUrl: `${SITE_ORIGIN}/`,
        jsonLd: {},
        bodyHtml: `<h1>全台各縣市場租健身房</h1><p class="lead">選擇您常駐的縣市，立即瀏覽公開透明的自由教練場租健身房清單：</p>${renderCityChips('')}`
      })
    );
  }

  const distObj = type === 'district' ? findDistrictBySlug(cityObj, distSlug) : null;
  const areaLabel = distObj ? `${cityObj.short}${distObj.name}` : cityObj.short;
  const areaFull = distObj ? `${cityObj.name}${distObj.name}` : cityObj.name;
  const canonicalUrl = distObj
    ? `${SITE_ORIGIN}/area/${cityObj.slug}/${distObj.slug}`
    : `${SITE_ORIGIN}/area/${cityObj.slug}`;

  const cityGyms = allGyms.filter((g) => normalizeCityName(g.city) === cityObj.name);
  const matchedGyms = distObj
    ? cityGyms.filter((g) => String(g.district || '').trim() === distObj.name)
    : cityGyms;

  const minRate = matchedGyms.length > 0
    ? Math.min(...matchedGyms.map((g) => Number(g.hourly_rate || 200)))
    : 150;

  const year = new Date().getFullYear();
  const title = `${year} ${areaLabel}場租健身房推薦｜自由教練免綁約場地租借 NT$${minRate} 起｜肌動組 GYMspot`;
  const description = matchedGyms.length > 0
    ? `精選 ${matchedGyms.length} 間${areaFull}自由教練場租健身房與私人運動工作室，每小時 NT$${minRate} 起、價格公開透明免綁長約！透過肌動組 GYMspot 線上即時查看空檔並預約授課場地。`
    : `正在尋找${areaFull}自由教練場租健身房嗎？肌動組 GYMspot 持續招募${areaFull}免綁約合作場館，每小時 NT$150 起線上即時預約，立即探索鄰近區域合作健身房！`;

  const faqs = [
    {
      q: `${areaLabel}自由教練場租健身房一小時多少錢？`,
      a: matchedGyms.length > 0
        ? `目前肌動組 GYMspot 收錄的${areaFull}合作場館，單次小時制場租為 NT$ ${minRate} 起，價格完全公開透明且免綁長約。`
        : `台灣合作場租健身房單次小時制場租普遍落在 NT$ 150～NT$ 400 / 小時，肌動組 GYMspot 堅持公開透明報價與免綁長約。`
    },
    {
      q: `在${areaLabel}租借場租健身房需要綁月費或年約嗎？`,
      a: `完全不需要！透過肌動組 GYMspot 預約${areaLabel}或全台合作健身房，皆採單次時段預約制，有課再約、零固定月費壓力。`
    },
    {
      q: `如何線上預約${areaLabel}的場租健身房？`,
      a: `點擊本頁任一場館的「立即線上預約」，即可進入 GYMspot 即時地圖查看未來 7 天開放時段，一鍵完成預約並取得 Google Maps 導航。`
    }
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '首頁', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: `${cityObj.short}場租健身房`, item: `${SITE_ORIGIN}/area/${cityObj.slug}` },
          ...(distObj
            ? [{ '@type': 'ListItem', position: 3, name: `${areaLabel}場租健身房`, item: canonicalUrl }]
            : [])
        ]
      },
      {
        '@type': 'ItemList',
        name: `${areaLabel}自由教練場租健身房清單`,
        numberOfItems: matchedGyms.length,
        itemListElement: matchedGyms.map((g, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: g.name,
          url: `${SITE_ORIGIN}/gym/${encodeURIComponent(g.id)}`
        }))
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a }
        }))
      }
    ]
  };

  const mapDeepLink = distObj
    ? `/?city=${encodeURIComponent(cityObj.name)}&district=${encodeURIComponent(distObj.name)}`
    : `/?city=${encodeURIComponent(cityObj.name)}`;

  const districtChipsHtml =
    cityObj.districts && cityObj.districts.length > 0
      ? `<section class="section"><h2>${escapeHtml(cityObj.short)}熱門行政區場租健身房</h2><div class="chips"><a class="chip${!distObj ? ' active' : ''}" href="/area/${cityObj.slug}">全部${escapeHtml(cityObj.short)}</a>${cityObj.districts
          .map(
            (d) =>
              `<a class="chip${distObj?.slug === d.slug ? ' active' : ''}" href="/area/${cityObj.slug}/${d.slug}">${escapeHtml(cityObj.short)}${escapeHtml(d.name)}場租</a>`
          )
          .join('')}</div></section>`
      : '';

  const fallbackOtherGyms = matchedGyms.length === 0 ? (cityGyms.length > 0 ? cityGyms : allGyms.slice(0, 6)) : [];

  const bodyHtml = `
    <nav class="crumb">
      <a href="/">全台場租地圖</a> ›
      <a href="/area/${cityObj.slug}">${escapeHtml(cityObj.short)}場租健身房</a>
      ${distObj ? ` › <span>${escapeHtml(distObj.name)}</span>` : ''}
    </nav>

    <div class="hero-box">
      <h1>${year} ${escapeHtml(areaLabel)}自由教練場租健身房推薦</h1>
      <p class="lead">${escapeHtml(description)}</p>
      <div style="display:flex;flex-wrap:wrap;gap:10px;">
        <a class="btn-primary" href="${mapDeepLink}">在即時地圖上預約${escapeHtml(areaLabel)}場館</a>
        <a class="btn-ghost" href="/partner">${escapeHtml(areaLabel)}健身房免費申請上架</a>
      </div>
    </div>

    ${
      matchedGyms.length > 0
        ? `<section><h2 style="font-size:20px;font-weight:800;margin:0;">${escapeHtml(areaFull)}合作場租健身房清單（共 ${matchedGyms.length} 間）</h2><div class="grid">${matchedGyms.map(renderGymCardHtml).join('')}</div></section>`
        : `<section class="hero-box" style="margin-top:20px;"><h2 style="margin:0 0 8px 0;font-size:19px;">${escapeHtml(areaFull)}合作場館持續招募中</h2><p class="lead" style="margin-bottom:14px;">目前${escapeHtml(areaFull)}尚在招募合作場租健身房！如果您是${escapeHtml(areaFull)}健身房或工作室經營者，歡迎免費上架曝光；自由教練也可以先瀏覽以下鄰近／全台精選合作場館：</p><div class="grid">${fallbackOtherGyms.map(renderGymCardHtml).join('')}</div></section>`
    }

    ${districtChipsHtml}

    <section class="section">
      <h2>${escapeHtml(areaLabel)}場租常見問題（FAQ）</h2>
      ${faqs.map((f) => `<div class="faq-item"><div class="faq-q">${escapeHtml(f.q)}</div><p class="faq-a">${escapeHtml(f.a)}</p></div>`).join('')}
    </section>

    <section class="section">
      <h2>全台 22 縣市場租健身房快速導覽</h2>
      ${renderCityChips(cityObj.slug)}
    </section>
  `;

  return res.status(200).end(renderShell({ title, description, canonicalUrl, jsonLd, bodyHtml }));
}

