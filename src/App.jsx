import React, { useState, useMemo, useEffect, useRef, lazy } from 'react';
import Navbar from './components/Navbar';
import { TAIWAN_DISTRICTS } from './utils/geo';
import CoachMapFilter from './components/CoachMapFilter';
import LeafletMap from './components/LeafletMap';
import GymCard from './components/GymCard';
import GymDetailModal from './components/GymDetailModal';
import GymBookingModal from './components/GymBookingModal';
import MonetizationModal from './components/MonetizationModal';
import CoachProModal from './components/CoachProModal';
import ProfileModal from './components/ProfileModal';
import TermsModal from './components/TermsModal';
import TopUpModal from './components/TopUpModal';
import AuthModal from './components/AuthModal';
import CoachOnboardingModal from './components/CoachOnboardingModal';
import { LegalDocumentPage, isLegalRoute } from './components/LegalPages';

// Code-split heavy secondary pages so the main map page loads much faster
const MyBookingsPage = lazy(() => import('./components/MyBookingsPage'));
const AboutPage = lazy(() => import('./components/AboutPage'));
const GymRegisterPage = lazy(() => import('./components/GymRegisterPage'));
const AdminDashboard = lazy(() => import('./components/AdminDashboard'));
const VenuePortalPage = lazy(() => import('./components/VenuePortalPage'));
import { supabase } from './lib/supabase';
import {
  fetchApprovedGymsLiteFromSupabase,
  fetchGymCoversByIdsFromSupabase,
  fetchGymPhotosByIdFromSupabase,
  updateGymCoordsInSupabase
} from './lib/supabaseService';
import { CITY_COORDS, normalizeCityName, isCoordValidForCity, getCachedGeocode, getCityCenter, geocodeTaiwanAddress } from './utils/geocode';
import { INITIAL_GYMS, PRESET_LOCATIONS } from './data/mockGyms';
import { calculateDistanceKm, getCurrentPositionAsync } from './utils/geo';
import { getApprovedGyms } from './utils/adminStorage';
import { trackGaEvent } from './utils/analytics';
import { 
  MapPin, 
  Map as MapIcon, 
  ListFilter, 
  Dumbbell, 
  AlertCircle, 
  CheckCircle2, 
  Building2, 
  Navigation 
} from 'lucide-react';

