import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  XCircle,
  Hourglass,
  AlertTriangle,
  Mail,
  FileText,
  MessageSquare
} from 'lucide-react';
import { getVenueBookings, updateVenueBookingStatus } from '../utils/venuePortalStore';
import { fetchVenueBookingsFromSupabase, updateVenueBookingStatusInSupabase } from '../lib/supabaseService';

/**
 * 計算預約審核剩餘時間（符合 GYMspot 1.5 小時審核規則）：
 * - 日間時段 (08:00–22:00)：送出後 1.5 小時 (90 分鐘) 內須回覆
 * - 夜間時段 (22:00–次日 08:00)：夜間暫停倒數，統一自次日 08:00 起算 1.5 小時 (最晚 09:30 前)
 */
function computeRemainingReviewMs(booking, nowMs) {
  let createdMs = booking.createdTimestamp;
  if (!createdMs && booking.createdAt) {
    const parsed = Date.parse(booking.createdAt);
    if (!Number.isNaN(parsed)) createdMs = parsed;
  }
  if (!createdMs) {
    return 90 * 60 * 1000;
  }

  const createdDate = new Date(createdMs);
  const hour = createdDate.getHours();

  let deadlineMs;
  if (hour >= 22) {
    const nextDay = new Date(createdDate);
    nextDay.setDate(nextDay.getDate() + 1);
    nextDay.setHours(9, 30, 0, 0);
    deadlineMs = nextDay.getTime();
  } else if (hour < 8) {
    const sameDay = new Date(createdDate);
    sameDay.setHours(9, 30, 0, 0);
    deadlineMs = sameDay.getTime();
  } else {
    deadlineMs = createdMs + 90 * 60 * 1000;
  }

  return Math.max(0, deadlineMs - nowMs);
}

