export const CITY_COORDS = {
  '台北市': { lat: 25.0428, lng: 121.5450 },
  '新北市': { lat: 25.0135, lng: 121.4645 },
  '基隆市': { lat: 25.1276, lng: 121.7392 },
  '桃園市': { lat: 24.9936, lng: 121.3010 },
  '新竹市': { lat: 24.8138, lng: 120.9675 },
  '新竹縣': { lat: 24.8387, lng: 121.0177 },
  '苗栗縣': { lat: 24.5602, lng: 120.8214 },
  '台中市': { lat: 24.1477, lng: 120.6736 },
  '彰化縣': { lat: 24.0518, lng: 120.5161 },
  '南投縣': { lat: 23.9609, lng: 120.9719 },
  '雲林縣': { lat: 23.7092, lng: 120.4313 },
  '嘉義市': { lat: 23.4801, lng: 120.4491 },
  '嘉義縣': { lat: 23.4518, lng: 120.2555 },
  '台南市': { lat: 22.9997, lng: 120.2270 },
  '高雄市': { lat: 22.6273, lng: 120.3014 },
  '屏東縣': { lat: 22.6762, lng: 120.4929 },
  '宜蘭縣': { lat: 24.7021, lng: 121.7378 },
  '花蓮縣': { lat: 23.9872, lng: 121.6016 },
  '台東縣': { lat: 22.7583, lng: 121.1444 },
  '澎湖縣': { lat: 23.5712, lng: 119.5793 },
  '金門縣': { lat: 24.4493, lng: 118.3767 },
  '連江縣': { lat: 26.1505, lng: 119.9499 }
};

const GEOCODE_CACHE_KEY = 'gymspot_geocode_cache_v2';

export function normalizeCityName(city) {
  return (city || '').replace(/^臺/, '台').trim();
}

export function getCityCenter(city) {
  const norm = normalizeCityName(city);
  return CITY_COORDS[norm] || { lat: 25.0428, lng: 121.5450 };
}

export function isCoordValidForCity(lat, lng, city) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return false;
  if (nLat < 21 || nLat > 27 || nLng < 118 || nLng > 123) return false;
  const norm = normalizeCityName(city);
  const base = CITY_COORDS[norm];
  if (!base) return true;
  // 台北市預設假座標 (25.0416, 121.5438) 不應套用在非台北市的場館
  if (norm !== '台北市' && Math.abs(nLat - 25.0416) < 0.03 && Math.abs(nLng - 121.5438) < 0.03) {
    return false;
  }
  return Math.abs(nLat - base.lat) <= 0.55 && Math.abs(nLng - base.lng) <= 0.55;
}

function getCacheKey(address, city, district) {
  return `${normalizeCityName(city)}|${(district || '').trim()}|${(address || '').trim()}`;
}

export function getCachedGeocode(address, city, district) {
  try {
    const raw = localStorage.getItem(GEOCODE_CACHE_KEY);
    if (!raw) return null;
    const cache = JSON.parse(raw);
    const hit = cache[getCacheKey(address, city, district)];
    if (hit && isCoordValidForCity(hit.lat, hit.lng, city)) {
      return hit;
    }
  } catch {}
  return null;
}

export function setCachedGeocode(address, city, district, coords) {
  try {
    const raw = localStorage.getItem(GEOCODE_CACHE_KEY);
    const cache = raw ? JSON.parse(raw) : {};
    cache[getCacheKey(address, city, district)] = coords;
    localStorage.setItem(GEOCODE_CACHE_KEY, JSON.stringify(cache));
  } catch {}
}

export async function geocodeTaiwanAddress(address, city, district) {
  const cached = getCachedGeocode(address, city, district);
  if (cached) return cached;

  const normCity = normalizeCityName(city);
  const base = getCityCenter(normCity);

  // 1. 優先使用 Google Maps Geocoding API
  const googleKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (googleKey) {
    try {
      const fullQuery = `${normCity}${district || ''}${address || ''}`.trim();
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(fullQuery)}&language=zh-TW&region=tw&key=${encodeURIComponent(googleKey)}`
      );
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'OK' && data.results?.[0]?.geometry?.location) {
          const { lat, lng } = data.results[0].geometry.location;
          if (isCoordValidForCity(lat, lng, normCity)) {
            const result = { lat, lng };
            setCachedGeocode(address, normCity, district, result);
            return result;
          }
        }
      }
    } catch {}
  }

  // 2. 使用 OpenStreetMap Nominatim 精準解析台灣地址
  const cleanAddr = (address || '')
    .replace(/^\d{3,6}\s*/, '')
    .replace(/^台|^臺/, '台')
    .replace(new RegExp(`^${normCity}`), '')
    .replace(new RegExp(`^${district || ''}`), '')
    .replace(/[^\s市區鄉鎮]+?[里鄰]/g, '')
    .replace(/(之\d+|\d+樓.*|[Bb]?\d+[Ff].*)$/g, '')
    .trim();
  const streetOnly = cleanAddr.replace(/\d+巷.*|\d+弄.*|\d+號.*/g, '').trim();

  const queries = [
    cleanAddr && `${normCity}${district || ''}${cleanAddr}`,
    cleanAddr && `${normCity} ${district || ''} ${cleanAddr}`,
    address && `${address}`,
    streetOnly && `${normCity} ${district || ''} ${streetOnly}`,
    district && `${normCity} ${district}`
  ].filter((q, idx, arr) => q && arr.indexOf(q) === idx);

  for (const q of queries) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=tw&q=${encodeURIComponent(q)}`
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          const lat = parseFloat(data[0].lat);
          const lng = parseFloat(data[0].lon);
          if (isCoordValidForCity(lat, lng, normCity)) {
            const result = { lat, lng };
            setCachedGeocode(address, normCity, district, result);
            return result;
          }
        }
      }
    } catch {}
  }

  // 3. 最後保底回傳該縣市中心（絕不回傳台北隨機座標）
  return base;
}