export default function App() {
  // Master Gyms List (instant localStorage cache + Vercel Edge/Supabase fast query)
  const [gyms, setGyms] = useState(() => {
    try {
      const cached = localStorage.getItem('gymspot_gyms_lite_cache_v3');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    const resolveCoords = (g, existing) => {
      if (isCoordValidForCity(g.lat, g.lng, g.city)) {
        return { lat: Number(g.lat), lng: Number(g.lng), needsGeocode: false };
      }
      if (existing && isCoordValidForCity(existing.lat, existing.lng, g.city)) {
        const cached = getCachedGeocode(g.address, g.city, g.district);
        if (cached) return { lat: cached.lat, lng: cached.lng, needsGeocode: false };
        return { lat: Number(existing.lat), lng: Number(existing.lng), needsGeocode: true };
      }
      const cached = getCachedGeocode(g.address, g.city, g.district);
      if (cached) {
        return { lat: cached.lat, lng: cached.lng, needsGeocode: false };
      }
      const center = getCityCenter(g.city);
      return { lat: center.lat, lng: center.lng, needsGeocode: true };
    };

    const geocodeMissingGyms = async (list) => {
      for (const item of list) {
        if (!item._needsGeocode || !item.address) continue;
        const coords = await geocodeTaiwanAddress(item.address, item.city, item.district);
        if (coords && isCoordValidForCity(coords.lat, coords.lng, item.city)) {
          updateGymCoordsInSupabase(item.id, coords.lat, coords.lng);
          setGyms((prev) =>
            prev.map((g) => (g.id === item.id ? { ...g, lat: coords.lat, lng: coords.lng, _needsGeocode: false } : g))
          );
        }
      }
    };

    fetchApprovedGymsLiteFromSupabase()
      .then((approvedRows) => {
        if (!Array.isArray(approvedRows) || approvedRows.length === 0) return;
        const toGeocode = [];
        setGyms((prev) => {
          const prevMap = new Map(prev.map((g) => [g.id, g]));
          const nextList = approvedRows.map((g) => {
            const existing = prevMap.get(g.id);
            const listingType = g.listingType === 'exposure' || g.availableSchedule?._listingType === 'exposure'
              ? 'exposure'
              : 'booking_partner';
            const externalUrl = (g.externalUrl || g.availableSchedule?._externalUrl || '').trim();
            const rawRate = Number(g.pricing?.hourlyRate ?? g.hourlyRate ?? g.hourly_rate ?? 0);
            const rate = Number.isFinite(rawRate) && rawRate > 0 ? rawRate : (listingType === 'exposure' ? 0 : 200);
            const resolved = resolveCoords(g, existing);
            const merged = {
              ...existing,
              ...g,
              listingType,
              externalUrl,
              hourlyRate: rate,
              coverImage: g.coverImage || existing?.coverImage || '',
              photos: existing?.photos?.length ? existing.photos : (g.photos || []),
              lat: resolved.lat,
              lng: resolved.lng,
              _needsGeocode: resolved.needsGeocode,
              pricing: {
                ...(existing?.pricing || {}),
                ...(g.pricing || {}),
                hourlyRate: rate,
                offPeakPerHour: rate,
                peakPerHour: rate,
                studentCleanFee: existing?.pricing?.studentCleanFee || 0,
                cleanFeeDesc: existing?.pricing?.cleanFeeDesc || '免收學員人頭清潔費',
                peakHoursRange: '全時段開放',
                offPeakHoursRange: '依週時段表格勾選開放',
                packageDeals: []
              }
            };
            if (resolved.needsGeocode) toGeocode.push(merged);
            return merged;
          });
          try {
            // Only cache lightweight URLs in localStorage (skip huge legacy base64 strings)
            const liteCache = nextList.map(({ photos, ...rest }) => ({
              ...rest,
              coverImage:
                rest.coverImage && !rest.coverImage.startsWith('data:image/')
                  ? rest.coverImage
                  : '',
              photos: []
            }));
            localStorage.setItem('gymspot_gyms_lite_cache_v3', JSON.stringify(liteCache));
          } catch {}
          return nextList;
        });

        // Stage 2: Only fetch covers in background for gyms that still lack a fast Storage URL
        const missingCoverIds = approvedRows
          .filter((g) => g._needsCover || !g.coverImage)
          .map((g) => g.id);
        if (missingCoverIds.length > 0) {
          fetchGymCoversByIdsFromSupabase(missingCoverIds).then((coverMap) => {
            if (!coverMap || Object.keys(coverMap).length === 0) return;
            setGyms((prev) =>
              prev.map((g) => (coverMap[g.id] ? { ...g, coverImage: coverMap[g.id], _needsCover: false } : g))
            );
          });
        }

        if (toGeocode.length > 0) {
          geocodeMissingGyms(toGeocode);
        }
      })
      .catch(() => {});
  }, []);

  // User Location State (Default center: 台北大安商圈, only shown as real location when granted)
  const [userLocation, setUserLocation] = useState({
    lat: 25.0416,
    lng: 121.5438,
    name: '台北大安 (忠孝復興商圈)'
  });
  const [hasRealLocation, setHasRealLocation] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [selectedPresetLocId, setSelectedPresetLocId] = useState('loc-tp-daan');

  // Filters State (Two-tier City and District, supports SEO deep-links ?city=...&district=...)
  const [activeCity, setActiveCity] = useState(() => {
    try {
      const c = new URLSearchParams(window.location.search).get('city');
      return c || '全部縣市';
    } catch {
      return '全部縣市';
    }
  });
  const [activeDistrict, setActiveDistrict] = useState(() => {
    try {
      const d = new URLSearchParams(window.location.search).get('district');
      return d || '全部行政區';
    } catch {
      return '全部行政區';
    }
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [venueMode, setVenueMode] = useState('all'); // 'all' | 'booking_partner'
  const [focusTarget, setFocusTarget] = useState(null);
  const [sortBy, setSortBy] = useState('distance');

  // UI Selection & Modals
  const [selectedGym, setSelectedGym] = useState(null);
  const [detailModalGym, setDetailModalGym] = useState(null);
  const [detailModalMode, setDetailModalMode] = useState('view');
  const deepLinkGymHandledRef = useRef(false);

  // Auto-open specific gym from SEO deep-link (/?gym=...)
  useEffect(() => {
    if (deepLinkGymHandledRef.current || gyms.length === 0) return;
    try {
      const targetId = new URLSearchParams(window.location.search).get('gym');
      if (!targetId) return;
      const found = gyms.find((g) => String(g.id) === String(targetId));
      if (found) {
        deepLinkGymHandledRef.current = true;
        setSelectedGym(found);
        setDetailModalGym(found);
        setDetailModalMode('view');
      }
    } catch {}
  }, [gyms]);

  // Lazy-load full gallery photos only when user opens a gym's detail modal
  useEffect(() => {
    if (!detailModalGym?.id) return;
    if (Array.isArray(detailModalGym.photos) && detailModalGym.photos.length > 0) return;

    let cancelled = false;
    fetchGymPhotosByIdFromSupabase(detailModalGym.id).then((photos) => {
      if (cancelled || !Array.isArray(photos) || photos.length === 0) return;
      setDetailModalGym((prev) =>
        prev && prev.id === detailModalGym.id ? { ...prev, photos } : prev
      );
      setGyms((prev) =>
        prev.map((g) => (g.id === detailModalGym.id ? { ...g, photos } : g))
      );
    });

    return () => {
      cancelled = true;
    };
  }, [detailModalGym?.id]);
  const [bookingModalGym, setBookingModalGym] = useState(null);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [isMonetizationModalOpen, setIsMonetizationModalOpen] = useState(false);
  const [isProModalOpen, setIsProModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userRole, setUserRole] = useState('coach'); // 'coach' | 'venue'
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [onboardingUser, setOnboardingUser] = useState(null);
  const [coachArea, setCoachArea] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('gymspot_coach_profile') || '{}');
      return saved?.location || saved?.primaryAreas || '';
    } catch {
      return '';
    }
  });
  // 每次重新載入頁面產生新的隨機排序種子（未登入且未開定位時使用）
  const [sessionRandomSalt] = useState(() => Math.floor(Math.random() * 1000000000));

  // Lightweight SPA path routing (supports direct URL e.g. /about)
  const [currentPath, setCurrentPath] = useState(() => window.location.pathname);
  const [legalFromPartner, setLegalFromPartner] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('from') === 'partner';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
      try {
        setLegalFromPartner(new URLSearchParams(window.location.search).get('from') === 'partner');
      } catch {
        setLegalFromPartner(false);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = (path, { fromPartner = false } = {}) => {
    const cleanPath = (path || '/').split('?')[0];
    const keepPartnerMode = fromPartner && isLegalRoute(cleanPath);
    const nextUrl = keepPartnerMode ? `${cleanPath}?from=partner` : path;
    window.history.pushState({}, '', nextUrl);
    setCurrentPath(cleanPath);
    setLegalFromPartner(keepPartnerMode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const SHEET_SNAPS = [0.11, 0.38, 0.90];
  const [sheetSnap, setSheetSnap] = useState(1);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const asideRef = useRef(null);
  const dragRef = useRef({ startY: 0, startH: 0, mainH: 1, moved: false });

  const handleSheetPointerDown = (e) => {
    const aside = asideRef.current;
    if (!aside) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startY: e.clientY,
      startH: aside.offsetHeight,
      mainH: aside.parentElement.offsetHeight || 1,
      moved: false
    };
    setIsDraggingSheet(true);
  };
  const handleSheetPointerMove = (e) => {
    if (!isDraggingSheet) return;
    const d = dragRef.current;
    const dy = d.startY - e.clientY;
    if (Math.abs(dy) > 5) d.moved = true;
    const h = Math.min(d.mainH * 0.92, Math.max(d.mainH * 0.08, d.startH + dy));
    asideRef.current.style.setProperty('--sheet-h', `${h}px`);
  };
  const handleSheetPointerUp = (e) => {
    if (!isDraggingSheet) return;
    const d = dragRef.current;
    setIsDraggingSheet(false);
    let next;
    if (!d.moved) {
      next = (sheetSnap + 1) % SHEET_SNAPS.length;
    } else {
      const ratio = (d.startH + (d.startY - e.clientY)) / d.mainH;
      next = SHEET_SNAPS.reduce((best, s, i) =>
        Math.abs(s - ratio) < Math.abs(SHEET_SNAPS[best] - ratio) ? i : best, 0);
    }
    asideRef.current.style.removeProperty('--sheet-h');
    setSheetSnap(next);
  };
  const [isTopUpOpen, setIsTopUpOpen] = useState(false);
  const [points, setPoints] = useState(() => {
    const saved = localStorage.getItem('gymspot_points');
    return saved !== null ? Number(saved) : 300; // 預設 300 點
  });
  useEffect(() => { localStorage.setItem('gymspot_points', String(points)); }, [points]);
  const [toastMessage, setToastMessage] = useState(null);
  const [mobileTab, setMobileTab] = useState('split'); // 'split', 'list', 'map'

  // 處理藍新金流付款完成導回 (?payment=success / ?payment=failed)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const paymentStatus = params.get('payment');
      if (!paymentStatus) return;

      if (paymentStatus === 'success') {
        const orderNo = params.get('orderNo') || '';
        const pts = Number(params.get('pts') || 0);
        const amt = Number(params.get('amt') || 0);
        const processedKey = 'gymspot_processed_newebpay_orders_v1';
        const processed = JSON.parse(localStorage.getItem(processedKey) || '[]');
        if (orderNo && !processed.includes(orderNo) && pts > 0) {
          processed.push(orderNo);
          localStorage.setItem(processedKey, JSON.stringify(processed));
          setPoints((prev) => prev + pts);
          setToastMessage(`藍新金流付款成功！已新增 ${Math.floor(pts / 30)} 次預約額度（NT$ ${amt}，訂單 #${orderNo}）`);
          setTimeout(() => setToastMessage(null), 5500);
        }
      } else if (paymentStatus === 'failed') {
        const msg = params.get('msg') || '付款未完成或已取消';
        setToastMessage(`付款未完成：${msg}`);
        setTimeout(() => setToastMessage(null), 5000);
      }

      window.history.replaceState({}, '', window.location.pathname || '/');
    } catch {}
  }, []);

  // Supabase Google Auth Session Listener
  useEffect(() => {
    const syncCoachMemberFromSupabase = async (user) => {
      const email = user?.email;
      if (!email) return;
      const meta = user.user_metadata || {};
      const realName = meta.full_name || meta.name || email.split('@')[0] || '';
      let hasLocalProfile = false;
      try {
        const localSaved = localStorage.getItem('gymspot_coach_profile');
        if (localSaved) {
          const parsed = JSON.parse(localSaved);
          if (parsed?.email === email && parsed?.phone && (parsed?.location || parsed?.primaryAreas)) {
            hasLocalProfile = true;
            setCoachArea(parsed.location || parsed.primaryAreas || '');
            setOnboardingUser(null);
          }
        }
      } catch {}

      try {
        const { data: rows } = await supabase
          .from('coach_members')
          .select('*')
          .eq('email', email)
          .order('created_at', { ascending: false })
          .limit(1);
        const data = Array.isArray(rows) ? rows[0] : null;

        if (data) {
          // Always sync authoritative points from Supabase so manual admin top-ups take effect immediately
          if (typeof data.points === 'number') {
            setPoints(data.points);
          }
          const areaVal = data.primary_areas || data.location || '';
          if (data.phone && areaVal) {
            localStorage.setItem('gymspot_coach_profile', JSON.stringify({
              coachId: data.coach_id,
              name: data.name || realName,
              gender: data.gender || '男',
              location: areaVal,
              primaryAreas: areaVal,
              phone: data.phone,
              email: data.email,
              instagram: data.instagram || '',
              certifications: Array.isArray(data.certifications) ? data.certifications : []
            }));
            setCoachArea(areaVal);
            setOnboardingUser(null);
            return;
          }
        }
        if (!hasLocalProfile) {
          setOnboardingUser({ email, initialName: data?.name || realName });
        }
      } catch {
        if (!hasLocalProfile) {
          setOnboardingUser({ email, initialName: realName });
        }
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setIsLoggedIn(true);
        syncCoachMemberFromSupabase(session.user);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        setIsLoggedIn(true);
        const meta = session.user.user_metadata || {};
        const realName = meta.full_name || meta.name || session.user.email?.split('@')[0] || 'Google 用戶';
        setToastMessage(`Google 驗證成功！歡迎回來，${realName}`);
        setTimeout(() => setToastMessage(null), 3500);
        syncCoachMemberFromSupabase(session.user);
      } else if (event === 'SIGNED_OUT') {
        setIsLoggedIn(false);
        setOnboardingUser(null);
        setCoachArea('');
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Allow any modal (e.g. missing-cert warning in GymBookingModal) to jump straight to ProfileModal
  useEffect(() => {
    const handleOpenProfileEvent = () => {
      setBookingModalGym(null);
      setDetailModalGym(null);
      setIsProfileModalOpen(true);
    };
    const handleProfileUpdated = (e) => {
      const detail = e?.detail;
      if (detail) {
        setCoachArea(detail.location || detail.primaryAreas || '');
      }
    };
    window.addEventListener('gymspot:open-profile', handleOpenProfileEvent);
    window.addEventListener('gymspot:profile-updated', handleProfileUpdated);
    return () => {
      window.removeEventListener('gymspot:open-profile', handleOpenProfileEvent);
      window.removeEventListener('gymspot:profile-updated', handleProfileUpdated);
    };
  }, []);

  const requireAuth = (action) => {
    if (!isLoggedIn) {
      setAuthNotice('此功能需先登入才能使用');
      setIsAuthModalOpen(true);
      return;
    }
    action();
  };

  const openAuthWithNotice = () => {
    setAuthNotice('此功能需先登入才能使用');
    setIsAuthModalOpen(true);
  };

  const handleLogin = (userData) => {
    setIsLoggedIn(true);
    setUserRole('coach');
    setIsAuthModalOpen(false);
    const displayName = userData?.name || 'Alex Lin';
    setToastMessage(`Google 驗證成功！歡迎回來，${displayName}`);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const handleLoginAsCoach = handleLogin;

  const handleToggleLogin = async () => {
    if (isLoggedIn) {
      await supabase.auth.signOut().catch(() => {});
      setIsLoggedIn(false);
      setToastMessage('已成功退出登入，切換為訪客模式');
      setTimeout(() => {
        setToastMessage(null);
      }, 3000);
    } else {
      setIsAuthModalOpen(true);
    }
  };

  // City Map Focus Coordinates (全台 22 縣市完整座標)
  const CITY_COORDINATES = {
    '台北市': { lat: 25.0428, lng: 121.5450, zoom: 12 },
    '新北市': { lat: 25.0135, lng: 121.4645, zoom: 12 },
    '基隆市': { lat: 25.1276, lng: 121.7392, zoom: 12 },
    '桃園市': { lat: 24.9936, lng: 121.3010, zoom: 12 },
    '新竹市': { lat: 24.8138, lng: 120.9675, zoom: 12 },
    '新竹縣': { lat: 24.8387, lng: 121.0177, zoom: 12 },
    '苗栗縣': { lat: 24.5602, lng: 120.8214, zoom: 11 },
    '台中市': { lat: 24.1477, lng: 120.6736, zoom: 12 },
    '彰化縣': { lat: 24.0518, lng: 120.5161, zoom: 12 },
    '南投縣': { lat: 23.9609, lng: 120.9719, zoom: 11 },
    '雲林縣': { lat: 23.7092, lng: 120.4313, zoom: 11 },
    '嘉義市': { lat: 23.4801, lng: 120.4491, zoom: 13 },
    '嘉義縣': { lat: 23.4518, lng: 120.2555, zoom: 11 },
    '台南市': { lat: 22.9997, lng: 120.2270, zoom: 12 },
    '高雄市': { lat: 22.6273, lng: 120.3014, zoom: 12 },
    '屏東縣': { lat: 22.6762, lng: 120.4929, zoom: 11 },
    '宜蘭縣': { lat: 24.7021, lng: 121.7378, zoom: 11 },
    '花蓮縣': { lat: 23.9872, lng: 121.6016, zoom: 11 },
    '台東縣': { lat: 22.7583, lng: 121.1444, zoom: 11 },
    '澎湖縣': { lat: 23.5712, lng: 119.5793, zoom: 12 },
    '金門縣': { lat: 24.4493, lng: 118.3767, zoom: 12 },
    '連江縣': { lat: 26.1505, lng: 119.9499, zoom: 12 },
    '全部縣市': { lat: 23.8500, lng: 120.9500, zoom: 8 }
  };

  // Mode-filtered gyms: 'all' (全部場館) vs 'booking_partner' (僅預約系統合作場館)
  const bookingPartnerCount = useMemo(
    () => gyms.filter((g) => g.listingType !== 'exposure').length,
    [gyms]
  );

  const modeFilteredGyms = useMemo(() => {
    if (venueMode === 'booking_partner') {
      return gyms.filter((g) => g.listingType !== 'exposure');
    }
    return gyms;
  }, [gyms, venueMode]);

  const handleVenueModeChange = (nextMode) => {
    setVenueMode(nextMode);
    if (nextMode === 'booking_partner' && selectedGym?.listingType === 'exposure') {
      setSelectedGym(null);
    }
  };

  // Dynamic City List with venue count marked on the left
  const cityList = useMemo(() => {
    const counts = {};
    modeFilteredGyms.forEach(g => {
      counts[g.city] = (counts[g.city] || 0) + 1;
    });
    const knownOrder = ['台北市', '新北市', '台中市', '高雄市'];
    const allCities = Object.keys(TAIWAN_DISTRICTS);
    const otherCities = [
      ...allCities.filter(c => !knownOrder.includes(c)),
      ...Object.keys(counts).filter(c => !allCities.includes(c))
    ];
    const sortedCities = [...knownOrder, ...otherCities];
    // Cities with gyms first (by known order / count), empty ones after
    sortedCities.sort((a, b) => (counts[b] ? 1 : 0) - (counts[a] ? 1 : 0));
    return [
      { name: '全部縣市', count: modeFilteredGyms.length },
      ...sortedCities.map(city => ({ name: city, count: counts[city] || 0 }))
    ];
  }, [modeFilteredGyms]);

  // Dynamic District List with venue count marked on the left
  const districtList = useMemo(() => {
    const relevantGyms = activeCity === '全部縣市'
      ? modeFilteredGyms
      : modeFilteredGyms.filter(g => g.city === activeCity);

    const counts = {};
    relevantGyms.forEach(g => {
      counts[g.district] = (counts[g.district] || 0) + 1;
    });
    const allDistricts = activeCity !== '全部縣市' && TAIWAN_DISTRICTS[activeCity]
      ? TAIWAN_DISTRICTS[activeCity]
      : [];
    const names = [...allDistricts, ...Object.keys(counts).filter(d => !allDistricts.includes(d))];
    const sortedDistricts = names
      .map((d, i) => ({ d, i }))
      .sort((a, b) => ((counts[b.d] || 0) - (counts[a.d] || 0)) || (a.i - b.i))
      .map(x => x.d);
    return [
      { name: '全部行政區', count: relevantGyms.length },
      ...sortedDistricts.map(district => ({ name: district, count: counts[district] || 0 }))
    ];
  }, [modeFilteredGyms, activeCity]);

  // Filter Handlers with automatic map camera fly-to
  const handleCityChange = (cityName) => {
    setActiveCity(cityName);
    setActiveDistrict('全部行政區');
    setSelectedGym(null);
    const normCity = (cityName || '').replace(/^臺/, '台').trim();
    if (cityName === '全部縣市') {
      setFocusTarget({ ...CITY_COORDINATES['全部縣市'], _ts: Date.now() });
      return;
    }
    const cityGyms = gyms.filter(
      (g) => (g.city || '').replace(/^臺/, '台').trim() === normCity && Number.isFinite(Number(g.lat)) && Number.isFinite(Number(g.lng))
    );
    if (cityGyms.length === 1) {
      setFocusTarget({ lat: Number(cityGyms[0].lat), lng: Number(cityGyms[0].lng), zoom: 13, _ts: Date.now() });
    } else if (cityGyms.length > 1) {
      const avgLat = cityGyms.reduce((sum, g) => sum + Number(g.lat), 0) / cityGyms.length;
      const avgLng = cityGyms.reduce((sum, g) => sum + Number(g.lng), 0) / cityGyms.length;
      setFocusTarget({ lat: avgLat, lng: avgLng, zoom: 12, _ts: Date.now() });
    } else if (CITY_COORDINATES[normCity]) {
      setFocusTarget({ ...CITY_COORDINATES[normCity], _ts: Date.now() });
    } else {
      const fallback = getCityCenter(normCity);
      setFocusTarget({ lat: fallback.lat, lng: fallback.lng, zoom: 12, _ts: Date.now() });
    }
  };

  const handleDistrictChange = (districtName) => {
    setActiveDistrict(districtName);
    setSelectedGym(null);
    if (districtName === '全部行政區') {
      if (CITY_COORDINATES[activeCity]) {
        setFocusTarget(CITY_COORDINATES[activeCity]);
      }
    } else {
      const target = gyms.find(g => (activeCity === '全部縣市' || g.city === activeCity) && g.district === districtName);
      if (target) {
        setFocusTarget({ lat: target.lat, lng: target.lng, zoom: 14 });
      }
    }
  };

  const handleResetFilters = () => {
    setActiveCity('全部縣市');
    setActiveDistrict('全部行政區');
    setSearchQuery('');
    setSelectedGym(null);
    setFocusTarget(CITY_COORDINATES['全部縣市']);
  };

  // Trigger GPS Geolocation
  const handleTriggerLocate = async () => {
    setIsLocating(true);
    try {
      const pos = await getCurrentPositionAsync();
      setUserLocation({
        lat: pos.lat,
        lng: pos.lng,
        name: `我的即時 GPS 座標 (${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)})`
      });
      setHasRealLocation(true);
      setFocusTarget({ lat: pos.lat, lng: pos.lng, zoom: 14, _ts: Date.now() });
      setSelectedPresetLocId(null);
      setSelectedGym(null);
      setActiveCity('全部縣市');
      setActiveDistrict('全部行政區');
      setToastMessage('定位成功！已移動至您的目前位置');
      setTimeout(() => setToastMessage(null), 3000);
    } catch (err) {
      const isInApp = /FBAN|FBAV|Messenger|Line|Instagram/i.test(navigator.userAgent || '');
      const msg = isInApp
        ? '無法取得定位：App 內建瀏覽器（如 Messenger）通常未開放 GPS 權限，請改以 Safari 或 Chrome 開啟網頁。'
        : '無法取得目前定位：請確認瀏覽器已允許 gymspot.space 存取位置權限後再試一次。';
      setToastMessage(msg);
      setTimeout(() => setToastMessage(null), 5500);
    } finally {
      setIsLocating(false);
    }
  };

  // Auto-locate on initial load (only on main map page, silent fallback if denied)
  useEffect(() => {
    if (currentPath !== '/' && currentPath !== '') return;
    getCurrentPositionAsync()
      .then((pos) => {
        setUserLocation({
          lat: pos.lat,
          lng: pos.lng,
          name: `我的即時 GPS 座標 (${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)})`
        });
        setHasRealLocation(true);
        setSelectedPresetLocId(null);
      })
      .catch(() => {});
  }, []);

  // Handle Gym Registered Success
  const handleRegisterSuccess = (newGym) => {
    setGyms(prev => [newGym, ...prev]);
    setSelectedGym(newGym);
    setDetailModalGym(newGym);
  };

  // Calculate Distances and Apply Two-tier Filters & Sorting
  const processedGyms = useMemo(() => {
    let list = modeFilteredGyms.map((gym) => {
      const distance = calculateDistanceKm(
        userLocation.lat,
        userLocation.lng,
        gym.lat,
        gym.lng
      );
      return {
        ...gym,
        distanceKm: hasRealLocation ? distance : undefined
      };
    });

    // 1. City Filter (第一層縣市篩選)
    if (activeCity !== '全部縣市') {
      list = list.filter(gym => gym.city === activeCity);
    }

    // 2. District Filter (第二層行政區篩選)
    if (activeDistrict !== '全部行政區') {
      list = list.filter(gym => gym.district === activeDistrict);
    }

    // 3. Keyword Search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(gym => 
        gym.name.toLowerCase().includes(q) ||
        gym.address.toLowerCase().includes(q) ||
        (gym.nearMrt && gym.nearMrt.toLowerCase().includes(q)) ||
        gym.district.toLowerCase().includes(q) ||
        gym.city.toLowerCase().includes(q) ||
        (gym.tags && gym.tags.some(t => t.toLowerCase().includes(q)))
      );
    }

    // 4. Sorting
    // 優先序：
    // (1) 有開啟 GPS 定位：依即時定位由近到遠排序
    // (2) 已登入且有設定常駐區域：依教練常駐縣市/行政區最近的場館由近到遠排序
    // (3) 未登入（或未設定常駐區域）且未開定位：每次進站隨機推薦排序
    const getStableRandomRank = (id) => {
      const str = `${sessionRandomSalt}:${id || ''}`;
      let h = 2166136261;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return (h >>> 0);
    };

    let coachHomeCity = '';
    let coachHomeDistrict = '';
    let coachHomeCoords = null;
    if (!hasRealLocation && isLoggedIn && coachArea) {
      const normalizedArea = String(coachArea).replace(/臺/g, '台').trim();
      const matchedCity = Object.keys(CITY_COORDS).find((c) => normalizedArea.includes(c));
      if (matchedCity) {
        coachHomeCity = matchedCity;
        const districts = TAIWAN_DISTRICTS[matchedCity] || [];
        coachHomeDistrict = districts.find((d) => normalizedArea.includes(d)) || '';
        const districtGyms = gyms.filter(
          (g) => normalizeCityName(g.city) === matchedCity && coachHomeDistrict && g.district === coachHomeDistrict && Number.isFinite(Number(g.lat)) && Number.isFinite(Number(g.lng))
        );
        if (districtGyms.length > 0) {
          coachHomeCoords = {
            lat: districtGyms.reduce((s, g) => s + Number(g.lat), 0) / districtGyms.length,
            lng: districtGyms.reduce((s, g) => s + Number(g.lng), 0) / districtGyms.length
          };
        } else {
          coachHomeCoords = getCachedGeocode('', matchedCity, coachHomeDistrict) || getCityCenter(matchedCity);
        }
      }
    }

    list.sort((a, b) => {
      if (sortBy === 'distance') {
        // 1. 有開 GPS 定位：依即時定位由近到遠
        if (hasRealLocation) {
          return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
        }
        // 2. 已登入且有設定常駐區域：同區優先 -> 同縣市 -> 依常駐區座標由近到遠
        if (coachHomeCoords) {
          const aCity = normalizeCityName(a.city);
          const bCity = normalizeCityName(b.city);
          const aTier = aCity === coachHomeCity ? (coachHomeDistrict && a.district === coachHomeDistrict ? 0 : 1) : 2;
          const bTier = bCity === coachHomeCity ? (coachHomeDistrict && b.district === coachHomeDistrict ? 0 : 1) : 2;
          if (aTier !== bTier) return aTier - bTier;
          const distA = calculateDistanceKm(coachHomeCoords.lat, coachHomeCoords.lng, a.lat, a.lng);
          const distB = calculateDistanceKm(coachHomeCoords.lat, coachHomeCoords.lng, b.lat, b.lng);
          return distA - distB;
        }
        // 3. 未登入且未開定位：隨機排序
        return getStableRandomRank(a.id) - getStableRandomRank(b.id);
      }
      if (sortBy === 'price_low') {
        return (a.pricing.offPeakPerHour || 0) - (b.pricing.offPeakPerHour || 0);
      }
      if (sortBy === 'price_peak_low') {
        return (a.pricing.peakPerHour || 0) - (b.pricing.peakPerHour || 0);
      }
      if (sortBy === 'rating') {
        return (b.rating || 0) - (a.rating || 0);
      }
      return 0;
    });

    // 5. 若有選取場館，將該場館置頂，其餘場館依距離該場館由近到遠排序
    if (selectedGym) {
      const selectedItem = list.find(g => g.id === selectedGym.id);
      if (selectedItem) {
        const others = list
          .filter(g => g.id !== selectedGym.id)
          .sort((a, b) => {
            const distA = calculateDistanceKm(selectedGym.lat, selectedGym.lng, a.lat, a.lng);
            const distB = calculateDistanceKm(selectedGym.lat, selectedGym.lng, b.lat, b.lng);
            return distA - distB;
          });
        list = [selectedItem, ...others];
      }
    }

    return list;
  }, [modeFilteredGyms, gyms, userLocation, hasRealLocation, isLoggedIn, coachArea, sessionRandomSalt, activeCity, activeDistrict, searchQuery, sortBy, selectedGym]);

  const verifiedCount = useMemo(() => gyms.filter(g => g.isVerified).length, [gyms]);

  // Full-page /abcdggghi route (隱藏版場館入駐審核管理後台)
  if (currentPath === '/abcdggghi' || currentPath === '/abcdggghi/') {
    return (
      <AdminDashboard
        onNavigateHome={() => navigateTo('/')}
      />
    );
  }

  // Full-page Legal Routes (/terms, /privacy, /booking-terms, /refund-policy, /coach-terms, /venue-terms, /anti-fraud)
  if (isLegalRoute(currentPath)) {
    const backToPartner = () => navigateTo('/partner');
    return (
      <div style={{ minHeight: '100vh', background: '#ffffff', display: 'flex', flexDirection: 'column' }}>
        <Navbar
          hideRightControls={legalFromPartner}
          rightBackButton={legalFromPartner ? { label: '返回', onClick: backToPartner } : null}
          onNavigateHome={legalFromPartner ? backToPartner : () => navigateTo('/')}
          onOpenProfile={() => requireAuth(() => setIsProfileModalOpen(true))}
          onOpenTerms={() => navigateTo('/terms', { fromPartner: legalFromPartner })}
          onOpenAntiFraud={() => navigateTo('/anti-fraud', { fromPartner: legalFromPartner })}
          onOpenAbout={() => navigateTo('/about')}
          onOpenRegister={() => navigateTo('/partner')}
          onOpenAdmin={() => navigateTo('/admin')}
          onOpenTopUp={() => setIsTopUpOpen(true)}
        onOpenMyBookings={() => requireAuth(() => navigateTo('/my-bookings'))}
          currentPath={currentPath}
          points={points}
          isLoggedIn={isLoggedIn}
          userRole={userRole}
          onToggleLogin={handleToggleLogin}
          onOpenAuth={() => { setAuthNotice(''); setIsAuthModalOpen(true); }}
        />
        {isTopUpOpen && (
          <TopUpModal
            points={points}
            isLoggedIn={isLoggedIn}
            onRequireAuth={openAuthWithNotice}
            onClose={() => setIsTopUpOpen(false)}
            onOpenTerms={(targetPath = '/booking-terms') => {
              setIsTopUpOpen(false);
              navigateTo(targetPath);
            }}
            onTopUp={(pts, price) => {
              setPoints(p => p + pts);
              setIsTopUpOpen(false);
              setToastMessage(`方案購買成功！已開通 ${Math.floor(pts / 30)} 次預約額度 (NT$ ${price})`);
            }}
          />
        )}
        <LegalDocumentPage
          currentPath={currentPath}
          onNavigateHome={legalFromPartner ? backToPartner : () => navigateTo('/')}
          onNavigate={(path) => navigateTo(path, { fromPartner: legalFromPartner && isLegalRoute(path) })}
        />
        {isProfileModalOpen && (
          <ProfileModal
            isOpen={isProfileModalOpen}
            onClose={() => setIsProfileModalOpen(false)}
          />
        )}
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => { setIsAuthModalOpen(false); setAuthNotice(''); }}
          noticeMessage={authNotice}
          onLogin={handleLogin}
          onNavigateLegal={(path) => {
            setIsAuthModalOpen(false);
            navigateTo(path);
          }}
          onOpenVenueRegister={() => {
            setIsAuthModalOpen(false);
            navigateTo('/partner');
          }}
        />
      </div>
    );
  }

  // Full-page /venue/:venueId route (合作場館專屬後台)
  if (currentPath.startsWith('/venue/')) {
    const venueId = currentPath.replace(/^\/venue\//, '').replace(/\/+$/, '');
    return (
      <VenuePortalPage
        venueId={venueId}
        gyms={gyms}
        onNavigateHome={() => navigateTo('/')}
      />
    );
  }

  // Full-page /my-bookings route
  if (currentPath === '/my-bookings' || currentPath === '/my-bookings/') {
    return (
      <div style={{ minHeight: '100vh', background: '#ffffff', display: 'flex', flexDirection: 'column' }}>
        <Navbar
          onNavigateHome={() => navigateTo('/')}
          onOpenProfile={() => requireAuth(() => setIsProfileModalOpen(true))}
          onOpenTerms={() => navigateTo('/terms')}
          onOpenAntiFraud={() => navigateTo('/anti-fraud')}
          onOpenAbout={() => navigateTo('/about')}
          onOpenRegister={() => navigateTo('/partner')}
          onOpenAdmin={() => navigateTo('/admin')}
          onOpenTopUp={() => setIsTopUpOpen(true)}
          onOpenMyBookings={() => requireAuth(() => navigateTo('/my-bookings'))}
          currentPath={currentPath}
          points={points}
          isLoggedIn={isLoggedIn}
          userRole={userRole}
          onToggleLogin={() => setIsLoggedIn(prev => !prev)}
          onOpenAuth={() => { setAuthNotice(''); setIsAuthModalOpen(true); }}
        />
        <MyBookingsPage onBack={() => navigateTo('/')} />
      </div>
    );
  }

  // Full-page /about route
  if (currentPath === '/about' || currentPath === '/about/') {
    return (
      <div style={{ minHeight: '100vh', background: '#000000', display: 'flex', flexDirection: 'column' }}>
        <Navbar
          onNavigateHome={() => navigateTo('/')}
          onOpenProfile={() => requireAuth(() => setIsProfileModalOpen(true))}
          onOpenTerms={() => navigateTo('/terms')}
          onOpenAntiFraud={() => navigateTo('/anti-fraud')}
          onOpenAbout={() => navigateTo('/about')}
          onOpenRegister={() => navigateTo('/partner')}
          onOpenAdmin={() => navigateTo('/admin')}
          onOpenTopUp={() => setIsTopUpOpen(true)}
        onOpenMyBookings={() => requireAuth(() => navigateTo('/my-bookings'))}
          currentPath="/about"
          points={points}
          isLoggedIn={isLoggedIn}
          userRole={userRole}
          onToggleLogin={handleToggleLogin}
          onOpenAuth={() => { setAuthNotice(''); setIsAuthModalOpen(true); }}
        />
        {isTopUpOpen && (
          <TopUpModal
            points={points}
            isLoggedIn={isLoggedIn}
            onRequireAuth={openAuthWithNotice}
            onClose={() => setIsTopUpOpen(false)}
            onOpenTerms={(targetPath = '/booking-terms') => {
              setIsTopUpOpen(false);
              navigateTo(targetPath);
            }}
            onTopUp={(pts, price) => {
              setPoints(p => p + pts);
              setIsTopUpOpen(false);
              setToastMessage(`方案購買成功！已開通 ${Math.floor(pts / 30)} 次預約額度 (NT$ ${price})`);
            }}
          />
        )}
        <AboutPage
          gymCount={gyms.length}
          onNavigateHome={() => navigateTo('/')}
          onOpenRegister={() => navigateTo('/partner')}
          onOpenTerms={(targetPath = '/terms') => navigateTo(targetPath)}
          onOpenAntiFraud={() => navigateTo('/anti-fraud')}
        />
        {isProfileModalOpen && (
          <ProfileModal
            isOpen={isProfileModalOpen}
            onClose={() => setIsProfileModalOpen(false)}
          />
        )}
        <TermsModal
          isOpen={isTermsModalOpen}
          onClose={() => setIsTermsModalOpen(false)}
        />
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => { setIsAuthModalOpen(false); setAuthNotice(''); }}
          noticeMessage={authNotice}
          onLogin={handleLogin}
          onOpenVenueRegister={() => {
            setIsAuthModalOpen(false);
            navigateTo('/partner');
          }}
        />
      </div>
    );
  }

  // Full-page /partner (健身房/工作室場租服務登記上架專屬頁面)
  if (
    currentPath === '/partner' || 
    currentPath === '/partner/' || 
    currentPath === '/register' || 
    currentPath === '/register/' || 
    currentPath === '/gym-register' || 
    currentPath === '/join'
  ) {
    return (
      <div style={{ minHeight: '100vh', background: '#000000', display: 'flex', flexDirection: 'column' }}>
        <Navbar
          hideRightControls={true}
          onNavigateHome={() => navigateTo('/partner')}
          onOpenProfile={() => requireAuth(() => setIsProfileModalOpen(true))}
          onOpenTerms={() => navigateTo('/terms', { fromPartner: true })}
          onOpenAntiFraud={() => navigateTo('/anti-fraud', { fromPartner: true })}
          onOpenAbout={() => navigateTo('/about')}
          onOpenRegister={() => navigateTo('/partner')}
          onOpenAdmin={() => navigateTo('/admin')}
          onOpenTopUp={() => setIsTopUpOpen(true)}
        onOpenMyBookings={() => requireAuth(() => navigateTo('/my-bookings'))}
          currentPath="/partner"
          points={points}
          isLoggedIn={isLoggedIn}
          userRole={userRole}
          onToggleLogin={handleToggleLogin}
          onOpenAuth={() => { setAuthNotice(''); setIsAuthModalOpen(true); }}
        />
        {isTopUpOpen && (
          <TopUpModal
            points={points}
            isLoggedIn={isLoggedIn}
            onRequireAuth={openAuthWithNotice}
            onClose={() => setIsTopUpOpen(false)}
            onOpenTerms={(targetPath = '/booking-terms') => {
              setIsTopUpOpen(false);
              navigateTo(targetPath, { fromPartner: true });
            }}
            onTopUp={(pts, price) => {
              setPoints(p => p + pts);
              setIsTopUpOpen(false);
              setToastMessage(`方案購買成功！已開通 ${Math.floor(pts / 30)} 次預約額度 (NT$ ${price})`);
            }}
          />
        )}
        <GymRegisterPage
          onNavigateHome={() => navigateTo('/partner')}
          onOpenTerms={(targetPath = '/terms') => navigateTo(targetPath, { fromPartner: true })}
          onOpenAntiFraud={() => navigateTo('/anti-fraud', { fromPartner: true })}
          onRegisterSuccess={handleRegisterSuccess}
        />
        {isProfileModalOpen && (
          <ProfileModal
            isOpen={isProfileModalOpen}
            onClose={() => setIsProfileModalOpen(false)}
          />
        )}
        <TermsModal
          isOpen={isTermsModalOpen}
          onClose={() => setIsTermsModalOpen(false)}
        />
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => { setIsAuthModalOpen(false); setAuthNotice(''); }}
          noticeMessage={authNotice}
          onLogin={handleLogin}
          onOpenVenueRegister={() => {
            setIsAuthModalOpen(false);
            navigateTo('/partner');
          }}
        />
        <CoachOnboardingModal
        isOpen={Boolean(onboardingUser)}
        email={onboardingUser?.email || ''}
        initialName={onboardingUser?.initialName || ''}
        onComplete={async (profileData) => {
          const coachId = `C${String(Date.now()).slice(-5)}`;
          const payload = {
            coach_id: coachId,
            name: profileData.name,
            gender: profileData.gender,
            primary_areas: profileData.location,
            phone: profileData.phone,
            email: profileData.email,
            instagram: profileData.instagram,
            certifications: profileData.certifications,
            points: 0
          };
          await supabase.from('coach_members').upsert(payload, { onConflict: 'coach_id' });
          localStorage.setItem('gymspot_coach_profile', JSON.stringify({
            coachId,
            ...profileData
          }));
          setCoachArea(profileData.location || '');
          setPoints(0);
          setOnboardingUser(null);
          setToastMessage(`歡迎加入 GYMspot，${profileData.name}！`);
          setTimeout(() => setToastMessage(null), 3500);
        }}
      />
      {toastMessage && (
          <div 
            id="toast-notification"
            style={{
              position: 'fixed',
              bottom: '24px',
              right: '24px',
              zIndex: 3000,
              background: 'rgba(0, 0, 0, 0.96)',
              border: '1px solid #b4ff04',
              color: '#f8fafc',
              padding: '12px 20px',
              borderRadius: '12px',
              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.6), 0 0 16px rgba(180, 255, 4, 0.25)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '13px',
              fontWeight: 700
            }}
          >
            <CheckCircle2 size={18} color="#b4ff04" />
            <span>{toastMessage}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ height: '100vh', maxHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#000000', overflow: 'hidden' }}>
      {/* 1. Header Navbar */}
      <Navbar
        onOpenProfile={() => requireAuth(() => setIsProfileModalOpen(true))}
        onOpenTerms={() => navigateTo('/terms')}
        onOpenAntiFraud={() => navigateTo('/anti-fraud')}
        onOpenAbout={() => navigateTo('/about')}
        onOpenRegister={() => navigateTo('/partner')}
        onOpenAdmin={() => navigateTo('/admin')}
        onOpenTopUp={() => setIsTopUpOpen(true)}
        onOpenMyBookings={() => requireAuth(() => navigateTo('/my-bookings'))}
        points={points}
        isLoggedIn={isLoggedIn}
        userRole={userRole}
        onToggleLogin={handleToggleLogin}
        onOpenAuth={() => { setAuthNotice(''); setIsAuthModalOpen(true); }}
      />
      {isTopUpOpen && (
        <TopUpModal
          points={points}
          isLoggedIn={isLoggedIn}
          onRequireAuth={openAuthWithNotice}
          onClose={() => setIsTopUpOpen(false)}
          onOpenTerms={(targetPath = '/booking-terms') => {
            setIsTopUpOpen(false);
            navigateTo(targetPath);
          }}
          onTopUp={(pts, price) => {
            setPoints(p => p + pts);
            setIsTopUpOpen(false);
            setToastMessage(`方案購買成功！已開通 ${Math.floor(pts / 30)} 次預約額度 (NT$ ${price})`);
          }}
        />
      )}

      {/* 2. Main Workspace: Left Controls & List + Right Full Map */}
      <main className="app-main" style={{
        flex: 1,
        minHeight: 0,
        height: 'calc(100vh - 68px)',
        maxHeight: 'calc(100vh - 68px)',
        display: 'flex',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Left Column: All Features (Search, Filters, Gym Cards) */}
        <aside
          ref={asideRef}
          className={`app-aside${isDraggingSheet ? ' dragging' : ''}`}
          style={{ '--snap-h': `${SHEET_SNAPS[sheetSnap] * 100}%`,
          width: '490px',
          minWidth: '420px',
          maxWidth: '520px',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background: '#000000',
          borderRight: '1px solid #141414',
          zIndex: 10,
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div
            className="sheet-handle-zone"
            onPointerDown={handleSheetPointerDown}
            onPointerMove={handleSheetPointerMove}
            onPointerUp={handleSheetPointerUp}
            onPointerCancel={handleSheetPointerUp}
            aria-label="展開或收合清單"
          >
            <div className="sheet-handle" />
          </div>
          {/* Top of Sidebar: Mode Toggle + Two-tier City & District Filter */}
          <div style={{ flexShrink: 0 }}>
            <CoachMapFilter
              activeCity={activeCity}
              onCityChange={handleCityChange}
              activeDistrict={activeDistrict}
              onDistrictChange={handleDistrictChange}
              cityList={cityList}
              districtList={districtList}
              onResetFilters={handleResetFilters}
              venueMode={venueMode}
              onVenueModeChange={handleVenueModeChange}
              allCount={gyms.length}
              bookingPartnerCount={bookingPartnerCount}
            />
          </div>

          {/* Scrollable Gym Cards Results List */}
          <div className="app-list-scroll" style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px 20px 50px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}>
            {/* Header inside list */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px' }}>
              <span style={{ fontSize: '14px', fontWeight: 700, color: '#e2e8f0' }}>
                {venueMode === 'booking_partner' ? '預約系統合作場館清單' : '場租健身房清單'} ({processedGyms.length})
              </span>
            </div>

            {/* Cards List */}
            {processedGyms.length === 0 ? (
              <div style={{
                background: '#0f0f0f',
                border: '1px dashed #141414',
                borderRadius: '16px',
                padding: '40px 20px',
                textAlign: 'center',
                marginTop: '10px'
              }}>
                <AlertCircle size={36} color="#64748b" style={{ margin: '0 auto 12px' }} />
                <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#f8fafc', marginBottom: '6px' }}>
                  沒有找到符合的場租健身房
                </h3>
                <p style={{ fontSize: '13px', color: '#94a3b8', marginBottom: '16px' }}>
                  目前所選區域暫無符合條件的場租健身房。
                </p>
                <button
                  onClick={handleResetFilters}
                  style={{
                    background: '#b4ff04',
                    color: '#0a1402',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '8px 16px',
                    fontSize: '13px',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  清除所有篩選條件
                </button>
              </div>
            ) : (
              processedGyms.map((gym) => (
                <GymCard
                  key={gym.id}
                  gym={gym}
                  userLat={userLocation.lat}
                  userLng={userLocation.lng}
                  isSelected={selectedGym && selectedGym.id === gym.id}
                  onSelect={() => setSelectedGym(gym)}
                  onOpenBooking={(targetGym) => {
                    trackGaEvent('click_gym_booking', {
                      gym_id: targetGym?.id || '',
                      gym_name: targetGym?.name || '',
                      city: targetGym?.city || ''
                    });
                    requireAuth(() => setBookingModalGym(targetGym));
                  }}
                  onOpenDetail={(targetGym, mode = 'view') => {
                    if (mode === 'booking') {
                      trackGaEvent('click_gym_booking', {
                        gym_id: targetGym?.id || '',
                        gym_name: targetGym?.name || '',
                        city: targetGym?.city || ''
                      });
                      if (!isLoggedIn) {
                        openAuthWithNotice();
                        return;
                      }
                    } else {
                      trackGaEvent('view_gym_detail', {
                        gym_id: targetGym?.id || '',
                        gym_name: targetGym?.name || '',
                        city: targetGym?.city || ''
                      });
                    }
                    setDetailModalGym(targetGym);
                    setDetailModalMode(mode);
                  }}
                />
              ))
            )}

          </div>
        </aside>

        {/* Right Column: Full Interactive Leaflet Map */}
        <section className="app-map" style={{
          flex: 1,
          height: '100%',
          position: 'relative',
          overflow: 'hidden',
          background: '#000000'
        }}>
          <LeafletMap
            gyms={processedGyms}
            userLat={hasRealLocation ? userLocation.lat : null}
            userLng={hasRealLocation ? userLocation.lng : null}
            selectedGym={selectedGym}
            onSelectGym={(gym) => setSelectedGym(gym)}
            onOpenDetail={(gym) => setDetailModalGym(gym)}
            onRequestLocate={handleTriggerLocate}
            isLocating={isLocating}
            focusTarget={focusTarget}
          />
        </section>
      </main>

      {/* 5. Modals */}
      {detailModalGym && (
        <GymDetailModal
          gym={detailModalGym}
          userLat={userLocation.lat}
          userLng={userLocation.lng}
          mode={detailModalMode}
          isLoggedIn={isLoggedIn}
          onRequireAuth={openAuthWithNotice}
          onOpenBooking={(targetGym) => requireAuth(() => setBookingModalGym(targetGym))}
          onClose={() => setDetailModalGym(null)}
          userPoints={points}
          onDeductPoints={(pts) => {
            setPoints((p) => {
              const nextPts = Math.max(0, p - pts);
              try {
                const email = JSON.parse(localStorage.getItem('gymspot_coach_profile') || '{}')?.email;
                if (email) {
                  supabase.from('coach_members').update({ points: nextPts }).eq('email', email).then(() => {});
                }
              } catch {}
              return nextPts;
            });
          }}
          onOpenTopUp={() => setIsTopUpOpen(true)}
        onOpenMyBookings={() => requireAuth(() => navigateTo('/my-bookings'))}
          onBookingSuccess={() => {}}
        />
      )}

      {/* 6. Gym Booking Modal (小時制場租時段預約) */}
      {bookingModalGym && (
        <GymBookingModal
          gym={bookingModalGym}
          isOpen={Boolean(bookingModalGym)}
          onClose={() => setBookingModalGym(null)}
          userPoints={points}
          onDeductPoints={(pts) => {
            setPoints((p) => {
              const nextPts = Math.max(0, p - pts);
              try {
                const email = JSON.parse(localStorage.getItem('gymspot_coach_profile') || '{}')?.email;
                if (email) {
                  supabase.from('coach_members').update({ points: nextPts }).eq('email', email).then(() => {});
                }
              } catch {}
              return nextPts;
            });
          }}
          onOpenTopUp={() => setIsTopUpOpen(true)}
        onOpenMyBookings={() => requireAuth(() => navigateTo('/my-bookings'))}
          onBookingSuccess={() => {}}
        />
      )}

      {isMonetizationModalOpen && (
        <MonetizationModal
          isOpen={isMonetizationModalOpen}
          onClose={() => setIsMonetizationModalOpen(false)}
        />
      )}

      {isProModalOpen && (
        <CoachProModal
          isOpen={isProModalOpen}
          onClose={() => setIsProModalOpen(false)}
        />
      )}

      {/* Coach Profile Modal (個人頁面) */}
      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />

      {/* Platform Terms Modal (條款) */}
      <TermsModal
        isOpen={isTermsModalOpen}
        onClose={() => setIsTermsModalOpen(false)}
      />

      {/* Auth Modal (正常的登入/註冊) */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => { setIsAuthModalOpen(false); setAuthNotice(''); }}
        noticeMessage={authNotice}
        onLogin={handleLogin}
        onOpenVenueRegister={() => {
          setIsAuthModalOpen(false);
          navigateTo('/partner');
        }}
      />

      {/* Toast Notification */}
      <CoachOnboardingModal
        isOpen={Boolean(onboardingUser)}
        email={onboardingUser?.email || ''}
        initialName={onboardingUser?.initialName || ''}
        onComplete={async (profileData) => {
          const coachId = `C${String(Date.now()).slice(-5)}`;
          const payload = {
            coach_id: coachId,
            name: profileData.name,
            gender: profileData.gender,
            primary_areas: profileData.location,
            phone: profileData.phone,
            email: profileData.email,
            instagram: profileData.instagram,
            certifications: profileData.certifications,
            points: 0
          };
          await supabase.from('coach_members').upsert(payload, { onConflict: 'coach_id' });
          localStorage.setItem('gymspot_coach_profile', JSON.stringify({
            coachId,
            ...profileData
          }));
          setCoachArea(profileData.location || '');
          setPoints(0);
          setOnboardingUser(null);
          setToastMessage(`歡迎加入 GYMspot，${profileData.name}！`);
          setTimeout(() => setToastMessage(null), 3500);
        }}
      />
      {toastMessage && (
        <div 
          id="toast-notification"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 3000,
            background: 'rgba(0, 0, 0, 0.96)',
            border: '1px solid #b4ff04',
            color: '#f8fafc',
            padding: '12px 20px',
            borderRadius: '12px',
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.6), 0 0 16px rgba(180, 255, 4, 0.25)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '13px',
            fontWeight: 700
          }}
        >
          <CheckCircle2 size={18} color="#b4ff04" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
