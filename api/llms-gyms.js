export default async function handler(req, res) {
  const supabaseUrl =
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    'https://jvckxwyvrwmxhikttfvz.supabase.co';
  const supabaseKey =
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2Y2t4d3l2cndteGhpa3R0ZnZ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0ODU3ODMsImV4cCI6MjEwODA2MTc4M30.33rupcxWpjNCOLLCVtvZgL1X5iBSpljBwT5rngpA5k4';

  const url = `${supabaseUrl}/rest/v1/gym_applications?status=eq.approved&order=city.asc,created_at.desc&select=name,city,district,address,hourly_rate,gym_intro`;

  try {
    const upstream = await fetch(url, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`
      }
    });
    const rows = upstream.ok ? await upstream.json() : [];
    const list = Array.isArray(rows) ? rows : [];

    const lines = [
      '# 肌動組 GYMspot｜全台合作場租健身房即時清單',
      '',
      '> 來源：https://www.gymspot.space/',
      '> 說明：以下為肌動組 GYMspot 目前已審核上架、可供自由健身教練免綁約線上預約的合作場租健身房。',
      '',
      `目前上架場館總數：${list.length} 間`,
      ''
    ];

    for (const g of list) {
      lines.push(`## ${g.name}（${g.city || ''}${g.district || ''}）`);
      lines.push(`- 地區：${g.city || ''} ${g.district || ''}`);
      lines.push(`- 地址：${g.address || '詳見官網地圖'}`);
      lines.push(`- 場租報價：NT$ ${g.hourly_rate || 200} / 小時（公開透明、免綁長約）`);
      if (g.gym_intro) {
        lines.push(`- 場館特色：${String(g.gym_intro).replace(/\s+/g, ' ').slice(0, 180)}`);
      }
      lines.push(`- 線上預約：https://www.gymspot.space/`);
      lines.push('');
    }

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=1800');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(200).send(lines.join('\n'));
  } catch (err) {
    return res.status(500).send(`# Error loading gyms\n${err?.message || 'Unknown error'}`);
  }
}
