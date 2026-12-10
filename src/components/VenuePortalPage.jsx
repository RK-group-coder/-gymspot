import React, { useState, useEffect, useMemo } from 'react';
import { uploadGymImageToStorage } from '../lib/imageStorage';
import {
  ArrowLeft,
  Lock,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  KeyRound,
  Copy,
  Check,
  Eye,
  EyeOff
} from 'lucide-react';
import {
  getVenuePortalCreds,
  updateVenuePortalPasscode,
  getVenueBookings,
  updateVenueBookingStatus,
  getVenueScheduleOverride,
  saveVenueScheduleOverride,
  DEFAULT_VENUE_PASSCODE
} from '../utils/venuePortalStore';
import {
  updateGymProfileInSupabase,
  updateGymScheduleInSupabase,
  fetchVenueScheduleFromSupabase,
  fetchVenueBookingsFromSupabase,
  updateVenueBookingStatusInSupabase,
  fetchGymByIdFromSupabase
} from '../lib/supabaseService';

const WEEKDAYS = [
  { key: 1, label: '週一' },
  { key: 2, label: '週二' },
  { key: 3, label: '週三' },
  { key: 4, label: '週四' },
  { key: 5, label: '週五' },
  { key: 6, label: '週六' },
  { key: 7, label: '週日' }
];

const HOURS = Array.from({ length: 16 }, (_, i) => 8 + i);