function formatRemainingTime(ms) {
  if (ms <= 0) return '0 小時 0 分';
  const totalMinutes = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours} 小時 ${minutes} 分`;
}

export default function MyBookingsPage({ onBack }) {
  const [bookings, setBookings] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all' | 'pending' | 'approved' | 'rejected'
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const mergeAndCheckExpiry = async () => {
      const localList = getVenueBookings();
      const remoteList = await fetchVenueBookingsFromSupabase();
      const map = new Map();
      (Array.isArray(localList) ? localList : []).forEach((b) => map.set(b.bookingId, b));
      (Array.isArray(remoteList) ? remoteList : []).forEach((b) => {
        const existing = map.get(b.bookingId);
        // 若遠端狀態已更新為拒絕/取消/逾時，同步觸發本地退點機制
        if (
          existing &&
          existing.status === 'pending' &&
          (b.status === 'rejected' || b.status === 'cancelled' || b.status === 'expired')
        ) {
          updateVenueBookingStatus(b.bookingId, b.status, b.venueNote || b.rejectReason || '');
        }
        map.set(b.bookingId, existing ? { ...existing, ...b } : b);
      });

      // Strictly filter bookings to only the currently logged-in coach (by email or coachId)
      let myEmail = '';
      let myCoachId = '';
      try {
        const savedProfile = JSON.parse(localStorage.getItem('gymspot_coach_profile') || '{}');
        myEmail = String(savedProfile.email || '').trim().toLowerCase();
        myCoachId = String(savedProfile.coachId || '').trim();
      } catch {}

      const list = Array.from(map.values())
        .filter((b) => {
          if (!myEmail && !myCoachId) return false;
          const bEmail = String(b.coach?.email || b.coachEmail || b.email || '').trim().toLowerCase();
          const bCoachId = String(b.coach?.coachId || b.coachId || '').trim();
          if (myEmail && bEmail && bEmail === myEmail) return true;
          if (myCoachId && bCoachId && bCoachId === myCoachId) return true;
          return false;
        })
        .sort((a, b) => (b.createdTimestamp || 0) - (a.createdTimestamp || 0));
      const currentNow = Date.now();
      let changed = false;

      list.forEach((b) => {
        if (b.status === 'pending') {
          const remaining = computeRemainingReviewMs(b, currentNow);
          if (remaining <= 0) {
            const msg = '場館超過 1.5 小時未回覆，系統自動取消並退還額度';
            updateVenueBookingStatus(b.bookingId, 'expired', msg);
            updateVenueBookingStatusInSupabase(b.bookingId, 'expired', msg);
            b.status = 'expired';
            b.venueNote = msg;
            changed = true;
          }
        }
      });

      setBookings(changed ? [...list] : list);
    };

    mergeAndCheckExpiry();
    window.addEventListener('gymspot_venue_bookings_updated', mergeAndCheckExpiry);
    const timer = setInterval(() => {
      setNowMs(Date.now());
      mergeAndCheckExpiry();
    }, 20000);

    return () => {
      window.removeEventListener('gymspot_venue_bookings_updated', mergeAndCheckExpiry);
      clearInterval(timer);
    };
  }, []);

  const getEffectiveStatus = (b) => {
    if (b.status === 'approved') return 'approved';
    if (b.status === 'expired') return 'expired';
    if (b.status === 'rejected' || b.status === 'cancelled') return 'rejected';
    const remaining = computeRemainingReviewMs(b, nowMs);
    if (remaining <= 0) return 'expired';
    return 'pending';
  };

  const filteredBookings = bookings.filter((b) => {
    const eff = getEffectiveStatus(b);
    if (filter === 'all') return true;
    if (filter === 'pending') return eff === 'pending';
    if (filter === 'approved') return eff === 'approved';
    if (filter === 'rejected') return eff === 'rejected' || eff === 'expired';
    return true;
  });

  const counts = {
    all: bookings.length,
    pending: bookings.filter((b) => getEffectiveStatus(b) === 'pending').length,
    approved: bookings.filter((b) => getEffectiveStatus(b) === 'approved').length,
    rejected: bookings.filter((b) => {
      const eff = getEffectiveStatus(b);
      return eff === 'rejected' || eff === 'expired';
    }).length,
  };

  return (
    <div
      style={{
        minHeight: 'calc(100vh - 64px)',
        backgroundColor: '#ffffff',
        color: '#111827',
        padding: '28px 16px 64px',
      }}
    >
      <div style={{ maxWidth: '880px', margin: '0 auto' }}>
        {/* Top Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '20px',
          }}
        >
          <div>
            <button
              onClick={onBack}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                color: '#111827',
                padding: '7px 14px',
                borderRadius: '0px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
                marginBottom: '12px',
              }}
            >
              <ArrowLeft size={15} />
              <span>返回地圖找場館</span>
            </button>
            <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 900, color: '#000000' }}>
              我的預約紀錄
            </h1>
          </div>
        </div>

        {/* Filter Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '8px',
            flexWrap: 'wrap',
            marginBottom: '20px',
            paddingBottom: '14px',
            borderBottom: '1px solid #e2e8f0',
          }}
        >
          {[
            { key: 'all', label: `全部 (${counts.all})` },
            { key: 'pending', label: `申請中 (${counts.pending})` },
            { key: 'approved', label: `預約成功 (${counts.approved})` },
            { key: 'rejected', label: `預約失敗 / 已取消 (${counts.rejected})` },
          ].map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setFilter(tab.key)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '0px',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: active ? '1px solid #000000' : '1px solid #cbd5e1',
                  background: active ? '#000000' : '#ffffff',
                  color: active ? '#ffffff' : '#334155',
                  transition: 'all 0.15s ease',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Booking Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {filteredBookings.length === 0 ? (
            <div
              style={{
                padding: '60px 20px',
                textAlign: 'center',
                color: '#64748b',
                border: '1px dashed #cbd5e1',
                borderRadius: '0px',
                background: '#f8fafc',
                fontSize: '14px',
              }}
            >
              目前尚無符合條件的預約紀錄。
            </div>
          ) : (
            filteredBookings.map((b) => {
              const eff = getEffectiveStatus(b);
              const remainingMs = eff === 'pending' ? computeRemainingReviewMs(b, nowMs) : 0;
              const venueReplyText = (b.venueNote || b.rejectReason || '').trim();

              let statusBadge = {
                text: '申請中（待場館審核）',
                color: '#b45309',
                icon: <Hourglass size={14} />,
              };
              if (eff === 'approved') {
                statusBadge = {
                  text: '預約成功',
                  color: '#15803d',
                  icon: <CheckCircle2 size={14} />,
                };
              } else if (eff === 'expired') {
                statusBadge = {
                  text: '預約失敗（場館逾時未回覆已自動取消）',
                  color: '#dc2626',
                  icon: <XCircle size={14} />,
                };
              } else if (eff === 'rejected') {
                statusBadge = {
                  text: '預約失敗（場館已婉拒）',
                  color: '#dc2626',
                  icon: <XCircle size={14} />,
                };
              }

              return (
                <div
                  key={b.bookingId}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #cbd5e1',
                    borderRadius: '0px',
                    padding: '18px 20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  {/* Top Row: Venue Name + Status */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '12px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '12px', color: '#475569', fontWeight: 700 }}>
                        預約單號 #{b.bookingId}
                      </div>
                      <div style={{ fontSize: '18px', fontWeight: 900, color: '#000000', marginTop: '2px' }}>
                        {b.gymName}
                      </div>
                    </div>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        color: statusBadge.color,
                        fontSize: '13px',
                        fontWeight: 800,
                      }}
                    >
                      {statusBadge.icon}
                      <span>{statusBadge.text}</span>
                    </div>
                  </div>

                  {/* Pending Countdown Warning */}
                  {eff === 'pending' && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '10px 14px',
                        borderRadius: '0px',
                        background: '#fffbeb',
                        border: '1px solid #fcd34d',
                        color: '#92400e',
                        fontSize: '13px',
                        fontWeight: 700,
                      }}
                    >
                      <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                      <span>
                        廠商超過 <strong style={{ color: '#000000' }}>{formatRemainingTime(remainingMs)}</strong> 沒回覆，系統將自動取消並退還預約額度
                      </span>
                    </div>
                  )}

                  {/* Details Grid (NO phone number) */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '8px 16px',
                      fontSize: '13.5px',
                      color: '#1e293b',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Calendar size={14} color="#475569" />
                      <span>日期：{b.dateStr} {b.dayName ? `(${b.dayName})` : ''}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Clock size={14} color="#475569" />
                      <span>
                        時段：{Array.isArray(b.slots) ? b.slots.join('、') : b.slots}
                      </span>
                    </div>
                    {b.gymAddress && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <MapPin size={14} color="#475569" />
                        <span>地址：{b.gymAddress}</span>
                      </div>
                    )}
                    {b.gymEmail && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Mail size={14} color="#475569" />
                        <span>信箱：{b.gymEmail}</span>
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <FileText size={14} color="#475569" />
                      <span>我的備註：{b.bookingNote || '無特殊需求'}</span>
                    </div>
                  </div>

                  {/* Venue Reply Message */}
                  {eff !== 'pending' && (
                    <div
                      style={{
                        padding: '10px 14px',
                        borderRadius: '0px',
                        background: eff === 'approved' ? '#f0fdf4' : '#fef2f2',
                        border: eff === 'approved' ? '1px solid #86efac' : '1px solid #fca5a5',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        fontSize: '13px',
                        color: '#111827',
                      }}
                    >
                      <MessageSquare size={15} color={eff === 'approved' ? '#15803d' : '#dc2626'} style={{ marginTop: '2px', flexShrink: 0 }} />
                      <div>
                        <div style={{ fontSize: '11.5px', fontWeight: 800, color: eff === 'approved' ? '#15803d' : '#dc2626', marginBottom: '2px' }}>
                          {eff === 'approved' ? '場館回覆紀錄' : '場館回覆／拒絕理由'}
                        </div>
                        <div style={{ lineHeight: 1.5 }}>
                          {venueReplyText || '（場館未填寫額外說明）'}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Footer Meta: Sent Time & Replied Time */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px 16px',
                      paddingTop: '10px',
                      borderTop: '1px solid #e2e8f0',
                      fontSize: '12px',
                      color: '#475569',
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
                      <span>發送預約時間：{b.createdAt || '—'}</span>
                      {b.reviewedAt && <span>場館回覆時間：{b.reviewedAt}</span>}
                    </div>
                    {b.totalPrice != null && (
                      <span>
                        場租費用：<strong style={{ color: '#000000' }}>NT$ {b.totalPrice}</strong>（{eff === 'approved' ? `已扣除 ${b.totalHours || 1} 次額度` : eff === 'pending' ? `暫扣 ${b.totalHours || 1} 次額度` : `已退還 ${b.totalHours || 1} 次額度`}）
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
