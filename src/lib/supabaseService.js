import { supabase } from './supabase';

// =====================================================================
// 1. 場館申請與上架資料 (gym_applications)
// =====================================================================
function normalizeExternalUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://${raw}`;
}

function extractListingMeta(sched) {
  const obj = sched && typeof sched === 'object' ? sched : {};
  const listingType = obj._listingType === 'exposure' ? 'exposure' : 'booking_partner';
  const externalUrl = typeof obj._externalUrl === 'string' ? obj._externalUrl.trim() : '';
  return { listingType, externalUrl };
}

export async function submitGymApplicationToSupabase(appData) {
  try {
    const listingType = appData.listingType === 'exposure' ? 'exposure' : 'booking_partner';
    const externalUrl = normalizeExternalUrl(appData.externalUrl);
    const rawRate = appData.hourlyRate ?? appData.pricing?.hourlyRate;
    const rateNum = Number(rawRate);
    const safeRate = Number.isFinite(rateNum) && rateNum > 0
      ? rateNum
      : (listingType === 'exposure' ? 0 : 200);

    const mergedSchedule = {
      ...(appData.availableSchedule && typeof appData.availableSchedule === 'object' ? appData.availableSchedule : {}),
      _listingType: listingType,
      ...(externalUrl ? { _externalUrl: externalUrl } : {})
    };

    const row = {
      id: appData.id,
      status: appData.status || 'pending',
      name: appData.name,
      short_name: appData.shortName || appData.name,
      city: appData.city,
      district: appData.district,
      address: appData.address,
      lat: appData.lat || null,
      lng: appData.lng || null,
      phone: appData.phone || '',
      email: appData.email || '',
      hourly_rate: safeRate,
      gym_intro: appData.gymIntro || '',
      coach_intro: appData.coachIntro || '',
      cover_image: appData.coverImage || '',
      photos: appData.photos || [],
      available_schedule: mergedSchedule,
      agreed_terms: appData.agreedTerms !== false,
      agreed_terms_at: appData.agreedTermsAt || new Date().toLocaleString('zh-TW'),
      submitted_at: appData.submittedAt || new Date().toLocaleString('zh-TW')
    };
    const { data, error } = await supabase.from('gym_applications').upsert(row).select();
    if (error) {
      console.warn('[Supabase] submitGymApplication error:', error.message);
      return null;
    }
    return data?.[0] || row;
  } catch (e) {
    console.warn('[Supabase] submitGymApplication exception:', e);
    return null;
  }
}

export async function fetchGymApplicationsFromSupabase() {
  try {
    const { data, error } = await supabase
      .from('gym_applications')
      .select('*')
      .order('created_at', { ascending: false });
    if (error || !data) return null;
    return data.map((r) => {
      const { listingType, externalUrl } = extractListingMeta(r.available_schedule);
      const rateNum = Number(r.hourly_rate);
      const safeRate = Number.isFinite(rateNum) && rateNum > 0 ? rateNum : (listingType === 'exposure' ? 0 : 200);
      return {
        id: r.id,
        status: r.status,
        listingType,
        externalUrl,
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
        hourlyRate: safeRate,
        pricing: { hourlyRate: safeRate, offPeakPerHour: safeRate, peakPerHour: safeRate },
        gymIntro: r.gym_intro,
        coachIntro: r.coach_intro,
        coverImage: r.cover_image,
        photos: r.photos || [],
        availableSchedule: r.available_schedule || {},
        agreedTerms: r.agreed_terms,
        agreedTermsAt: r.agreed_terms_at,
        reviewerNote: r.reviewer_note,
        submittedAt: r.submitted_at || r.created_at,
        createdAt: r.created_at || r.submitted_at || null
      };
    });
  } catch {
    return null;
  }
}