export default function VenuePortalPage({ venueId, gyms = [], onNavigateHome }) {
  const [remoteVenue, setRemoteVenue] = useState(null);

  useEffect(() => {
    let active = true;
    fetchGymByIdFromSupabase(venueId).then((found) => {
      if (active && found) setRemoteVenue(found);
    });
    return () => { active = false; };
  }, [venueId]);

  // 從現有場館、Supabase 與審核後台資料尋找此場館
  const venue = useMemo(() => {
    const fromGyms = gyms.find((g) => g.id === venueId);
    if (remoteVenue && fromGyms) return { ...fromGyms, ...remoteVenue };
    if (remoteVenue) return remoteVenue;
    if (fromGyms) return fromGyms;
    try {
      const apps = JSON.parse(localStorage.getItem('gymspot_admin_applications_v1') || '[]');
      const found = apps.find((a) => a.id === venueId);
      if (found) return found;
    } catch {}
    return {
      id: venueId,
      name: '合作場館',
      shortName: '合作場館',
      address: '',
      availableSchedule: null
    };
  }, [venueId, gyms, remoteVenue]);

  const venueDisplayTitle = venue.shortName || venue.brand || venue.name || '合作場館';

  const [creds, setCreds] = useState(() => getVenuePortalCreds(venueId));
  const [isAuthed, setIsAuthed] = useState(() => {
    return sessionStorage.getItem(`gymspot_venue_authed_${venueId}`) === 'true';
  });
  const [isDefaultPasscode, setIsDefaultPasscode] = useState(() => {
    const saved = sessionStorage.getItem(`gymspot_venue_is_default_${venueId}`);
    if (saved === 'false') return false;
    if (saved === 'true') return true;
    return creds?.passcode === DEFAULT_VENUE_PASSCODE;
  });
  const [passInput, setPassInput] = useState('');
  const [showPassInput, setShowPassInput] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState('bookings'); // 'bookings' | 'schedule' | 'settings'

  const handleSwitchTab = (nextTab) => {
    if (nextTab === activeTab) return;
    if (isEditingProfile || isEditingDefaultSchedule) {
      const ok = window.confirm('您有尚未儲存的變更，確定要離開目前區塊嗎？\n（若未點擊儲存，本次修改將不會保留）');
      if (!ok) return;
      setIsEditingProfile(false);
      setIsEditingDefaultSchedule(false);
    }
    setActiveTab(nextTab);
  };
  const [isMobileView, setIsMobileView] = useState(() => {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || '';
    return window.innerWidth < 900 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  });
  useEffect(() => {
    const checkViewport = () => {
      const ua = navigator.userAgent || '';
      setIsMobileView(
        window.innerWidth < 900 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)
      );
    };
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);
  const [bookings, setBookings] = useState(() => getVenueBookings(venueId));

  // 時段與休假設定
  const [scheduleOverride, setScheduleOverride] = useState(() => {
    const ov = getVenueScheduleOverride(venueId);
    if (!ov.weeklySchedule) {
      const base = {};
      if (venue.availableSchedule && Object.keys(venue.availableSchedule).length > 0) {
        Object.assign(base, venue.availableSchedule);
      } else {
        WEEKDAYS.forEach((d) => HOURS.forEach((h) => { base[`${d.key}-${h}`] = true; }));
      }
      return { ...ov, weeklySchedule: base };
    }
    return ov;
  });

  // 特定日期休假 / 單時段劃除輸入
  const [holidayDateInput, setHolidayDateInput] = useState(() => {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  });
  const [pendingHolidayConfirm, setPendingHolidayConfirm] = useState(null);
  const [showPartnerTermsModal, setShowPartnerTermsModal] = useState(false);
  const [showSitePreviewModal, setShowSitePreviewModal] = useState(false);
  const [blockSlotDate, setBlockSlotDate] = useState(() => {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  });
  const [blockSlotHour, setBlockSlotHour] = useState(14);

  // 密碼修改
  const [newPasscode, setNewPasscode] = useState('');
  const [passSavedMsg, setPassSavedMsg] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    const mergeBookings = (remoteList) => {
      const localList = getVenueBookings(venueId);
      const map = new Map();
      (Array.isArray(localList) ? localList : []).forEach((b) => map.set(b.bookingId, b));
      (Array.isArray(remoteList) ? remoteList : []).forEach((b) => {
        const existing = map.get(b.bookingId);
        map.set(b.bookingId, existing ? { ...existing, ...b } : b);
      });
      return Array.from(map.values()).sort((a, b) => (b.createdTimestamp || 0) - (a.createdTimestamp || 0));
    };

    const syncFromSupabase = async () => {
      const remote = await fetchVenueBookingsFromSupabase(venueId);
      if (Array.isArray(remote)) {
        setBookings(mergeBookings(remote));
      } else {
        setBookings(getVenueBookings(venueId));
      }
    };

    const syncScheduleFromSupabase = async () => {
      const remoteOv = await fetchVenueScheduleFromSupabase(venueId);
      if (remoteOv) {
        setScheduleOverride(remoteOv);
        saveVenueScheduleOverride(venueId, remoteOv);
      }
    };

    syncFromSupabase();
    syncScheduleFromSupabase();
    const poll = setInterval(syncFromSupabase, 20000);
    const refreshBookings = () => setBookings((prev) => mergeBookings(prev));
    window.addEventListener('gymspot_venue_bookings_updated', refreshBookings);
    return () => {
      clearInterval(poll);
      window.removeEventListener('gymspot_venue_bookings_updated', refreshBookings);
    };
  }, [venueId]);

  const handleLogin = async (e) => {
    e.preventDefault();
    const entered = passInput.trim();
    try {
      const resp = await fetch('/api/venue-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify', venueId, passcode: entered })
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.ok) {
          const isDef = Boolean(data.isDefault);
          setIsAuthed(true);
          setIsDefaultPasscode(isDef);
          setAuthError('');
          sessionStorage.setItem(`gymspot_venue_authed_${venueId}`, 'true');
          sessionStorage.setItem(`gymspot_venue_is_default_${venueId}`, String(isDef));
          return;
        } else {
          setAuthError('密碼錯誤，請重新輸入');
          return;
        }
      }
    } catch {
      // Fallback to localStorage if /api/venue-auth is unavailable (e.g. local Vite dev)
    }
    const latest = getVenuePortalCreds(venueId);
    const expected = latest.passcode || DEFAULT_VENUE_PASSCODE;
    if (entered === expected) {
      const isDef = entered === DEFAULT_VENUE_PASSCODE;
      setIsAuthed(true);
      setIsDefaultPasscode(isDef);
      setAuthError('');
      sessionStorage.setItem(`gymspot_venue_authed_${venueId}`, 'true');
      sessionStorage.setItem(`gymspot_venue_is_default_${venueId}`, String(isDef));
    } else {
      setAuthError('密碼錯誤，請重新輸入');
    }
  };

  const [inboxFilter, setInboxFilter] = useState('pending'); // 'pending' | 'approved' | 'cancelled' | 'all'
  const [expandedBookingId, setExpandedBookingId] = useState(null);
  const [reviewModal, setReviewModal] = useState(null); // { booking, action: 'approved' | 'cancelled', note: '' }
  const [newQuickReply, setNewQuickReply] = useState('');
  const quickRepliesKey = `gymspot_venue_quick_replies_${venueId}`;
  const [quickReplies, setQuickReplies] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(`gymspot_venue_quick_replies_${venueId}`) || 'null');
      if (Array.isArray(saved) && saved.length > 0) return saved.slice(0, 10);
    } catch {}
    return [
      '請記得攜帶身分證與專業證照正本供現場核對。',
      '請提前 10 分鐘至櫃檯報到，現場備有飲水機與置物櫃。',
      '該時段場館已有其他活動安排，敬請見諒。'
    ];
  });

  const saveQuickReplies = (nextList) => {
    const trimmed = nextList.slice(0, 10);
    setQuickReplies(trimmed);
    try {
      localStorage.setItem(quickRepliesKey, JSON.stringify(trimmed));
    } catch {}
  };

  const computeReplyDeadline = (ts) => {
    const d = ts ? new Date(ts) : new Date();
    if (Number.isNaN(d.getTime())) return new Date(Date.now() + 90 * 60 * 1000);
    const h = d.getHours();
    if (h >= 8 && h < 22) {
      return new Date(d.getTime() + 90 * 60 * 1000);
    }
    const base = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8, 0, 0, 0);
    if (h >= 22) base.setDate(base.getDate() + 1);
    return new Date(base.getTime() + 90 * 60 * 1000); // 09:30
  };

  useEffect(() => {
    const now = new Date();
    setBookings((prev) => {
      let changed = false;
      const next = prev.map((b) => {
        if (b.status !== 'pending') return b;
        const deadline = computeReplyDeadline(b.createdAt || b.submittedAt);
        if (now > deadline) {
          changed = true;
          return {
            ...b,
            status: 'auto_rejected',
            autoRejected: true,
            autoRejectedAt: deadline.toISOString(),
            reviewedAt: deadline.toISOString()
          };
        }
        return b;
      });
      return changed ? next : prev;
    });
  }, []);

  const formatDateTime = (ts) => {
    if (!ts) return '—';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return String(ts);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}/${mm}/${dd} ${hh}:${min}`;
  };

  const handleBookingAction = (bookingId, nextStatus, note = '') => {
    updateVenueBookingStatus(bookingId, nextStatus, note);
    updateVenueBookingStatusInSupabase(bookingId, nextStatus, note);
    const targetBooking = bookings.find((item) => item.bookingId === bookingId);
    const coachEmail = targetBooking?.coach?.email || targetBooking?.coachEmail;
    if (coachEmail && (nextStatus === 'approved' || nextStatus === 'cancelled' || nextStatus === 'rejected')) {
      const isApproved = nextStatus === 'approved';
      const venueName = targetBooking?.gymName || currentGym?.name || '合作場館';
      const slotsText = Array.isArray(targetBooking?.slots) ? targetBooking.slots.join('、') : (targetBooking?.slots || '');
      const trimmedNote = note.trim();
      fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: coachEmail,
          subject: isApproved
            ? `【GYMspot 預約成功】${venueName} 已同意您的預約 (#${bookingId})`
            : `【GYMspot 預約未成立】${venueName} 已婉拒您的預約 (#${bookingId})`,
          html: `
            <div style="font-family: sans-serif; line-height: 1.7; color: #111827; max-width: 600px;">
              <h2 style="color: ${isApproved ? '#15803d' : '#b91c1c'};">
                ${isApproved ? '恭喜！您的場租預約已成功成立' : '通知：您的場租預約未成立（已自動退還額度）'}
              </h2>
              <p style="color: #111827;"><strong>預約單號：</strong>#${bookingId}</p>
              <p style="color: #111827;"><strong>預約場館：</strong>${venueName}</p>
              <p style="color: #111827;"><strong>預約日期：</strong>${targetBooking?.dateStr || ''} ${targetBooking?.dayName ? `(${targetBooking.dayName})` : ''}</p>
              <p style="color: #111827;"><strong>預約時段：</strong>${slotsText}</p>
              ${trimmedNote ? `<p style="color: #111827;"><strong>場館回覆訊息：</strong>${trimmedNote}</p>` : ''}
              <hr style="border: none; border-top: 1px solid #cbd5e1; margin: 16px 0;" />
              <p style="font-size: 13px; color: #374151;">
                ${isApproved ? '請準時前往場館報到，並記得攜帶相關專業證照正本備查。' : '本次預約額度已全額退還至您的 GYMspot 帳戶，您可前往「我的預約」查看紀錄或重新預約其他時段。'}
              </p>
            </div>
          `
        })
      }).catch(() => {});
    }
    const nowIso = new Date().toISOString();
    setBookings((prev) =>
      prev.map((item) =>
        item.bookingId === bookingId
          ? {
              ...item,
              status: nextStatus,
              reviewedAt: nowIso,
              venueNote: note.trim(),
              rejectReason: nextStatus === 'cancelled' ? note.trim() : item.rejectReason
            }
          : item
      )
    );
  };

  const persistOverride = (nextOv) => {
    setScheduleOverride(nextOv);
    saveVenueScheduleOverride(venueId, nextOv);
    updateGymScheduleInSupabase(venueId, nextOv);
  };

  const [isEditingDefaultSchedule, setIsEditingDefaultSchedule] = useState(false);

  useEffect(() => {
    if (!isEditingProfile && !isEditingDefaultSchedule) return;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isEditingProfile, isEditingDefaultSchedule]);
  const [activeSlotAction, setActiveSlotAction] = useState(null);
  const [hasUnsavedSchedule, setHasUnsavedSchedule] = useState(false);
  const [scheduleSavedMsg, setScheduleSavedMsg] = useState(false);

  const toggleWeeklySlot = (dayKey, hour) => {
    const key = `${dayKey}-${hour}`;
    const nextWeekly = {
      ...(scheduleOverride.weeklySchedule || {}),
      [key]: !scheduleOverride.weeklySchedule?.[key]
    };
    setScheduleOverride({ ...scheduleOverride, weeklySchedule: nextWeekly });
    setHasUnsavedSchedule(true);
    setScheduleSavedMsg(false);
  };

  const toggleWeekClosedSlot = (dateStr, hour) => {
    const key = `${dateStr}-${hour}`;
    const current = scheduleOverride.closedSlots || [];
    const nextClosedSlots = current.includes(key)
      ? current.filter((k) => k !== key)
      : [...current, key];
    setScheduleOverride({ ...scheduleOverride, closedSlots: nextClosedSlots });
    setHasUnsavedSchedule(true);
    setScheduleSavedMsg(false);
  };

  const handleConfirmWeeklySchedule = () => {
    persistOverride(scheduleOverride);
    setHasUnsavedSchedule(false);
    setIsEditingDefaultSchedule(false);
    setScheduleSavedMsg(true);
    setTimeout(() => setScheduleSavedMsg(false), 2500);
  };

  const handleAddClosedDate = () => {
    if (!holidayDateInput) return;
    const normalizeDate = (raw) => {
      const s = String(raw || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      const m = s.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
      if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
      return s;
    };
    const hasConfirmedBooking = (bookings || []).some((b) => {
      const bDate = normalizeDate(b.dateStr || b.date || b.bookingDate);
      return bDate === holidayDateInput && (b.status === 'confirmed' || b.status === 'approved');
    });
    if (hasConfirmedBooking) {
      alert('該日期已有教練預約且場館已同意，無法啟用整天公休功能！');
      return;
    }
    const list = scheduleOverride.closedDates || [];
    if (list.includes(holidayDateInput)) return;
    setPendingHolidayConfirm(holidayDateInput);
  };

  const confirmAddClosedDate = () => {
    if (!pendingHolidayConfirm) return;
    const list = scheduleOverride.closedDates || [];
    if (!list.includes(pendingHolidayConfirm)) {
      persistOverride({
        ...scheduleOverride,
        closedDates: [...list, pendingHolidayConfirm].sort()
      });
    }
    setPendingHolidayConfirm(null);
  };

  const handleRemoveClosedDate = (dateStr) => {
    persistOverride({
      ...scheduleOverride,
      closedDates: (scheduleOverride.closedDates || []).filter((d) => d !== dateStr)
    });
  };

  const handleAddClosedSlot = () => {
    if (!blockSlotDate) return;
    const key = `${blockSlotDate}-${blockSlotHour}`;
    const list = scheduleOverride.closedSlots || [];
    if (list.includes(key)) return;
    persistOverride({
      ...scheduleOverride,
      closedSlots: [...list, key].sort()
    });
  };

  const handleRemoveClosedSlot = (key) => {
    persistOverride({
      ...scheduleOverride,
      closedSlots: (scheduleOverride.closedSlots || []).filter((k) => k !== key)
    });
  };

  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showNewPasscode, setShowNewPasscode] = useState(false);
  const [showConfirmPasscode, setShowConfirmPasscode] = useState(false);
  const [passErrorMsg, setPassErrorMsg] = useState('');

  const mustChangePasscode = isAuthed && isDefaultPasscode;

  const handleSavePasscode = (e) => {
    e.preventDefault();
    const pwd = newPasscode.trim();
    const pwd2 = confirmPasscode.trim();
    if (pwd === 'gymspot12345') {
      setPassErrorMsg('新密碼不可與預設密碼 gymspot12345 相同');
      return;
    }
    if (pwd.length < 8) {
      setPassErrorMsg('新密碼長度需至少 8 碼');
      return;
    }
    if (!/[A-Za-z]/.test(pwd) || !/\d/.test(pwd)) {
      setPassErrorMsg('新密碼需同時包含英文字母與數字');
      return;
    }
    if (pwd !== pwd2) {
      setPassErrorMsg('兩次輸入的新密碼不一致，請重新確認');
      return;
    }
    setPassErrorMsg('');
    const updated = updateVenuePortalPasscode(venueId, pwd);
    setIsDefaultPasscode(false);
    sessionStorage.setItem(`gymspot_venue_is_default_${venueId}`, 'false');
    fetch('/api/venue-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update', venueId, passcode: pwd })
    }).catch(() => {});
    setCreds(updated);
    setNewPasscode('');
    setConfirmPasscode('');
    setPassSavedMsg('密碼已更新並同步至平台後台');
    setTimeout(() => setPassSavedMsg(''), 3000);
  };

  const [venueProfile, setVenueProfile] = useState(() => ({
    name: venue?.name || '',
    brand: venue?.brand || venue?.shortName || '',
    phone: venue?.phone || '',
    email: venue?.email || '',
    hourlyRate: venue?.pricing?.hourlyRate || venue?.hourlyRate || 200,
    gymIntro: venue?.gymIntro || '',
    coachIntro: venue?.coachIntro || '',
    coverImage: venue?.coverImage || '',
    photos: Array.isArray(venue?.photos) ? venue.photos : [],
    popupBorderStyle: venue?.popupBorderStyle || 'white'
  }));
  const [profileSavedMsg, setProfileSavedMsg] = useState('');
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  useEffect(() => {
    if (!venue) return;
    setVenueProfile({
      name: venue.name || '',
      brand: venue.brand || venue.shortName || '',
      phone: venue.phone || '',
      email: venue.email || '',
      hourlyRate: venue.pricing?.hourlyRate || venue.hourlyRate || 200,
      gymIntro: venue.gymIntro || '',
      coachIntro: venue.coachIntro || '',
      coverImage: venue.coverImage || '',
      photos: Array.isArray(venue.photos) ? venue.photos : []
    });
  }, [venue?.id, remoteVenue]);

  const readFileAsDataUrl = async (file) => {
    const uploaded = await uploadGymImageToStorage(file, venueId || 'venue', 1200, 0.8);
    if (uploaded) return uploaded;
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
  };

  const handleSaveVenueProfile = async (e) => {
    e.preventDefault();
    try {
      const raw = localStorage.getItem('gymspot_approved_gyms');
      if (raw) {
        const list = JSON.parse(raw);
        const nextList = list.map((g) =>
          g.id === venueId
            ? {
                ...g,
                name: venueProfile.name.trim() || g.name,
                brand: venueProfile.brand.trim() || g.brand,
                phone: venueProfile.phone.trim(),
                email: venueProfile.email.trim(),
                gymIntro: venueProfile.gymIntro.trim() || '無場館介紹',
                coachIntro: venueProfile.coachIntro.trim() || '無特殊介紹',
                coverImage: venueProfile.coverImage,
                photos: venueProfile.photos,
                popupBorderStyle: venueProfile.popupBorderStyle,
                pricing: {
                  ...(g.pricing || {}),
                  hourlyRate: Number(venueProfile.hourlyRate) || 200,
                  offPeakPerHour: Number(venueProfile.hourlyRate) || 200,
                  peakPerHour: Number(venueProfile.hourlyRate) || 200
                }
              }
            : g
        );
        localStorage.setItem('gymspot_approved_gyms', JSON.stringify(nextList));
      }
    } catch {}

    await updateGymProfileInSupabase(venueId, {
      name: venueProfile.name.trim(),
      brand: venueProfile.brand.trim(),
      phone: venueProfile.phone.trim(),
      hourlyRate: Number(venueProfile.hourlyRate) || 200,
      gymIntro: venueProfile.gymIntro.trim() || '無場館介紹',
      coachIntro: venueProfile.coachIntro.trim() || '無特殊介紹',
      coverImage: venueProfile.coverImage,
      photos: venueProfile.photos
    });

    setIsEditingProfile(false);
    setProfileSavedMsg('場館資料與照片已儲存並同步至前台！');
    setTimeout(() => setProfileSavedMsg(''), 3000);
  };

  const portalFullUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://www.gymspot.space'}/venue/${venueId}`;

  if (!isAuthed) {
    return (
      <div style={{
        minHeight: '100vh',
        background: 'linear-gradient(145deg, #e2e6ec 0%, #cfd5de 42%, #eceff3 72%, #c4cbd6 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        fontFamily: 'system-ui, -apple-system, sans-serif'
      }}>
        <div style={{
          width: '100%',
          maxWidth: '400px',
          background: '#ffffff', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)',
          border: '1px solid #cbd5e1',
          borderRadius: '12px',
          padding: '28px 24px',
          color: '#0f172a'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <Lock size={18} color="#94a3b8" />
            <h1 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>合作場館管理後台</h1>
          </div>
          <div style={{ fontSize: '13px', color: '#475569', marginBottom: '20px' }}>
            {venueDisplayTitle}
          </div>

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', color: '#334155', marginBottom: '6px', fontWeight: 600 }}>
                場館登入密碼（預設：gymspot12345）
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPassInput ? 'text' : 'password'}
                  value={passInput}
                  onChange={(e) => setPassInput(e.target.value)}
                  placeholder="請輸入密碼"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    padding: '10px 40px 10px 12px',
                    color: '#0f172a',
                    fontSize: '16px',
                    outline: 'none'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassInput((prev) => !prev)}
                  aria-label={showPassInput ? '隱藏密碼' : '顯示密碼'}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    color: '#475569',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '4px'
                  }}
                >
                  {showPassInput ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            {authError && (
              <div style={{ fontSize: '12px', color: '#ef4444' }}>{authError}</div>
            )}
            <button
              type="submit"
              style={{
                background: '#0f172a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '10px',
                fontSize: '14px',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              登入場館後台
            </button>
          </form>
        </div>
      </div>
    );
  }

  const pendingCount = bookings.filter((b) => b.status === 'pending').length;

  return (
    <div style={{
      minHeight: '100vh',
      width: '100%',
      maxWidth: '100vw',
      overflowX: 'hidden',
      boxSizing: 'border-box',
      background: 'linear-gradient(145deg, #e2e6ec 0%, #cfd5de 42%, #eceff3 72%, #c4cbd6 100%)',
      color: '#0f172a',
      fontFamily: 'system-ui, -apple-system, sans-serif'
    }}>
      {/* Top Bar */}
      <header style={{
        background: 'rgba(248, 250, 252, 0.88)',
        backdropFilter: 'blur(10px)',
        borderBottom: '1px solid #bcc4d0',
        padding: '14px 24px'
      }}>
        <div style={{
          maxWidth: '1200px',
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div>
              <h1 style={{ fontSize: '22px', fontWeight: 900, margin: 0, color: '#0f172a', letterSpacing: '0.02em' }}>{venueDisplayTitle}</h1>
              <div style={{ fontSize: '11.5px', color: '#475569', fontWeight: 600 }}>合作場館專屬管理後台</div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '24px' }}>
        {/* 頂部固定比例廣告牆（對齊內容左右滿寬，全裝置鎖定 16:9 比例，絕不變形） */}
        <div
          style={{
            width: '100%',
            aspectRatio: '16 / 9',
            marginBottom: '20px',
            borderRadius: '10px',
            overflow: 'hidden',
            position: 'relative',
            border: '1px solid #262626',
            background: '#000000',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.16)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            containerType: 'inline-size'
          }}
        >
          <div
            style={{
              textAlign: 'center',
              padding: '0 8%',
              maxWidth: '900px',
              userSelect: 'none'
            }}
          >
            <div
              style={{
                fontSize: 'clamp(10px, 1.4cqw, 14px)',
                letterSpacing: '0.2em',
                color: '#a3a3a3',
                fontWeight: 700,
                textTransform: 'uppercase',
                marginBottom: '1.2cqw'
              }}
            >
              GYM<span style={{ color: '#b4ff04' }}>spot</span> OFFICIAL NOTICE
            </div>
            <div
              style={{
                fontSize: 'clamp(15px, 3.2cqw, 34px)',
                fontWeight: 900,
                color: '#ffffff',
                letterSpacing: '0.04em',
                lineHeight: 1.35
              }}
            >
              感謝各位合作場館進駐肌動組 GYM<span style={{ color: '#b4ff04' }}>spot</span>
            </div>
            <div
              style={{
                fontSize: 'clamp(11px, 1.55cqw, 17px)',
                color: '#e5e5e5',
                marginTop: '1.4cqw',
                lineHeight: 1.75,
                fontWeight: 500
              }}
            >
              感謝貴場館的信任與支持，與我們一同打造更透明、便利的自由教練場租環境。
              <br />
              日後若有平台重要公告、功能更新或合作資訊，除了透過 Gmail 訊息通知外，亦會同步刊登於此版面，歡迎隨時留意。
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div style={{
          display: isMobileView ? 'grid' : 'flex',
          gridTemplateColumns: isMobileView ? 'repeat(3, minmax(0, 1fr))' : undefined,
          gap: isMobileView ? '2px' : '8px',
          borderBottom: '1px solid #b8c1ce',
          marginBottom: '22px',
          flexWrap: 'nowrap'
        }}>
          {[
            { key: 'bookings', label: `預約收件匣 (${bookings.length})${pendingCount > 0 && !isMobileView ? ` · ${pendingCount} 待確認` : ''}` },
            { key: 'schedule', label: '時段與休假管理' },
            { key: 'settings', label: '帳號與密碼設定' }
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSwitchTab(tab.key)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  borderBottom: active ? '2.5px solid #0f172a' : '2.5px solid transparent',
                  color: active ? '#0f172a' : '#475569',
                  padding: isMobileView ? '10px 4px' : '10px 16px',
                  fontSize: isMobileView ? '12px' : '13.5px',
                  fontWeight: active ? 800 : 600,
                  whiteSpace: 'nowrap',
                  textAlign: 'center',
                  cursor: 'pointer'
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: 預約收件匣 */}
        {activeTab === 'bookings' && (() => {
          const pendingList = bookings.filter((b) => b.status === 'pending');
          const approvedList = bookings.filter((b) => b.status === 'approved');
          const rejectedList = bookings.filter((b) => b.status === 'cancelled' || b.status === 'rejected' || b.status === 'auto_rejected');
          const filteredBookings =
            inboxFilter === 'pending' ? pendingList :
            inboxFilter === 'approved' ? approvedList :
            inboxFilter === 'cancelled' ? rejectedList :
            bookings;

          const filterTabs = [
            { key: 'pending', label: `待審核 (${pendingList.length})`, color: '#b45309' },
            { key: 'approved', label: `已同意 (${approvedList.length})`, color: '#10b981' },
            { key: 'cancelled', label: `已拒絕 (${rejectedList.length})`, color: '#ef4444' },
            { key: 'all', label: `全部 (${bookings.length})`, color: '#334155' }
          ];

          return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* 預約收件匣說明與審核規則 */}
            <div style={{
              background: '#ffffff', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '14px 18px',
              fontSize: '12.5px',
              color: '#475569',
              lineHeight: 1.7
            }}>
              <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a', marginBottom: '4px' }}>
                預約收件匣使用說明與審核時限
              </div>
              <div>
                當自由教練於前台送出預約申請時，此處將完整顯示教練之<strong style={{ color: '#334155' }}>姓名、性別、會員編號、聯絡電話、電子信箱、IG／社群帳號、專業證照</strong>，以及預約日期與時段。除了本網站後台外，系統亦會同步以 <strong style={{ color: '#0f172a' }}>Gmail</strong> 發送預約通知至貴場館信箱。
              </div>
              <div style={{ marginTop: '4px' }}>
                <strong style={{ color: '#15803d' }}>審核回覆時限：</strong>
                日間時段（08:00–22:00）送出之預約最遲須於 <strong style={{ color: '#0f172a' }}>1.5 小時（90 分鐘）內</strong>完成審核回覆；夜間時段（22:00–次日 08:00）送出之預約，夜間暫停倒數，統一自<strong style={{ color: '#0f172a' }}>次日 08:00 起算 1.5 小時（最晚 09:30 前）</strong>完成回覆；逾時未回覆系統將自動判定逾時失效並取消。相關規範請參閱{' '}
                <button
                  type="button"
                  onClick={() => setShowPartnerTermsModal(true)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    color: '#15803d',
                    fontWeight: 700,
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    fontSize: 'inherit'
                  }}
                >
                  GYMspot 合作場館服務條款
                </button>
                。
              </div>
            </div>

            {/* 分類標籤列 */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {filterTabs.map((t) => {
                const isActive = inboxFilter === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setInboxFilter(t.key)}
                    style={{
                      padding: '7px 14px',
                      borderRadius: '8px',
                      border: isActive ? `1.5px solid ${t.color}` : '1px solid #cbd5e1',
                      background: isActive ? '#ffffff' : '#f1f5f9',
                      color: isActive ? t.color : '#475569',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {filteredBookings.length === 0 ? (
              <div style={{
                background: '#ffffff', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                padding: '48px 20px',
                textAlign: 'center',
                color: '#475569',
                fontSize: '14px'
              }}>
                {bookings.length === 0
                  ? '目前尚無教練發送預約申請。當教練於前台送出預約時，教練完整資料將會顯示於此處。'
                  : '此分類目前沒有預約紀錄。'}
              </div>
            ) : (
              filteredBookings.map((b) => (
                <div
                  key={b.bookingId}
                  style={{
                    background: '#ffffff', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '18px 20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <span style={{ fontSize: '12px', color: '#475569', marginRight: '10px' }}>單號 #{b.bookingId}</span>
                      <strong style={{ fontSize: '16px', color: '#0f172a' }}>
                        {b.coach?.name || b.coachName || '自由教練'}
                      </strong>
                      <span style={{ fontSize: '12.5px', color: '#475569', marginLeft: '10px' }}>
                        會員編號：{b.coach?.coachId || 'A1001'}
                      </span>
                    </div>

                    <div style={{ fontSize: '12.5px', fontWeight: 700 }}>
                      {b.status === 'pending' && <span style={{ color: '#b45309' }}>待場館確認</span>}
                      {b.status === 'approved' && <span style={{ color: '#10b981' }}>已同意預約</span>}
                      {b.status === 'cancelled' && <span style={{ color: '#ef4444' }}>已取消／婉拒</span>}
                    </div>
                  </div>

                  {/* 預約時間與聯絡資訊 */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: '10px',
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    padding: '12px 14px',
                    fontSize: '13px'
                  }}>
                    <div>
                      <span style={{ color: '#64748b' }}>預約日期：</span>
                      <strong style={{ color: '#0f172a' }}>{b.dateStr} ({b.dayName})</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>預約時段：</span>
                      <strong style={{ color: '#15803d' }}>{(b.slots || []).join('、')}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>聯絡電話：</span>
                      <span style={{ color: '#0f172a' }}>{b.coach?.phone || '未提供'}</span>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Gmail：</span>
                      <span style={{ color: '#0f172a' }}>{b.coach?.email || '未提供'}</span>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Instagram：</span>
                      <span style={{ color: '#0f172a' }}>{b.coach?.instagram || '未提供'}</span>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>備註：</span>
                      <span style={{ color: '#334155' }}>{b.bookingNote || '無'}</span>
                    </div>
                  </div>

                  {/* 教練專業證照清單 */}
                  <div style={{ fontSize: '12.5px', color: '#334155' }}>
                    <span style={{ color: '#475569', fontWeight: 600 }}>教練填寫之專業證照：</span>
                    {(b.coach?.certifications || []).length > 0
                      ? b.coach.certifications.map((c) => c.name || c).join('、')
                      : '未填寫'}
                  </div>

                  {/* 申請與審核時間軸（年/月/日 時:分） */}
                  <div style={{
                    background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px',
                    padding: '10px 12px', fontSize: '12px', color: '#475569',
                    display: 'flex', flexDirection: 'column', gap: '4px'
                  }}>
                    <div><strong style={{ color: '#334155' }}>申請預約時間：</strong>{formatDateTime(b.createdAt || b.submittedAt)}</div>
                    {b.status === 'approved' && (
                      <div><strong style={{ color: '#10b981' }}>場館同意時間：</strong>{formatDateTime(b.reviewedAt || b.respondedAt)}</div>
                    )}
                    {(b.status === 'cancelled' || b.status === 'rejected') && !(b.autoRejected || b.status === 'auto_rejected') && (
                      <div><strong style={{ color: '#ef4444' }}>場館拒絕時間：</strong>{formatDateTime(b.reviewedAt || b.respondedAt)}</div>
                    )}
                    {(b.autoRejected || b.status === 'auto_rejected') && (
                      <div><strong style={{ color: '#ef4444' }}>系統自動拒絕時間：</strong>{formatDateTime(b.autoRejectedAt || b.reviewedAt)}（紀錄：場館無回覆）</div>
                    )}
                    {(b.venueNote || b.rejectReason) && (
                      <div style={{ marginTop: '4px', color: '#0f172a' }}>
                        <strong style={{ color: b.status === 'approved' ? '#15803d' : '#f87171' }}>
                          {b.status === 'approved' ? '場館提醒事項：' : '拒絕理由：'}
                        </strong>
                        {b.venueNote || b.rejectReason}
                      </div>
                    )}
                  </div>

                  {/* 操作按鈕 */}
                  {b.status === 'pending' && (
                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        onClick={() => setReviewModal({ booking: b, action: 'cancelled', note: '' })}
                        style={{
                          background: '#182030',
                          border: '1px solid #ef4444',
                          color: '#f87171',
                          borderRadius: '6px',
                          padding: '7px 14px',
                          fontSize: '12.5px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        拒絕預約
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewModal({ booking: b, action: 'approved', note: '' })}
                        style={{
                          background: '#0f172a',
                          border: 'none',
                          color: '#ffffff',
                          borderRadius: '6px',
                          padding: '7px 16px',
                          fontSize: '12.5px',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        同意預約
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}

            {/* 審核彈窗（同意提醒 / 拒絕必填理由 + 快速回覆範本最多 10 個） */}
            {reviewModal && (
              <div
                onClick={() => setReviewModal(null)}
                style={{
                  position: 'fixed', inset: 0, zIndex: 9999,
                  background: 'rgba(2, 6, 23, 0.85)', backdropFilter: 'blur(6px)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
                }}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    width: '100%', maxWidth: '540px', background: '#ffffff', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)',
                    border: `1px solid ${reviewModal.action === 'approved' ? '#15803d' : '#ef4444'}`,
                    borderRadius: '12px', padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px'
                  }}
                >
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#0f172a' }}>
                    {reviewModal.action === 'approved' ? '同意預約並傳送提醒' : '拒絕預約（請填寫理由）'}
                  </h3>
                  <div style={{ fontSize: '12.5px', color: '#475569' }}>
                    教練：<strong style={{ color: '#0f172a' }}>{reviewModal.booking.coach?.name || reviewModal.booking.coachName || '自由教練'}</strong>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                      {reviewModal.action === 'approved'
                        ? '給教練的提醒（選填，例如提醒攜帶證照核對或其他注意事項）'
                        : '拒絕理由（必填） *'}
                    </label>
                    <textarea
                      rows={3}
                      value={reviewModal.note}
                      onChange={(e) => setReviewModal({ ...reviewModal, note: e.target.value })}
                      placeholder={reviewModal.action === 'approved' ? '例如：請記得攜帶身分證與專業證照正本供現場核對。' : '請輸入拒絕原因...'}
                      style={{
                        width: '100%', boxSizing: 'border-box', background: '#f8fafc',
                        border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px',
                        color: '#0f172a', fontSize: '13px', resize: 'vertical'
                      }}
                    />
                    {reviewModal.action === 'cancelled' && !reviewModal.note.trim() && (
                      <div style={{ fontSize: '11.5px', color: '#f87171', marginTop: '4px' }}>
                        拒絕預約必須填寫理由才能送出
                      </div>
                    )}
                  </div>

                  {/* 快速回覆範本（最多 10 個） */}
                  <div style={{ borderTop: '1px solid #cbd5e1', paddingTop: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                        快速回覆範本（點擊套用・{quickReplies.length}/10）
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                      {quickReplies.map((tpl, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: '6px',
                            background: '#f8fafc', border: '1px solid #243248', borderRadius: '6px',
                            padding: '4px 8px', fontSize: '11.5px', color: '#334155'
                          }}
                        >
                          <span
                            onClick={() => setReviewModal({ ...reviewModal, note: tpl })}
                            style={{ cursor: 'pointer', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                            title={tpl}
                          >
                            {tpl}
                          </span>
                          <button
                            type="button"
                            onClick={() => saveQuickReplies(quickReplies.filter((_, i) => i !== idx))}
                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0, fontSize: '11px' }}
                            title="刪除此範本"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                    {quickReplies.length < 10 && (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <input
                          type="text"
                          value={newQuickReply}
                          onChange={(e) => setNewQuickReply(e.target.value)}
                          placeholder="新增常用快速回覆（最多存 10 個）"
                          style={{
                            flex: 1, background: '#f8fafc', border: '1px solid #cbd5e1',
                            borderRadius: '6px', padding: '6px 10px', color: '#0f172a', fontSize: '12px'
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newQuickReply.trim()) return;
                            saveQuickReplies([...quickReplies, newQuickReply.trim()]);
                            setNewQuickReply('');
                          }}
                          style={{
                            background: '#182030', border: '1px solid #334155', color: '#0f172a',
                            borderRadius: '6px', padding: '6px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer'
                          }}
                        >
                          儲存範本
                        </button>
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                    <button
                      type="button"
                      onClick={() => setReviewModal(null)}
                      style={{
                        padding: '8px 14px', borderRadius: '8px', border: '1px solid #334155',
                        background: '#f1f5f9', color: '#475569', fontSize: '13px', fontWeight: 700, cursor: 'pointer'
                      }}
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={reviewModal.action === 'cancelled' && !reviewModal.note.trim()}
                      onClick={() => {
                        if (reviewModal.action === 'cancelled' && !reviewModal.note.trim()) return;
                        handleBookingAction(reviewModal.booking.bookingId, reviewModal.action, reviewModal.note);
                        setReviewModal(null);
                      }}
                      style={{
                        padding: '8px 16px', borderRadius: '8px', border: 'none',
                        background: reviewModal.action === 'approved' ? '#15803d' : (reviewModal.note.trim() ? '#ef4444' : '#334155'),
                        color: reviewModal.action === 'approved' ? '#0a1402' : '#ffffff',
                        fontSize: '13px', fontWeight: 800,
                        cursor: (reviewModal.action === 'cancelled' && !reviewModal.note.trim()) ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {reviewModal.action === 'approved' ? '確認同意預約' : '確認拒絕預約'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
          );
        })()}

        {/* TAB 2: 時段與休假管理 */}
        {activeTab === 'schedule' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* 1. 特定日期休假（整天休息） */}
            <div style={{
              background: '#ffffff', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '18px 20px'
            }}>
              <h2 style={{ fontSize: '15px', fontWeight: 700, margin: '0 0 6px' }}>特定日期公休（整天不開放預約）</h2>
              <p style={{ fontSize: '12.5px', color: '#475569', margin: '0 0 14px', lineHeight: 1.6 }}>
                設定特定假日或公休日後，前台該日期所有時段將自動顯示為不開放。請盡量提前一週設置（因教練最早可提前一週預約；若該日已有教練預約且場館已同意，則無法啟用該日整天公休）。
              </p>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '12px' }}>
                <input
                  type="date"
                  value={holidayDateInput}
                  onChange={(e) => setHolidayDateInput(e.target.value)}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    padding: '7px 10px',
                    color: '#0f172a',
                    fontSize: '13px'
                  }}
                />
                <button
                  type="button"
                  onClick={handleAddClosedDate}
                  style={{
                    background: '#0f172a',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '8px 14px',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  設為公休日
                </button>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {(scheduleOverride.closedDates || []).length === 0 ? (
                  <span style={{ fontSize: '12px', color: '#64748b' }}>目前無設定特定公休日</span>
                ) : (
                  (scheduleOverride.closedDates || []).map((d) => (
                    <span
                      key={d}
                      style={{
                        background: '#182030',
                        border: '1px solid #334155',
                        borderRadius: '6px',
                        padding: '4px 10px',
                        fontSize: '12px',
                        color: '#ffffff',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      {d}
                      <button
                        type="button"
                        onClick={() => handleRemoveClosedDate(d)}
                        style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', padding: 0, fontWeight: 800 }}
                      >
                        ✕
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* 3. 每週常態開放時段表 */}
            <div style={{
              background: '#ffffff', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '18px 20px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
                <div>
                  <h2 style={{ fontSize: '15px', fontWeight: 700, margin: '0 0 6px' }}>每週開放時段與預約總覽</h2>
                  <p style={{ fontSize: '12.5px', color: '#475569', margin: 0, lineHeight: 1.6, maxWidth: '760px' }}>
                    若需調整固定營業時間或常態場租時段，請點擊右側「編輯排表」修改固定排表；若當週臨時有事，或已有教練透過實體／線下方式預約該時段，亦可於編輯模式中選擇「關閉本週這個時段」暫停開放。請注意：若該時段於當週已有教練預約且場館已批准，則無法進行調整。
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {scheduleSavedMsg && (
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#15803d' }}>已儲存並同步至前台</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsEditingDefaultSchedule(true)}
                    style={{
                      padding: '8px 16px',
                      borderRadius: '8px',
                      border: 'none',
                      background: '#0f172a',
                      color: '#ffffff',
                      fontSize: '13px',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    編輯排表
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '12px', fontSize: '12px', color: '#334155' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: 'rgba(180, 255, 4, 0.35)', border: '1px solid #15803d' }} />
                  預設開放（空閒）
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: '#e2e8f0', border: '1px solid #475569' }} />
                  預設未開放
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: 'rgba(239, 68, 68, 0.3)', border: '1px solid #ef4444' }} />
                  預設開放（已被預約）
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: '#f3e8ff', border: '1px solid #a855f7' }} />
                  本週暫時關閉
                </span>
              </div>
              {(() => {
                const now = new Date();
                const weekDates = Array.from({ length: 7 }, (_, i) => {
                  const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
                  const yyyy = dt.getFullYear();
                  const mm = String(dt.getMonth() + 1).padStart(2, '0');
                  const dd = String(dt.getDate()).padStart(2, '0');
                  const dayKey = dt.getDay() === 0 ? 7 : dt.getDay();
                  const weekdayObj = WEEKDAYS.find((w) => w.key === dayKey) || { key: dayKey, label: '' };
                  return {
                    ...weekdayObj,
                    dateStr: `${yyyy}-${mm}-${dd}`,
                    shortDate: `${mm}/${dd}`,
                    isToday: i === 0
                  };
                });

                const normalizeBookingDate = (raw) => {
                  const s = String(raw || '').trim();
                  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
                  const m = s.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
                  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
                  return s;
                };

                const bookedSet = new Set();
                (bookings || []).forEach((b) => {
                  if (b.status !== 'approved' && b.status !== 'confirmed') return;
                  const normDate = normalizeBookingDate(b.dateStr || b.date || b.bookingDate);
                  if (normDate && Array.isArray(b.slots)) {
                    b.slots.forEach((slot) => {
                      const m = String(slot || '').match(/^(\d{1,2})/);
                      if (m) bookedSet.add(`${normDate}-${Number(m[1])}`);
                    });
                  }
                  if (b.date && b.hour !== undefined) bookedSet.add(`${normalizeBookingDate(b.date)}-${Number(b.hour)}`);
                  if (b.bookingDate && b.startHour !== undefined) bookedSet.add(`${normalizeBookingDate(b.bookingDate)}-${Number(b.startHour)}`);
                });

                return (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'center', minWidth: '560px' }}>
                      <thead>
                        <tr>
                          <th style={{ padding: '8px', color: '#475569', borderBottom: '1px solid #cbd5e1' }}>時段</th>
                          {weekDates.map((d) => (
                            <th key={d.key} style={{ padding: '8px', color: '#0f172a', borderBottom: '1px solid #cbd5e1' }}>
                              <div>{d.label}</div>
                              <div style={{ fontSize: '10.5px', color: '#475569', fontWeight: 500 }}>{d.shortDate}</div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {HOURS.map((hr) => (
                          <tr key={hr}>
                            <td style={{ padding: '6px', color: '#475569', borderBottom: '1px solid #151c28', fontWeight: 600 }}>
                              {String(hr).padStart(2, '0')}:00
                            </td>
                            {weekDates.map((d) => {
                              const isDayClosed = (scheduleOverride.closedDates || []).includes(d.dateStr);
                              const isBooked = bookedSet.has(`${d.dateStr}-${hr}`);
                              const isDefaultOpen = !!scheduleOverride.weeklySchedule?.[`${d.key}-${hr}`];
                              const isTempClosed = (Array.isArray(scheduleOverride.closedSlots) ? scheduleOverride.closedSlots : []).includes(`${d.dateStr}-${hr}`);
                              const slotDate = new Date(`${d.dateStr}T${String(hr).padStart(2, '0')}:00:00`);
                              const isPast = slotDate < now;

                              let label = '開放';
                              let bg = '#ecfccb';
                              let border = '1px solid rgba(180, 255, 4, 0.45)';
                              let color = '#15803d';
                              let canClick = true;

                              if (isDayClosed) {
                                label = '公休';
                                bg = '#e2e8f0';
                                border = '1px solid #334155';
                                color = '#64748b';
                                canClick = false;
                              } else if (isBooked) {
                                label = '已預約';
                                bg = '#fee2e2';
                                border = '1px solid rgba(239, 68, 68, 0.5)';
                                color = '#f87171';
                                canClick = false;
                              } else if (!isDefaultOpen) {
                                label = '未開放';
                                bg = '#0f172a';
                                border = '1px solid #cbd5e1';
                                color = '#64748b';
                                canClick = false;
                              } else if (isTempClosed) {
                                label = '本週關閉';
                                bg = '#f3e8ff';
                                border = '1px solid rgba(168, 85, 247, 0.55)';
                                color = '#c084fc';
                              }

                              return (
                                <td key={d.key} style={{ padding: '3px', borderBottom: '1px solid #151c28' }}>
                                  <div
                                    style={{
                                      width: '100%',
                                      padding: '5px 0',
                                      borderRadius: '4px',
                                      border,
                                      background: bg,
                                      color,
                                      fontSize: '11.5px',
                                      fontWeight: 700,
                                      opacity: isPast ? 0.45 : 1
                                    }}
                                  >
                                    {label}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}

              {/* 大彈窗：編輯排表 */}
              {isEditingDefaultSchedule && (() => {
                const now = new Date();
                const weekDates = Array.from({ length: 7 }, (_, i) => {
                  const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
                  const yyyy = dt.getFullYear();
                  const mm = String(dt.getMonth() + 1).padStart(2, '0');
                  const dd = String(dt.getDate()).padStart(2, '0');
                  const dayKey = dt.getDay() === 0 ? 7 : dt.getDay();
                  const weekdayObj = WEEKDAYS.find((w) => w.key === dayKey) || { key: dayKey, label: '' };
                  return {
                    ...weekdayObj,
                    dateStr: `${yyyy}-${mm}-${dd}`,
                    shortDate: `${mm}/${dd}`
                  };
                });

                const normalizeBookingDate = (raw) => {
                  const s = String(raw || '').trim();
                  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
                  const m = s.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
                  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
                  return s;
                };

                const bookedSet = new Set();
                (bookings || []).forEach((b) => {
                  if (b.status !== 'approved' && b.status !== 'confirmed') return;
                  const normDate = normalizeBookingDate(b.dateStr || b.date || b.bookingDate);
                  if (normDate && Array.isArray(b.slots)) {
                    b.slots.forEach((slot) => {
                      const m = String(slot || '').match(/^(\d{1,2})/);
                      if (m) bookedSet.add(`${normDate}-${Number(m[1])}`);
                    });
                  }
                  if (b.date && b.hour !== undefined) bookedSet.add(`${normalizeBookingDate(b.date)}-${Number(b.hour)}`);
                  if (b.bookingDate && b.startHour !== undefined) bookedSet.add(`${normalizeBookingDate(b.bookingDate)}-${Number(b.startHour)}`);
                });

                return (
                  <div
                    onClick={() => { setActiveSlotAction(null); setIsEditingDefaultSchedule(false); }}
                    style={{
                      position: 'fixed', inset: 0, zIndex: 9999,
                      background: 'rgba(2, 6, 23, 0.85)', backdropFilter: 'blur(6px)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
                    }}
                  >
                    <div
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        width: '100%', maxWidth: '960px', maxHeight: '90vh',
                        background: '#ffffff', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)', border: '1px solid #243248', borderRadius: '14px',
                        padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: '14px',
                        boxShadow: '0 24px 64px rgba(0,0,0,0.65)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                        <div>
                          <h3 style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a', margin: 0 }}>編輯開放時段排表</h3>
                          <p style={{ fontSize: '12.5px', color: '#475569', margin: '4px 0 0' }}>
                            點擊「開放」時段可選擇關閉預設或僅關閉本週；點擊「未開放」時段將直接設為開放。完成後請按「確認送出修改」。
                          </p>
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => { setActiveSlotAction(null); setIsEditingDefaultSchedule(false); }}
                            style={{
                              padding: '8px 14px', borderRadius: '8px', border: '1px solid #334155',
                              background: '#f1f5f9', color: '#475569', fontSize: '13px', fontWeight: 700, cursor: 'pointer'
                            }}
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            onClick={() => { setActiveSlotAction(null); handleConfirmWeeklySchedule(); }}
                            style={{
                              padding: '8px 16px', borderRadius: '8px', border: 'none',
                              background: '#0f172a', color: '#ffffff', fontSize: '13px', fontWeight: 800, cursor: 'pointer'
                            }}
                          >
                            確認送出修改
                          </button>
                        </div>
                      </div>

                      <div style={{ overflow: 'auto', flex: 1 }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'center', minWidth: '560px' }}>
                          <thead>
                            <tr>
                              <th style={{ padding: '8px', color: '#475569', borderBottom: '1px solid #cbd5e1' }}>時段</th>
                              {weekDates.map((d) => (
                                <th key={d.key} style={{ padding: '8px', color: '#0f172a', borderBottom: '1px solid #cbd5e1' }}>
                                  <div>{d.label}</div>
                                  <div style={{ fontSize: '10.5px', color: '#475569', fontWeight: 500 }}>{d.shortDate}</div>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {HOURS.map((hr) => (
                              <tr key={hr}>
                                <td style={{ padding: '6px', color: '#475569', borderBottom: '1px solid #151c28', fontWeight: 600 }}>
                                  {String(hr).padStart(2, '0')}:00
                                </td>
                                {weekDates.map((d) => {
                                  const isDayClosed = (scheduleOverride.closedDates || []).includes(d.dateStr);
                                  const isBooked = bookedSet.has(`${d.dateStr}-${hr}`);
                                  const isDefaultOpen = !!scheduleOverride.weeklySchedule?.[`${d.key}-${hr}`];
                                  const isTempClosed = (Array.isArray(scheduleOverride.closedSlots) ? scheduleOverride.closedSlots : []).includes(`${d.dateStr}-${hr}`);

                                  let label = '開放';
                                  let bg = '#ecfccb';
                                  let border = '1px solid rgba(180, 255, 4, 0.45)';
                                  let color = '#15803d';
                                  let canClick = true;

                                  if (isDayClosed) {
                                    label = '公休'; bg = '#e2e8f0'; border = '1px solid #334155'; color = '#64748b'; canClick = false;
                                  } else if (isBooked) {
                                    label = '已預約'; bg = '#fee2e2'; border = '1px solid rgba(239, 68, 68, 0.5)'; color = '#f87171'; canClick = false;
                                  } else if (!isDefaultOpen) {
                                    label = '未開放'; bg = '#0f172a'; border = '1px solid #cbd5e1'; color = '#64748b';
                                  } else if (isTempClosed) {
                                    label = '本週關閉'; bg = '#f3e8ff'; border = '1px solid rgba(168, 85, 247, 0.55)'; color = '#c084fc';
                                  }

                                  const isSelected = activeSlotAction?.dateStr === d.dateStr && activeSlotAction?.hr === hr;
                                  const showBelow = hr <= 10;

                                  return (
                                    <td key={d.key} style={{ padding: '3px', borderBottom: '1px solid #151c28', position: 'relative' }}>
                                      <button
                                        type="button"
                                        disabled={!canClick}
                                        onClick={() => {
                                          if (!canClick) return;
                                          if (!isDefaultOpen) {
                                            setActiveSlotAction(null);
                                            toggleWeeklySlot(d.key, hr);
                                          } else if (isTempClosed) {
                                            setActiveSlotAction(null);
                                            toggleWeekClosedSlot(d.dateStr, hr);
                                          } else {
                                            setActiveSlotAction(isSelected ? null : { dayKey: d.key, dayLabel: d.label, dateStr: d.dateStr, shortDate: d.shortDate, hr });
                                          }
                                        }}
                                        style={{
                                          width: '100%', padding: '5px 0', borderRadius: '4px',
                                          border: isSelected ? '2px solid #15803d' : border,
                                          background: bg, color, fontSize: '11.5px', fontWeight: 700,
                                          cursor: canClick ? 'pointer' : 'default',
                                          boxShadow: isSelected ? '0 0 0 2px #15803d, 0 0 14px rgba(180, 255, 4, 0.55)' : 'none',
                                          position: 'relative',
                                          zIndex: isSelected ? 20 : 1
                                        }}
                                      >
                                        {label}
                                      </button>
                                      {isSelected && (
                                        <div
                                          onClick={(e) => e.stopPropagation()}
                                          style={{
                                            position: 'absolute',
                                            left: '50%',
                                            transform: 'translateX(-50%)',
                                            ...(showBelow ? { top: 'calc(100% + 8px)' } : { bottom: 'calc(100% + 8px)' }),
                                            zIndex: 50,
                                            width: '170px',
                                            background: '#f1f5f9',
                                            border: '1.5px solid #15803d',
                                            borderRadius: '10px',
                                            padding: '10px',
                                            boxShadow: '0 12px 32px rgba(0,0,0,0.75)',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '6px'
                                          }}
                                        >
                                          <div
                                            style={{
                                              position: 'absolute',
                                              left: '50%',
                                              transform: 'translateX(-50%)',
                                              width: 0,
                                              height: 0,
                                              borderLeft: '7px solid transparent',
                                              borderRight: '7px solid transparent',
                                              ...(showBelow
                                                ? { top: '-8px', borderBottom: '8px solid #15803d' }
                                                : { bottom: '-8px', borderTop: '8px solid #15803d' })
                                            }}
                                          />
                                          <div style={{ fontSize: '11px', color: '#1e293b', fontWeight: 700, textAlign: 'center' }}>
                                            {d.label} ({d.shortDate}) {String(hr).padStart(2, '0')}:00
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              toggleWeeklySlot(d.key, hr);
                                              setActiveSlotAction(null);
                                            }}
                                            style={{
                                              padding: '6px 8px', borderRadius: '6px', border: '1px solid #475569',
                                              background: '#e2e8f0', color: '#0f172a', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer'
                                            }}
                                          >
                                            關閉這個預設時段
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              toggleWeekClosedSlot(d.dateStr, hr);
                                              setActiveSlotAction(null);
                                            }}
                                            style={{
                                              padding: '6px 8px', borderRadius: '6px', border: '1px solid rgba(168, 85, 247, 0.6)',
                                              background: '#f3e8ff', color: '#7e22ce', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer'
                                            }}
                                          >
                                            關閉本週這個時段
                                          </button>
                                        </div>
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* TAB 3: 帳號與密碼設定 */}
        {activeTab === 'settings' && isMobileView && (
          <div style={{
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            padding: '36px 24px',
            maxWidth: '420px',
            margin: '24px auto',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: '12px', letterSpacing: '0.1em', color: '#475569', fontWeight: 600, marginBottom: '12px' }}>
              帳號與密碼設定
            </div>
            <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '0 0 10px' }}>
              請使用電腦版瀏覽器開啟
            </h2>
            <p style={{ fontSize: '13.5px', color: '#475569', lineHeight: 1.7, margin: 0 }}>
              為確保帳號安全與場館資料、照片編輯正確，帳號與密碼設定功能僅支援電腦裝置操作，請改以電腦登入後台進行修改。
            </p>
          </div>
        )}

        {activeTab === 'settings' && !isMobileView && (
          <>
          <div style={{
            background: '#ffffff', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)',
            border: '1px solid #cbd5e1',
            borderRadius: '10px',
            padding: '22px',
            maxWidth: '540px'
          }}>
            <h2 style={{ fontSize: '15px', fontWeight: 700, margin: '0 0 14px' }}>專屬管理網址與密碼設定</h2>

            <div style={{ marginBottom: '18px' }}>
              <div style={{ fontSize: '12px', color: '#475569', marginBottom: '6px' }}>場館專屬後台網址</div>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '8px 12px',
                fontSize: '13px',
                color: '#334155'
              }}>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{portalFullUrl}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(portalFullUrl);
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 2000);
                  }}
                  style={{
                    background: '#e2e8f0',
                    border: '1px solid #cbd5e1',
                    borderRadius: '4px',
                    color: '#0f172a',
                    fontWeight: 700,
                    padding: '4px 10px',
                    fontSize: '11.5px',
                    cursor: 'pointer'
                  }}
                >
                  {copiedUrl ? '已複製' : '複製'}
                </button>
              </div>
            </div>

            <form onSubmit={handleSavePasscode} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', color: '#475569', marginBottom: '6px' }}>
                  目前密碼：<strong style={{ color: '#0f172a' }}>{creds.passcode}</strong>
                </label>
                <div style={{ position: 'relative', marginBottom: '10px' }}>
                  <input
                    type={showNewPasscode ? 'text' : 'password'}
                    value={newPasscode}
                    onChange={(e) => { setNewPasscode(e.target.value); setPassErrorMsg(''); }}
                    placeholder="輸入新密碼（至少 8 碼，需包含英文與數字）"
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      padding: '9px 38px 9px 12px',
                      color: '#0f172a',
                      fontSize: '13.5px'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPasscode((v) => !v)}
                    title={showNewPasscode ? '隱藏密碼' : '顯示密碼'}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: '#475569',
                      cursor: 'pointer',
                      padding: '2px',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      {showNewPasscode ? (
                        <>
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </>
                      ) : (
                        <>
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </>
                      )}
                    </svg>
                  </button>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showConfirmPasscode ? 'text' : 'password'}
                    value={confirmPasscode}
                    onChange={(e) => { setConfirmPasscode(e.target.value); setPassErrorMsg(''); }}
                    placeholder="再次輸入新密碼以確認"
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      padding: '9px 38px 9px 12px',
                      color: '#0f172a',
                      fontSize: '13.5px'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPasscode((v) => !v)}
                    title={showConfirmPasscode ? '隱藏密碼' : '顯示密碼'}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: '#475569',
                      cursor: 'pointer',
                      padding: '2px',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      {showConfirmPasscode ? (
                        <>
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </>
                      ) : (
                        <>
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </>
                      )}
                    </svg>
                  </button>
                </div>
              </div>
              {passErrorMsg && (
                <div style={{ fontSize: '12.5px', color: '#f87171', fontWeight: 600 }}>{passErrorMsg}</div>
              )}
              {passSavedMsg && (
                <div style={{ fontSize: '12.5px', color: '#10b981', fontWeight: 600 }}>{passSavedMsg}</div>
              )}
              <button
                type="submit"
                style={{
                  background: '#0f172a',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '9px 16px',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  alignSelf: 'flex-start'
                }}
              >
                儲存新密碼
              </button>
            </form>
          </div>

          {/* 場館資料與照片修改（地址不可變更） + 即時預覽 */}
          <div style={{
            background: '#ffffff', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)',
            border: '1px solid #cbd5e1',
            borderRadius: '10px',
            padding: '20px',
            marginTop: '18px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div>
                <h2 style={{ fontSize: '15px', fontWeight: 700, margin: '0 0 6px' }}>場館資料與照片管理</h2>
                <p style={{ fontSize: '12.5px', color: '#475569', margin: 0, lineHeight: 1.6 }}>
                  場館地址與電子信箱已鎖定無法更改。如需更改這兩項，請申請刪除帳號並重新開立新場館帳號。其餘資料與照片皆可點擊右側「編輯資料」修改。
                </p>
              </div>
              {!isEditingProfile ? (
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(true)}
                  style={{ background: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '8px', padding: '8px 16px', fontSize: '13px', fontWeight: 800, cursor: 'pointer' }}
                >
                  編輯資料
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(false)}
                  style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #334155', borderRadius: '8px', padding: '8px 14px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
                >
                  取消編輯
                </button>
              )}
            </div>

            <form onSubmit={handleSaveVenueProfile} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#475569', marginBottom: '5px' }}>場館名稱</label>
                  <input
                    type="text"
                    disabled={!isEditingProfile}
                    value={venueProfile.name}
                    onChange={(e) => setVenueProfile({ ...venueProfile, name: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box', background: isEditingProfile ? '#ffffff' : '#f1f5f9', border: isEditingProfile ? '1.5px solid #0f172a' : '1px solid #cbd5e1', borderRadius: '6px', padding: '8px 10px', color: '#0f172a', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#475569', marginBottom: '5px' }}>地圖簡稱</label>
                  <input
                    type="text"
                    disabled={!isEditingProfile}
                    value={venueProfile.brand}
                    onChange={(e) => setVenueProfile({ ...venueProfile, brand: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box', background: isEditingProfile ? '#ffffff' : '#f1f5f9', border: isEditingProfile ? '1.5px solid #0f172a' : '1px solid #cbd5e1', borderRadius: '6px', padding: '8px 10px', color: '#0f172a', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#475569', marginBottom: '5px' }}>聯絡電話</label>
                  <input
                    type="text"
                    disabled={!isEditingProfile}
                    value={venueProfile.phone}
                    onChange={(e) => setVenueProfile({ ...venueProfile, phone: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box', background: isEditingProfile ? '#ffffff' : '#f1f5f9', border: isEditingProfile ? '1.5px solid #0f172a' : '1px solid #cbd5e1', borderRadius: '6px', padding: '8px 10px', color: '#0f172a', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#475569', marginBottom: '5px' }}>小時制場租（NT$/小時）</label>
                  <input
                    type="number"
                    min="50"
                    disabled={!isEditingProfile}
                    value={venueProfile.hourlyRate}
                    onChange={(e) => setVenueProfile({ ...venueProfile, hourlyRate: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box', background: isEditingProfile ? '#ffffff' : '#f1f5f9', border: isEditingProfile ? '1.5px solid #0f172a' : '1px solid #cbd5e1', borderRadius: '6px', padding: '8px 10px', color: '#0f172a', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#475569', marginBottom: '5px' }}>場館地址（已鎖定）</label>
                  <input
                    type="text"
                    value={`${venue?.city || ''}${venue?.district || ''}${venue?.address || ''}`}
                    disabled
                    style={{ width: '100%', boxSizing: 'border-box', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '8px 10px', color: '#64748b', fontSize: '13px', cursor: 'not-allowed' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#475569', marginBottom: '5px' }}>電子信箱（已鎖定）</label>
                  <input
                    type="email"
                    value={venueProfile.email}
                    disabled
                    style={{ width: '100%', boxSizing: 'border-box', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '8px 10px', color: '#64748b', fontSize: '13px', cursor: 'not-allowed' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#475569', marginBottom: '5px' }}>場館介紹</label>
                  <textarea
                    ref={(el) => {
                      if (el) {
                        el.style.height = 'auto';
                        el.style.height = `${Math.max(84, el.scrollHeight + 4)}px`;
                      }
                    }}
                    disabled={!isEditingProfile}
                    value={venueProfile.gymIntro}
                    onChange={(e) => {
                      e.target.style.height = 'auto';
                      e.target.style.height = `${Math.max(84, e.target.scrollHeight + 4)}px`;
                      setVenueProfile({ ...venueProfile, gymIntro: e.target.value });
                    }}
                    style={{ width: '100%', boxSizing: 'border-box', background: isEditingProfile ? '#ffffff' : '#f1f5f9', border: isEditingProfile ? '1.5px solid #0f172a' : '1px solid #cbd5e1', borderRadius: '6px', padding: '10px 12px', color: '#0f172a', fontSize: '13px', lineHeight: 1.65, overflow: 'hidden', resize: 'none' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#475569', marginBottom: '5px' }}>給教練的話或規則</label>
                  <textarea
                    ref={(el) => {
                      if (el) {
                        el.style.height = 'auto';
                        el.style.height = `${Math.max(84, el.scrollHeight + 4)}px`;
                      }
                    }}
                    disabled={!isEditingProfile}
                    value={venueProfile.coachIntro}
                    onChange={(e) => {
                      e.target.style.height = 'auto';
                      e.target.style.height = `${Math.max(84, e.target.scrollHeight + 4)}px`;
                      setVenueProfile({ ...venueProfile, coachIntro: e.target.value });
                    }}
                    style={{ width: '100%', boxSizing: 'border-box', background: isEditingProfile ? '#ffffff' : '#f1f5f9', border: isEditingProfile ? '1.5px solid #0f172a' : '1px solid #cbd5e1', borderRadius: '6px', padding: '10px 12px', color: '#0f172a', fontSize: '13px', lineHeight: 1.65, overflow: 'hidden', resize: 'none' }}
                  />
                </div>
              </div>

              {/* 照片管理 */}
              {isEditingProfile && (
              <div style={{ borderTop: '1px solid #cbd5e1', paddingTop: '14px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#1e293b', marginBottom: '6px' }}>首頁圖（1 張）</div>
                  <input
                    type="file"
                    accept="image/png, image/jpeg, image/webp"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const url = await readFileAsDataUrl(file);
                      setVenueProfile((p) => ({ ...p, coverImage: url }));
                    }}
                    style={{ fontSize: '12px', color: '#475569' }}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#1e293b', marginBottom: '6px' }}>
                    場館／器材照片（目前 {venueProfile.photos.length} / 10 張）
                  </div>
                  <input
                    type="file"
                    accept="image/png, image/jpeg, image/webp"
                    multiple
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length === 0) return;
                      const urls = await Promise.all(files.map(readFileAsDataUrl));
                      setVenueProfile((p) => ({ ...p, photos: [...p.photos, ...urls].slice(0, 10) }));
                    }}
                    style={{ fontSize: '12px', color: '#475569', marginBottom: '8px' }}
                  />
                  {venueProfile.photos.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {venueProfile.photos.map((src, idx) => (
                        <div key={idx} style={{ position: 'relative', width: '64px', height: '48px', borderRadius: '6px', overflow: 'hidden', border: '1px solid #243248' }}>
                          <img src={src} alt={`場館照 ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          <button
                            type="button"
                            onClick={() => setVenueProfile((p) => ({ ...p, photos: p.photos.filter((_, i) => i !== idx) }))}
                            style={{ position: 'absolute', top: '2px', right: '2px', background: 'rgba(0,0,0,0.75)', border: 'none', color: '#ef4444', fontSize: '10px', borderRadius: '4px', cursor: 'pointer', padding: '1px 4px' }}
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              )}

              {/* 即時上架畫面預覽（2.47:1 卡片 & 3.7:1 詳情封面） */}
              <div style={{ borderTop: '1px solid #cbd5e1', paddingTop: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: '#1e293b' }}>
                    即時上架畫面預覽
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSitePreviewModal(true)}
                    style={{
                      background: '#0f172a',
                      border: 'none',
                      color: '#ffffff',
                      borderRadius: '8px',
                      padding: '6px 14px',
                      fontSize: '12.5px',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    查看網站模擬介面
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', alignItems: 'start' }}>
                  <div style={{ background: '#0d131f', border: '1.5px solid #b4ff04', borderRadius: '14px', overflow: 'hidden', maxWidth: '420px' }}>
                    <div style={{ position: 'relative', aspectRatio: '2.47 / 1', background: '#121927' }}>
                      {venueProfile.coverImage ? (
                        <img src={venueProfile.coverImage} alt="首頁卡片預覽" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                      ) : (
                        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '12px' }}>尚未設定首頁圖</div>
                      )}
                    </div>
                    <div style={{ padding: '12px 14px' }}>
                      <div style={{ fontSize: '11px', color: '#94a3b8' }}>{venue?.city || '台北市'} · {venue?.district || '大安區'}</div>
                      <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#ffffff', marginTop: '2px' }}>{venueProfile.name || '場館名稱'}</div>
                      <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#121927', padding: '7px 10px', borderRadius: '8px' }}>
                        <span style={{ fontSize: '11px', color: '#94a3b8' }}>小時制場租</span>
                        <span style={{ fontSize: '15px', fontWeight: 900, color: '#b4ff04' }}>${venueProfile.hourlyRate || 200}<span style={{ fontSize: '11px', color: '#94a3b8' }}>/小時</span></span>
                      </div>
                    </div>
                  </div>

                  <div style={{ background: '#0d131f', border: '1px solid #243248', borderRadius: '14px', overflow: 'hidden' }}>
                    <div style={{ position: 'relative', aspectRatio: '3.7 / 1', background: '#121927' }}>
                      {venueProfile.coverImage && (
                        <img src={venueProfile.coverImage} alt="詳情封面預覽" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: 0.65 }} />
                      )}
                      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(13,19,31,0.98) 10%, rgba(13,19,31,0.35) 100%)', padding: '10px 12px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                        <div style={{ fontSize: '14px', fontWeight: 800, color: '#ffffff' }}>{venueProfile.name || '場館名稱'}</div>
                        <div style={{ fontSize: '10.5px', color: '#94a3b8' }}>{venue?.city || ''}{venue?.district || ''}{venue?.address || ''}</div>
                      </div>
                    </div>
                    <div style={{ padding: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '12px' }}>
                        <span style={{ fontWeight: 800, color: '#ffffff' }}>場館／器材照片牆</span>
                        <span style={{ fontWeight: 700, color: '#b4ff04' }}>共 {venueProfile.photos.length} 張</span>
                      </div>
                      <div style={{ display: 'flex', gap: '10px', overflowX: 'auto', paddingBottom: '4px' }}>
                        {venueProfile.photos.length > 0 ? venueProfile.photos.map((src, idx) => (
                          <div key={idx} style={{ flex: '0 0 190px', height: '134px', borderRadius: '12px', overflow: 'hidden', border: '1px solid #222222' }}>
                            <img src={src} alt={`照片牆 ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                          </div>
                        )) : (
                          <div style={{ flex: '0 0 190px', height: '134px', borderRadius: '12px', border: '1px dashed #243248', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '11px' }}>尚未上傳</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {profileSavedMsg && (
                <div style={{ fontSize: '12.5px', color: '#10b981', fontWeight: 700 }}>{profileSavedMsg}</div>
              )}
              {isEditingProfile && (
              <button
                type="submit"
                style={{ background: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '6px', padding: '10px 18px', fontSize: '13px', fontWeight: 800, cursor: 'pointer', alignSelf: 'flex-start' }}
              >
                儲存場館資料與照片
              </button>
              )}
            </form>
          </div>
          </>
        )}
      </main>

      {/* 主網站實際呈現介面參考彈窗 */}
      {showSitePreviewModal && (
        <div
          onClick={() => setShowSitePreviewModal(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 99999,
            background: 'rgba(0, 0, 0, 0.88)', backdropFilter: 'blur(6px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 20px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: '960px', maxHeight: '90vh', overflowY: 'auto',
              background: '#0a0a0a', border: '1.5px solid #b4ff04', borderRadius: '14px',
              padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: '16px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: '#f8fafc' }}>主網站實際呈現介面參考</h3>
                <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#94a3b8' }}>以下為場館上架後於前台地圖、詳情頁與預約時段表的實際畫面</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSitePreviewModal(false)}
                style={{ background: '#141414', border: '1px solid #334155', color: '#f8fafc', borderRadius: '8px', padding: '6px 12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
              >
                關閉 ✕
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <div style={{ fontSize: '14px', fontWeight: 800, color: '#b4ff04', marginBottom: '10px', borderBottom: '1px solid #1e293b', paddingBottom: '6px' }}>
                  手機版介面
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>1. 手機版地圖探索</div>
                    <img src="/preview-mobile-1.jpg" alt="手機版地圖探索" style={{ width: '100%', borderRadius: '10px', border: '1px solid #243248', display: 'block' }} />
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>2. 手機版場館清單</div>
                    <img src="/preview-mobile-2.jpg" alt="手機版場館清單" style={{ width: '100%', borderRadius: '10px', border: '1px solid #243248', display: 'block' }} />
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>3. 手機版場館詳情</div>
                    <img src="/preview-mobile-3.jpg" alt="手機版場館詳情" style={{ width: '100%', borderRadius: '10px', border: '1px solid #243248', display: 'block' }} />
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>4. 手機版預約課表</div>
                    <img src="/preview-mobile-4.jpg" alt="手機版預約課表" style={{ width: '100%', borderRadius: '10px', border: '1px solid #243248', display: 'block' }} />
                  </div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '14px', fontWeight: 800, color: '#b4ff04', marginBottom: '10px', borderBottom: '1px solid #1e293b', paddingBottom: '6px' }}>
                  電腦版介面
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>1. 主網站地圖與場館清單</div>
                    <img src="/preview-map.jpg" alt="電腦版地圖與場館清單" style={{ width: '100%', borderRadius: '10px', border: '1px solid #243248', display: 'block' }} />
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>2. 場館詳情與照片牆</div>
                    <img src="/preview-detail.jpg" alt="電腦版場館詳情與照片牆" style={{ width: '100%', borderRadius: '10px', border: '1px solid #243248', display: 'block' }} />
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>3. 預約課表時段介面</div>
                    <img src="/preview-booking.jpg" alt="電腦版預約課表時段介面" style={{ width: '100%', borderRadius: '10px', border: '1px solid #243248', display: 'block' }} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GYMspot 合作場館服務條款（白紙黑字彈窗） */}
      {showPartnerTermsModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99998,
            background: 'rgba(0, 0, 0, 0.78)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={() => setShowPartnerTermsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '760px',
              maxHeight: '88vh',
              background: '#ffffff',
              color: '#111827',
              border: '1px solid #d1d5db',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                padding: '18px 24px',
                borderBottom: '1px solid #e5e7eb',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#ffffff'
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#000000' }}>
                  GYMspot 合作場館服務條款
                </h2>
                <div style={{ fontSize: '12.5px', color: '#4b5563', marginTop: '2px' }}>
                  版本：V1.0
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPartnerTermsModal(false)}
                style={{
                  background: '#f3f4f6',
                  color: '#111827',
                  border: '1px solid #d1d5db',
                  padding: '6px 14px',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                關閉
              </button>
            </div>
            <div
              style={{
                padding: '22px 24px',
                overflowY: 'auto',
                fontSize: '14px',
                lineHeight: 1.8,
                color: '#111827'
              }}
            >
              <p style={{ fontWeight: 800, margin: '0 0 10px', color: '#000000' }}>
                【合作場館上架合作與媒合定位前提】
              </p>
              <p style={{ margin: '0 0 16px' }}>
                本《合作場館服務條款》（下稱「本條款」）係《肌動組 GYMspot 平台通用服務條款》之特別增補協議，專就申請加入「肌動組 GYMspot」（下稱「本平台」）展示空間資訊並開放自由教練預約時段之健身房、運動工作室或運動空間經營業者（下稱「合作場館」或「貴場館」）與肌動組 GYMspot 營運團隊間之權利義務所訂定。當貴場館提交場館上架申請資料、啟用場館管理或審核功能，或開始透過本平台接收教練時段預約通知時，即視為貴場館已完整審閱、充分理解並同意遵守本條款，以及本平台公告之《平台通用服務條款》、《隱私權政策》、《平台場館預約與交易服務條款》及《退款或取消預約政策》之全部規定。
              </p>

              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '18px 0 8px', color: '#000000' }}>
                第一條：純媒合定位與獨立經營關係聲明
              </h3>
              <p style={{ margin: '0 0 10px' }}>
                <strong>資訊展示與排程媒合定位：</strong>本平台僅提供地理位置地圖展示、場館規格資訊揭露及線上時段預約通知傳遞之數位技術服務。肌動組 GYMspot 營運團隊絕非貴場館之承租人、二房東、合夥人、代理人或共同經營者，貴場館之場地營運管理、門禁管制及現場空間使用規則均由貴場館獨立自主決定。
              </p>
              <p style={{ margin: '0 0 16px' }}>
                <strong>場租獨立收取與零抽成原則：</strong>貴場館向進場授課之自由教練收取之單次入場費、鐘點場租費、儲值方案費用及相關發票或收據開立事宜，悉由貴場館於現場直接與自由教練結算並依稅法規定辦理，本平台概不經手、不代收亦不向貴場館抽取任何場租佣金。
              </p>

              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '18px 0 8px', color: '#000000' }}>
                第二條：申請人代表權限保證、場館資料真實性與安全合規
              </h3>
              <p style={{ margin: '0 0 10px' }}>
                <strong>申請人代表權限保證與無權代理個人責任：</strong>提交場館進駐申請之自然人（操作人），保證其為貴場館之合法負責人、股東，或已取得貴場館合法負責人明確授權辦理本平台上架及預約審核業務之代表人。若填寫人未具備合法代表或授權資格，擅自冒用場館名義提交資料、接受預約或發布不實資訊者，該申請行為對真實場館不生效力，且填寫人應以「無權代理人」身分自負全部民、刑事法律責任（包含但不限於《刑法》偽造文書、妨害名譽、妨害信用罪及《民法》無權代理與侵權行為損害賠償）。本平台接獲真實場館權利人檢舉或發現冒名情事時，得不經通知立即下架該場館頁面並凍結申請人帳號；若因此致本平台遭受真實場館、教練或第三方求償、訴訟或行政裁罰者，填寫人個人應對肌動組 GYMspot 營運團隊負全部損害賠償責任（包含但不限於訴訟費用、合理律師費及和解金額）。
              </p>
              <p style={{ margin: '0 0 10px' }}>
                <strong>上架資訊真實與即時更新義務：</strong>貴場館提供予本平台上架展示之場館名稱、營業地址、開放時段、場租收費標準、器材設備清單、空間照片及聯絡方式，保證均為真實、合法且具備完整著作權或合法授權之資料（並同意授權本平台於本網站及相關推廣頁面展示使用）。若貴場館之收費標準、營業時間或公休日期有所異動，應主動通知本平台或自行於後台更新，避免產生現場交易認知落差。
              </p>
              <p style={{ margin: '0 0 16px' }}>
                <strong>合法營業與公共安全合規責任：</strong>貴場館保證其營業場所符合中華民國建築法規、消防安全檢查規定，並依法辦理相關營業登記及投保足額之公共意外責任險。若因貴場館違反法令規定、未依法投保或場地設施缺陷致遭主管機關裁罰或第三方求償者，均由貴場館自行承擔全部法律責任。
              </p>

              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '18px 0 8px', color: '#000000' }}>
                第三條：預約通知「建議 30 分鐘、最晚 1.5 小時內人工審核」與場地保留履約義務
              </h3>
              <p style={{ margin: '0 0 10px' }}>
                <strong>人工審核確認機制與回覆時限：</strong>自由教練最晚將於預計授課時段開始前 2 小時透過本平台送出預約申請。本平台全面採行「合作場館人工審核確認制」，貴場館於接收到系統發送之預約通知（Email 和平台通知）後，建議於 30 分鐘內儘速完成核對並點擊確認「同意」或「婉拒」。回覆時限採日間時段計算：（1）於日間時段（08:00–22:00）送出之預約，貴場館最遲須於 1.5 小時（90 分鐘）內完成審核回覆；（2）於夜間時段（22:00–次日 08:00）送出之預約，夜間暫停倒數，統一自次日 08:00 起算 1.5 小時（最晚 09:30 前）完成回覆。若逾時未予回覆，系統將自動判定該筆預約申請逾時失效並取消。
              </p>
              <p style={{ margin: '0 0 10px' }}>
                <strong>同意預約後之場地保留義務與訂單鎖定：</strong>貴場館一旦點擊確認「同意預約」，該筆預約即正式成立並鎖定（系統關閉教練線上取消功能），貴場館承諾於該指定時段保留場地空間供該預約教練進場授課。貴場館應確保預約時段內現場正常開放營業，不得發生臨時未開門、內部雙重排課（Double Booking）致無場地可用，或現場臨時片面調漲高於平台公告之場租價格等情事。
              </p>
              <p style={{ margin: '0 0 16px' }}>
                <strong>場館疏失與頻繁逾時未審核之處置：</strong>若因貴場館同意預約後發生可歸責於場館方之疏失（如未開門、雙重排課或未公告臨時公休）致教練無法帶課，本平台經查證屬實後將返還該教練被扣抵之平台媒合點數；若貴場館經教練多次回報無故違約，或連續多次、頻繁超過 1.5 小時未審核預約通知致系統自動取消者，本平台得調整貴場館之搜尋排序權重、自動暫停貴場館之線上預約接單功能。
              </p>

              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '18px 0 8px', color: '#000000' }}>
                第四條：教練現場核驗權限與平台無實質審查免責
              </h3>
              <p style={{ margin: '0 0 10px' }}>
                <strong>場館現場核對證件正本權利：</strong>本平台對註冊教練所填載之體適能證照、急救證照及教學資歷僅提供資訊展示介面，不負實質審查或保證責任。自由教練於預約成立後前往貴場館報到時，貴場館有權要求教練出示本平台預約確認畫面、身分證明文件及相關專業證照正本進行核對，並要求教練簽署貴場館之現場入場切結書或遵守場館管理規章。
              </p>
              <p style={{ margin: '0 0 16px' }}>
                <strong>教練違規與未依約到場回報機制：</strong>若預約成立後，該自由教練發生無故未依約到場、現場拒繳場租費用、冒用他人證照或嚴重違反貴場館安全與器材歸位規範之情事，貴場館得依現場規定拒絕其入場或終止當次場地租賃，並歡迎透過本平台客服管道回報異常紀錄，以利本平台依《自由教練服務條款》對該違規帳號進行停權處置。
              </p>

              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '18px 0 8px', color: '#000000' }}>
                第五條：場館內人身傷害、財物損失與法律責任完全排除
              </h3>
              <p style={{ margin: '0 0 16px' }}>
                自由教練及其學員於貴場館內進行訓練、教學或活動期間所發生之任何運動傷害、突發疾病、器材損壞、財物失竊、肢體衝突、性騷擾或消費糾紛，純屬貴場館、自由教練與學員三方間之法律關係，肌動組 GYMspot 營運團隊不負任何形式之民事賠償、連帶清償或刑事責任。若因貴場館之故意、過失或違約行為致本平台遭受第三人求償、訴訟或行政裁罰者，貴場館應對本平台負全部損害賠償責任（包含但不限於訴訟費用、合理律師費及和解金額）。
              </p>

              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '18px 0 8px', color: '#000000' }}>
                第六條：聯絡管道、條款修訂與準據法
              </h3>
              <p style={{ margin: '0 0 8px' }}>
                <strong>合作場館專屬客服與支援管道：</strong>貴場館於使用本平台過程中，如有場館資料更新、審核通知設定調整或教練異常行為回報需求，請透過以下官方管道聯繫：
              </p>
              <ul style={{ margin: '0 0 12px', paddingLeft: '20px' }}>
                <li>營運品牌：肌動組 GYMspot 運動空間媒合平台</li>
                <li>客服專用信箱：official@gymspot.space</li>
                <li>客服服務時間：週一至週日 10:00 - 18:00</li>
              </ul>
              <p style={{ margin: 0 }}>
                <strong>條款適用順序與管轄法院：</strong>本條款未盡事宜，悉依《肌動組 GYMspot 平台通用服務條款》及中華民國相關法令補充之。肌動組 GYMspot 營運團隊保留因應業務發展與法規調整修訂本條款之權利。因本條款所生之任何爭議，均以中華民國法律為準據法，並除法律另有專屬管轄規定外，雙方同意以臺灣桃園地方法院為第一審管轄法院。
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 設定特定公休日雙重確認彈窗 */}
      {pendingHolidayConfirm && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99998,
            background: 'rgba(0, 0, 0, 0.82)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
          onClick={() => setPendingHolidayConfirm(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '400px',
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '24px',
              color: '#0f172a'
            }}
          >
            <h3 style={{ margin: '0 0 10px', fontSize: '16px', fontWeight: 800, color: '#0f172a' }}>
              確認設為整天公休日？
            </h3>
            <p style={{ margin: '0 0 20px', fontSize: '13.5px', color: '#334155', lineHeight: 1.6 }}>
              確定要將 <strong style={{ color: '#15803d' }}>{pendingHolidayConfirm}</strong> 設為公休日嗎？設定後，前台該日期所有時段將立即關閉不開放教練預約。
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setPendingHolidayConfirm(null)}
                style={{
                  background: '#f1f5f9',
                  color: '#334155',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '8px 16px',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={confirmAddClosedDate}
                style={{
                  background: '#0f172a',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '8px 16px',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                確認設為公休日
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 首次登入預設密碼強制修改彈窗 */}
      {mustChangePasscode && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 99999,
          background: 'rgba(0, 0, 0, 0.88)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
        }}>
          <div style={{
            width: '100%', maxWidth: '420px', background: '#ffffff',
            border: '1.5px solid #ef4444', borderRadius: '14px', padding: '24px',
            boxShadow: '0 24px 64px rgba(0,0,0,0.75)'
          }}>
            <h3 style={{ margin: '0 0 8px', fontSize: '17px', fontWeight: 800, color: '#0f172a' }}>
              請先修改預設密碼
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#f87171', fontWeight: 700, lineHeight: 1.6 }}>
              偵測到您仍在使用系統預設密碼（gymspot12345）。為保障場館帳號安全，請先設定至少 8 碼英數混合的新密碼後再繼續使用後台。
            </p>
            <form onSubmit={handleSavePasscode} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ position: 'relative' }}>
                <input
                  type={showNewPasscode ? 'text' : 'password'}
                  value={newPasscode}
                  onChange={(e) => { setNewPasscode(e.target.value); setPassErrorMsg(''); }}
                  placeholder="輸入新密碼（至少 8 碼，需包含英文與數字）"
                  autoFocus
                  style={{
                    width: '100%', boxSizing: 'border-box', background: '#000000',
                    border: '1px solid #cbd5e1', borderRadius: '8px',
                    padding: '10px 38px 10px 12px', color: '#0f172a', fontSize: '13.5px'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPasscode((v) => !v)}
                  style={{
                    position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: '#475569', cursor: 'pointer', padding: '2px', display: 'flex'
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {showNewPasscode ? (
                      <>
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </>
                    ) : (
                      <>
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </>
                    )}
                  </svg>
                </button>
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  type={showConfirmPasscode ? 'text' : 'password'}
                  value={confirmPasscode}
                  onChange={(e) => { setConfirmPasscode(e.target.value); setPassErrorMsg(''); }}
                  placeholder="再次輸入新密碼以確認"
                  style={{
                    width: '100%', boxSizing: 'border-box', background: '#000000',
                    border: '1px solid #cbd5e1', borderRadius: '8px',
                    padding: '10px 38px 10px 12px', color: '#0f172a', fontSize: '13.5px'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPasscode((v) => !v)}
                  style={{
                    position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: '#475569', cursor: 'pointer', padding: '2px', display: 'flex'
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {showConfirmPasscode ? (
                      <>
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </>
                    ) : (
                      <>
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </>
                    )}
                  </svg>
                </button>
              </div>
              {passErrorMsg && (
                <div style={{ fontSize: '12.5px', color: '#f87171', fontWeight: 700 }}>{passErrorMsg}</div>
              )}
              <button
                type="submit"
                style={{
                  background: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '8px',
                  padding: '10px 16px', fontSize: '13.5px', fontWeight: 900, cursor: 'pointer'
                }}
              >
                確認修改密碼並進入後台
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

