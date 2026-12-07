export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const supabaseUrl =
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    'https://jvckxwyvrwmxhikttfvz.supabase.co';
  const supabaseKey =
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2Y2t4d3l2cndteGhpa3R0ZnZ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0ODU3ODMsImV4cCI6MjEwODA2MTc4M30.33rupcxWpjNCOLLCVtvZgL1X5iBSpljBwT5rngpA5k4';

  const selectCols =
    'id,status,name,short_name,city,district,address,lat,lng,phone,email,hourly_rate,gym_intro,coach_intro,cover_image,available_schedule,created_at';
  const url = `${supabaseUrl}/rest/v1/gym_applications?status=eq.approved&order=created_at.desc&select=${encodeURIComponent(selectCols)}`;

  try {
    const upstream = await fetch(url, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`
      }
    });

    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: 'Upstream Supabase error' });
    }

    const rows = await upstream.json();
    const gyms = (Array.isArray(rows) ? rows : []).map((r) => {
      const rawCover = typeof r.cover_image === 'string' ? r.cover_image : '';
      const isFastUrl =
        rawCover.startsWith('https://') ||
        rawCover.startsWith('http://') ||
        rawCover.startsWith('/');
      const isLegacyBase64 = rawCover.startsWith('data:image/');

      return {
        id: r.id,
        status: r.status,
        name: r.name,
        shortName: r.short_name || r.name,
        brand: r.short_name || r.name,
        city: r.city,
        district: r.district,
        address: r.address,
        lat: r.lat ?? null,
        lng: r.lng ?? null,
        phone: r.phone,
        email: r.email,
        hourlyRate: r.hourly_rate,
        pricing: {
          hourlyRate: r.hourly_rate,
          offPeakPerHour: r.hourly_rate,
          peakPerHour: r.hourly_rate
        },
        gymIntro: r.gym_intro,
        coachIntro: r.coach_intro,
        coverImage: isFastUrl ? rawCover : '',
        _needsCover: isLegacyBase64,
        photos: [],
        availableSchedule: r.available_schedule || {}
      };
    });

    // Edge CDN cache: 60s fresh, 10m stale-while-revalidate for instant global delivery
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=600');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(200).json({ gyms });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to fetch gyms' });
  }
}