export async function fetchApprovedGymsLiteFromSupabase() {
  // 1. Try Vercel Edge-cached /api/gyms first (~30-80ms in production)
  try {
    const res = await fetch('/api/gyms');
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const json = await res.json();
      if (Array.isArray(json?.gyms) && json.gyms.length > 0) {
        return json.gyms;
      }
    }
  } catch {
    // Fallback to direct Supabase query (e.g. local Vite dev server)
  }

  // 2. Direct ultra-lightweight Supabase query (~2.7 KB with Storage URLs)
  try {
    const { data, error } = await supabase
      .from('gym_applications')
      .select('id, status, name, short_name, city, district, address, lat, lng, phone, email, hourly_rate, gym_intro, coach_intro, cover_image, available_schedule, created_at')
      .eq('status', 'approved')
      .order('created_at', { ascending: false });
    if (error || !data) return null;
    return data.map((r) => {
      const rawCover = typeof r.cover_image === 'string' ? r.cover_image : '';
      const isFastUrl = rawCover.startsWith('https://') || rawCover.startsWith('http://') || rawCover.startsWith('/');
      const { listingType, externalUrl } = extractListingMeta(r.available_schedule);
      const rateNum = Number(r.hourly_rate);
      const safeRate = Number.isFinite(rateNum) && rateNum > 0 ? rateNum : (listingType === 'exposure' ? 0 : 200);
      return {
        id: r.id,
        status: r.status,
        listingType,
        externalUrl,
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
        hourlyRate: safeRate,
        pricing: { hourlyRate: safeRate, offPeakPerHour: safeRate, peakPerHour: safeRate },
        gymIntro: r.gym_intro,
        coachIntro: r.coach_intro,
        coverImage: isFastUrl ? rawCover : '',
        _needsCover: !isFastUrl && rawCover.startsWith('data:image/'),
        photos: [],
        availableSchedule: r.available_schedule || {}
      };
    });
  } catch {
    return null;
  }
}

export async function fetchGymCoversByIdsFromSupabase(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return {};
  try {
    const { data, error } = await supabase
      .from('gym_applications')
      .select('id, cover_image')
      .in('id', ids);
    if (error || !data) return {};
    const map = {};
    for (const r of data) {
      if (r.cover_image && !r.cover_image.startsWith('blob:')) {
        map[r.id] = r.cover_image;
      }
    }
    return map;
  } catch {
    return {};
  }
}

export async function fetchGymPhotosByIdFromSupabase(id) {
  if (!id) return [];
  try {
    const { data, error } = await supabase
      .from('gym_applications')
      .select('photos')
      .eq('id', id)
      .maybeSingle();
    if (error || !data) return [];
    return Array.isArray(data.photos) ? data.photos : [];
  } catch {
    return [];
  }
}

export async function fetchGymByIdFromSupabase(id) {
  if (!id) return null;
  try {
    const { data: r, error } = await supabase
      .from('gym_applications')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error || !r) return null;
    const { listingType, externalUrl } = extractListingMeta(r.available_schedule);
    const rateNum = Number(r.hourly_rate);
    const safeRate = Number.isFinite(rateNum) && rateNum > 0 ? rateNum : (listingType === 'exposure' ? 0 : 200);
    return {
      id: r.id,
      status: r.status,
      listingType,
      externalUrl,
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
      hourlyRate: safeRate,
      pricing: { hourlyRate: safeRate, offPeakPerHour: safeRate, peakPerHour: safeRate },
      gymIntro: r.gym_intro,
      coachIntro: r.coach_intro,
      coverImage: r.cover_image,
      photos: r.photos || [],
      availableSchedule: r.available_schedule || {}
    };
  } catch {
    return null;
  }
}

