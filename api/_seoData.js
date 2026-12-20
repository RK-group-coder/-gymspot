export const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://jvckxwyvrwmxhikttfvz.supabase.co';

export const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2Y2t4d3l2cndteGhpa3R0ZnZ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0ODU3ODMsImV4cCI6MjEwODA2MTc4M30.33rupcxWpjNCOLLCVtvZgL1X5iBSpljBwT5rngpA5k4';

export const SITE_ORIGIN = 'https://www.gymspot.space';

export const TAIWAN_SEO_CITIES = [
  {
    slug: 'taipei',
    name: '台北市',
    short: '台北',
    region: '北部',
    districts: [
      { slug: 'daan', name: '大安區' },
      { slug: 'xinyi', name: '信義區' },
      { slug: 'zhongshan', name: '中山區' },
      { slug: 'songshan', name: '松山區' },
      { slug: 'zhongzheng', name: '中正區' },
      { slug: 'neihu', name: '內湖區' },
      { slug: 'shilin', name: '士林區' },
      { slug: 'datong', name: '大同區' },
      { slug: 'wanhua', name: '萬華區' },
      { slug: 'wenshan', name: '文山區' },
      { slug: 'nangang', name: '南港區' },
      { slug: 'beitou', name: '北投區' }
    ]
  },
  {
    slug: 'new-taipei',
    name: '新北市',
    short: '新北',
    region: '北部',
    districts: [
      { slug: 'banqiao', name: '板橋區' },
      { slug: 'zhonghe', name: '中和區' },
      { slug: 'yonghe', name: '永和區' },
      { slug: 'xinzhuang', name: '新莊區' },
      { slug: 'sanchong', name: '三重區' },
      { slug: 'xindian', name: '新店區' },
      { slug: 'tucheng', name: '土城區' },
      { slug: 'luzhou', name: '蘆洲區' },
      { slug: 'linkou', name: '林口區' },
      { slug: 'xizhi', name: '汐止區' },
      { slug: 'tamsui', name: '淡水區' }
    ]
  },
  {
    slug: 'taoyuan',
    name: '桃園市',
    short: '桃園',
    region: '北部',
    districts: [
      { slug: 'taoyuan-dist', name: '桃園區' },
      { slug: 'zhongli', name: '中壢區' },
      { slug: 'bade', name: '八德區' },
      { slug: 'pingzhen', name: '平鎮區' },
      { slug: 'luzhu', name: '蘆竹區' },
      { slug: 'guishan', name: '龜山區' }
    ]
  },
  {
    slug: 'hsinchu-city',
    name: '新竹市',
    short: '新竹市',
    region: '北部',
    districts: [
      { slug: 'east', name: '東區' },
      { slug: 'north', name: '北區' },
      { slug: 'xiangshan', name: '香山區' }
    ]
  },
  {
    slug: 'hsinchu-county',
    name: '新竹縣',
    short: '新竹縣',
    region: '北部',
    districts: [{ slug: 'zhubei', name: '竹北市' }]
  },
  {
    slug: 'keelung',
    name: '基隆市',
    short: '基隆',
    region: '北部',
    districts: [{ slug: 'renai', name: '仁愛區' }]
  },
  {
    slug: 'yilan',
    name: '宜蘭縣',
    short: '宜蘭',
    region: '東部',
    districts: [
      { slug: 'yilan-city', name: '宜蘭市' },
      { slug: 'luodong', name: '羅東鎮' }
    ]
  },
  {
    slug: 'miaoli',
    name: '苗栗縣',
    short: '苗栗',
    region: '中部',
    districts: [{ slug: 'toufen', name: '頭份市' }]
  },
  {
    slug: 'taichung',
    name: '台中市',
    short: '台中',
    region: '中部',
    districts: [
      { slug: 'xitun', name: '西屯區' },
      { slug: 'nantun', name: '南屯區' },
      { slug: 'central', name: '中區' },
      { slug: 'west', name: '西區' },
      { slug: 'north', name: '北區' },
      { slug: 'beitun', name: '北屯區' },
      { slug: 'south', name: '南區' },
      { slug: 'east', name: '東區' },
      { slug: 'dali', name: '大里區' },
      { slug: 'fengyuan', name: '豐原區' }
    ]
  },
  {
    slug: 'changhua',
    name: '彰化縣',
    short: '彰化',
    region: '中部',
    districts: [
      { slug: 'changhua-city', name: '彰化市' },
      { slug: 'yuanlin', name: '員林市' }
    ]
  },
  {
    slug: 'nantou',
    name: '南投縣',
    short: '南投',
    region: '中部',
    districts: [{ slug: 'nantou-city', name: '南投市' }]
  },
  {
    slug: 'yunlin',
    name: '雲林縣',
    short: '雲林',
    region: '中部',
    districts: [{ slug: 'douliu', name: '斗六市' }]
  },
  {
    slug: 'chiayi-city',
    name: '嘉義市',
    short: '嘉義市',
    region: '南部',
    districts: [
      { slug: 'west', name: '西區' },
      { slug: 'east', name: '東區' }
    ]
  },
  {
    slug: 'chiayi-county',
    name: '嘉義縣',
    short: '嘉義縣',
    region: '南部',
    districts: []
  },
  {
    slug: 'tainan',
    name: '台南市',
    short: '台南',
    region: '南部',
    districts: [
      { slug: 'yongkang', name: '永康區' },
      { slug: 'east', name: '東區' },
      { slug: 'west-central', name: '中西區' },
      { slug: 'north', name: '北區' },
      { slug: 'anping', name: '安平區' },
      { slug: 'annan', name: '安南區' }
    ]
  },
  {
    slug: 'kaohsiung',
    name: '高雄市',
    short: '高雄',
    region: '南部',
    districts: [
      { slug: 'zuoying', name: '左營區' },
      { slug: 'gushan', name: '鼓山區' },
      { slug: 'sanmin', name: '三民區' },
      { slug: 'lingya', name: '苓雅區' },
      { slug: 'xinxing', name: '新興區' },
      { slug: 'qianzhen', name: '前鎮區' },
      { slug: 'fengshan', name: '鳳山區' }
    ]
  },
  {
    slug: 'pingtung',
    name: '屏東縣',
    short: '屏東',
    region: '南部',
    districts: [{ slug: 'pingtung-city', name: '屏東市' }]
  },
  {
    slug: 'hualien',
    name: '花蓮縣',
    short: '花蓮',
    region: '東部',
    districts: [{ slug: 'hualien-city', name: '花蓮市' }]
  },
  {
    slug: 'taitung',
    name: '台東縣',
    short: '台東',
    region: '東部',
    districts: [{ slug: 'taitung-city', name: '台東市' }]
  },
  { slug: 'penghu', name: '澎湖縣', short: '澎湖', region: '離島', districts: [] },
  { slug: 'kinmen', name: '金門縣', short: '金門', region: '離島', districts: [] },
  { slug: 'lienchiang', name: '連江縣', short: '馬祖', region: '離島', districts: [] }
];

export function normalizeCityName(str) {
  return String(str || '').trim().replace(/^臺/, '台');
}

export function findCityBySlug(slug) {
  return TAIWAN_SEO_CITIES.find((c) => c.slug === slug) || null;
}

export function findCityByName(name) {
  const norm = normalizeCityName(name);
  return TAIWAN_SEO_CITIES.find((c) => c.name === norm || c.short === norm) || null;
}

export function findDistrictBySlug(cityObj, distSlug) {
  if (!cityObj) return null;
  return (cityObj.districts || []).find((d) => d.slug === distSlug) || null;
}

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function fetchApprovedGymsForSeo() {
  const cols =
    'id,name,short_name,city,district,address,lat,lng,hourly_rate,gym_intro,coach_intro,cover_image,photos,available_schedule';
  const url = `${SUPABASE_URL}/rest/v1/gym_applications?status=eq.approved&order=created_at.desc&select=${encodeURIComponent(cols)}`;
  try {
    const res = await fetch(url, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`
      }
    });
    if (!res.ok) return [];
    const rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

