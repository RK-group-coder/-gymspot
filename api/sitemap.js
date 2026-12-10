import { SITE_ORIGIN, TAIWAN_SEO_CITIES, fetchApprovedGymsForSeo } from './_seoData.js';

export default async function handler(req, res) {
  const gyms = await fetchApprovedGymsForSeo();
  const today = new Date().toISOString().slice(0, 10);

  const urls = [
    { loc: `${SITE_ORIGIN}/`, priority: '1.0', changefreq: 'daily' },
    { loc: `${SITE_ORIGIN}/about`, priority: '0.8', changefreq: 'weekly' },
    { loc: `${SITE_ORIGIN}/partner`, priority: '0.8', changefreq: 'weekly' },
    { loc: `${SITE_ORIGIN}/api/llms-gyms`, priority: '0.7', changefreq: 'daily' }
  ];

  // All 22 Taiwan cities + key districts
  for (const city of TAIWAN_SEO_CITIES) {
    urls.push({
      loc: `${SITE_ORIGIN}/area/${city.slug}`,
      priority: '0.9',
      changefreq: 'daily'
    });
    for (const dist of city.districts || []) {
      urls.push({
        loc: `${SITE_ORIGIN}/area/${city.slug}/${dist.slug}`,
        priority: '0.8',
        changefreq: 'weekly'
      });
    }
  }

  // Every approved gym individual page
  for (const g of gyms) {
    if (!g?.id) continue;
    urls.push({
      loc: `${SITE_ORIGIN}/gym/${encodeURIComponent(g.id)}`,
      priority: '0.85',
      changefreq: 'daily'
    });
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  return res.status(200).send(xml);
}