export async function updateGymApplicationStatusInSupabase(id, status, reviewerNote = '') {
  try {
    const { error } = await supabase
      .from('gym_applications')
      .update({ status, reviewer_note: reviewerNote, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) console.warn('[Supabase] updateGymApplicationStatus error:', error.message);
  } catch {}
}

export async function updateGymCoordsInSupabase(id, lat, lng) {
  if (!id || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
  try {
    await supabase
      .from('gym_applications')
      .update({ lat, lng, updated_at: new Date().toISOString() })
      .eq('id', id);
  } catch {}
}

export async function updateGymProfileInSupabase(id, profile) {
  if (!id || !profile) return;
  try {
    const payload = {
      name: profile.name,
      short_name: profile.brand || profile.shortName || profile.name,
      phone: profile.phone,
      hourly_rate: Number(profile.hourlyRate) || 200,
      gym_intro: profile.gymIntro,
      coach_intro: profile.coachIntro,
      cover_image: profile.coverImage,
      photos: Array.isArray(profile.photos) ? profile.photos : [],
      updated_at: new Date().toISOString()
    };
    const { error } = await supabase
      .from('gym_applications')
      .update(payload)
      .eq('id', id);
    if (error) console.warn('[Supabase] updateGymProfile error:', error.message);
  } catch {}
}

export async function updateGymScheduleInSupabase(id, scheduleOverride) {
  if (!id || !scheduleOverride) return;
  try {
    const { data: existing } = await supabase
      .from('gym_applications')
      .select('available_schedule')
      .eq('id', id)
      .maybeSingle();
    const prevSched = existing?.available_schedule && typeof existing.available_schedule === 'object' ? existing.available_schedule : {};
    const weekly = scheduleOverride.weeklySchedule || {};
    const combined = {
      ...weekly,
      ...(prevSched._listingType ? { _listingType: prevSched._listingType } : {}),
      ...(prevSched._externalUrl ? { _externalUrl: prevSched._externalUrl } : {}),
      __override: {
        closedDates: Array.isArray(scheduleOverride.closedDates) ? scheduleOverride.closedDates : [],
        closedSlots: Array.isArray(scheduleOverride.closedSlots) ? scheduleOverride.closedSlots : [],
        weeklySchedule: weekly,
        updatedAt: new Date().toISOString()
      }
    };
    const { error } = await supabase
      .from('gym_applications')
      .update({ available_schedule: combined, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) console.warn('[Supabase] updateGymSchedule error:', error.message);
  } catch {}
}

export async function updateGymListingMetaInSupabase(id, { listingType, externalUrl, existingSchedule = {} }) {
  if (!id) return false;
  try {
    const cleanType = listingType === 'exposure' ? 'exposure' : 'booking_partner';
    const cleanUrl = normalizeExternalUrl(externalUrl);
    const nextSchedule = {
      ...(existingSchedule && typeof existingSchedule === 'object' ? existingSchedule : {}),
      _listingType: cleanType,
      _externalUrl: cleanUrl
    };
    const { error } = await supabase
      .from('gym_applications')
      .update({ available_schedule: nextSchedule, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      console.warn('[Supabase] updateGymListingMeta error:', error.message);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchVenueScheduleFromSupabase(id) {
  if (!id) return null;
  try {
    const { data, error } = await supabase
      .from('gym_applications')
      .select('available_schedule')
      .eq('id', id)
      .maybeSingle();
    if (error || !data?.available_schedule) return null;
    const sched = data.available_schedule;
    if (sched.__override) {
      return {
        closedDates: Array.isArray(sched.__override.closedDates) ? sched.__override.closedDates : [],
        closedSlots: Array.isArray(sched.__override.closedSlots) ? sched.__override.closedSlots : [],
        weeklySchedule: sched.__override.weeklySchedule || sched
      };
    }
    return { closedDates: [], closedSlots: [], weeklySchedule: sched };
  } catch {
    return null;
  }
}

// =====================================================================
// 2. 教練會員資料 (coach_members)
// =====================================================================
export async function upsertCoachMemberToSupabase(profile, points = 300, authUid = null) {
  try {
    const row = {
      auth_uid: authUid || profile.authUid || null,
      coach_id: profile.coachId || 'A1001',
      name: profile.name || '自由教練',
      gender: profile.gender || '男',
      phone: profile.phone || '',
      email: profile.email || '',
      instagram: profile.instagram || '',
      primary_areas: profile.primaryAreas || '',
      certifications: profile.certifications || [],
      points: Number(points) || 0,
      updated_at: new Date().toISOString()
    };
    const { data, error } = await supabase
      .from('coach_members')
      .upsert(row, { onConflict: 'coach_id' })
      .select();
    if (error) {
      console.warn('[Supabase] upsertCoachMember error:', error.message);
      return null;
    }
    return data?.[0] || row;
  } catch {
    return null;
  }
}

export async function fetchCoachMembersFromSupabase() {
  try {
    const { data, error } = await supabase
      .from('coach_members')
      .select('*')
      .order('coach_id', { ascending: true });
    if (error || !data) return null;
    return data.map((r) => ({
      coachId: r.coach_id,
      name: r.name,
      gender: r.gender || '男',
      phone: r.phone || '',
      email: r.email || '',
      instagram: r.instagram || '',
      primaryAreas: r.primary_areas || '',
      certifications: r.certifications || [],
      currentPoints: r.points ?? 300
    }));
  } catch {
    return null;
  }
}

// =====================================================================
// 3. 場館預約紀錄 (venue_bookings)
// =====================================================================
export async function addVenueBookingToSupabase(b) {
  try {
    const coachPayload = {
      ...(b.coach || {}),
      __meta: {
        gymAddress: b.gymAddress || '',
        gymEmail: b.gymEmail || '',
        totalPrice: b.totalPrice ?? null,
        createdTimestamp: b.createdTimestamp || Date.now(),
        venueNote: b.venueNote || '',
        rejectReason: b.rejectReason || '',
        reviewedAt: b.reviewedAt || ''
      }
    };
    const row = {
      booking_id: b.bookingId,
      gym_id: b.gymId,
      gym_name: b.gymName,
      coach_id: b.coach?.coachId || 'A1001',
      coach_name: b.coach?.name || b.coachName || '自由教練',
      coach_info: coachPayload,
      date_str: b.dateStr,
      day_name: b.dayName,
      slots: b.slots || [],
      total_hours: b.totalHours || 1,
      total_points: b.totalPoints || 30,
      booking_note: b.bookingNote || '',
      status: b.status || 'pending',
      created_at_str: b.createdAt || new Date().toLocaleString('zh-TW')
    };
    const { error } = await supabase.from('venue_bookings').upsert(row, { onConflict: 'booking_id' });
    if (error) console.warn('[Supabase] addVenueBooking error:', error.message);
  } catch {}
}

export async function fetchVenueBookingsFromSupabase(venueId = null) {
  try {
    let query = supabase
      .from('venue_bookings')
      .select('*')
      .order('created_at', { ascending: false });
    if (venueId) {
      query = query.eq('gym_id', venueId);
    }
    const { data, error } = await query;
    if (error || !data) return null;
    return data.map((r) => {
      const info = r.coach_info && typeof r.coach_info === 'object' ? r.coach_info : {};
      const meta = info.__meta && typeof info.__meta === 'object' ? info.__meta : {};
      const { __meta, ...coachClean } = info;
      return {
        bookingId: r.booking_id,
        gymId: r.gym_id,
        gymName: r.gym_name,
        gymAddress: meta.gymAddress || '',
        gymEmail: meta.gymEmail || '',
        dateStr: r.date_str,
        dayName: r.day_name,
        slots: Array.isArray(r.slots) ? r.slots : [],
        totalHours: r.total_hours || 1,
        totalPoints: r.total_points || 30,
        totalPrice: meta.totalPrice ?? null,
        bookingNote: r.booking_note || '',
        status: r.status || 'pending',
        createdAt: r.created_at_str || (r.created_at ? new Date(r.created_at).toLocaleString('zh-TW') : ''),
        createdTimestamp: meta.createdTimestamp || (r.created_at ? Date.parse(r.created_at) : undefined),
        reviewedAt: meta.reviewedAt || '',
        venueNote: meta.venueNote || '',
        rejectReason: meta.rejectReason || '',
        coach: {
          coachId: r.coach_id || coachClean.coachId || 'A1001',
          name: r.coach_name || coachClean.name || '自由教練',
          ...coachClean
        }
      };
    });
  } catch {
    return null;
  }
}

export async function updateVenueBookingStatusInSupabase(bookingId, status, note = '') {
  if (!bookingId || !status) return;
  try {
    const { data } = await supabase
      .from('venue_bookings')
      .select('coach_info')
      .eq('booking_id', bookingId)
      .maybeSingle();
    const existingInfo = data?.coach_info && typeof data.coach_info === 'object' ? data.coach_info : {};
    const existingMeta = existingInfo.__meta && typeof existingInfo.__meta === 'object' ? existingInfo.__meta : {};
    const trimmedNote = typeof note === 'string' ? note.trim() : '';
    const isReject = status === 'cancelled' || status === 'rejected' || status === 'expired';
    const nextInfo = {
      ...existingInfo,
      __meta: {
        ...existingMeta,
        venueNote: trimmedNote || existingMeta.venueNote || '',
        rejectReason: isReject && trimmedNote ? trimmedNote : (existingMeta.rejectReason || ''),
        reviewedAt: existingMeta.reviewedAt || new Date().toLocaleString('zh-TW')
      }
    };
    const { error } = await supabase
      .from('venue_bookings')
      .update({ status, coach_info: nextInfo })
      .eq('booking_id', bookingId);
    if (error) console.warn('[Supabase] updateVenueBookingStatus error:', error.message);
  } catch {}
}

// =====================================================================
// 4. 場館後台登入密碼 (venue_portal_creds)
// =====================================================================
export async function fetchVenuePasscodeFromSupabase(venueId) {
  if (!venueId) return null;
  try {
    const { data, error } = await supabase
      .from('venue_portal_creds')
      .select('passcode')
      .eq('venue_id', venueId)
      .maybeSingle();
    if (error || !data?.passcode) return null;
    return data.passcode;
  } catch {
    return null;
  }
}

export async function upsertVenuePasscodeToSupabase(venueId, passcode) {
  if (!venueId || !passcode) return;
  try {
    const { error } = await supabase
      .from('venue_portal_creds')
      .upsert(
        { venue_id: venueId, passcode: passcode.trim(), updated_at: new Date().toISOString() },
        { onConflict: 'venue_id' }
      );
    if (error) console.warn('[Supabase] upsertVenuePasscode error:', error.message);
  } catch {}
}

