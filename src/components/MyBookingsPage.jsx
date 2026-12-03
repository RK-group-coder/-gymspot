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
  MessageSquare,
  RotateCcw
} from 'lucide-react';
import { getVenueBookings, updateVenueBookingStatus } from '../utils/venuePortalStore';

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
    const loadAndCheckExpiry = () => {
      const all = getVenueBookings();
      const list = Array.isArray(all) ? all : [];
      const currentNow = Date.now();
      let changed = false;

      list.forEach((b) => {
        if (b.status === 'pending') {
          const remaining = computeRemainingReviewMs(b, currentNow);
          if (remaining <= 0) {
            updateVenueBookingStatus(
              b.bookingId,
              'expired',
              '場館超過 1.5 小時未回覆，系統自動取消並退還額度'
            );
            changed = true;
          }
        }
      });

      setBookings(changed ? getVenueBookings() : list);
    };

    loadAndCheckExpiry();
    window.addEventListener('gymspot_venue_bookings_updated', loadAndCheckExpiry);
    const timer = setInterval(() => {
      setNowMs(Date.now());
      loadAndCheckExpiry();
    }, 30000);

    return () => {
      window.removeEventListener('gymspot_venue_bookings_updated', loadAndCheckExpiry);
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
        backgroundColor: '#070b12',
        color: '#f8fafc',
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
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid #26334a',
                color: '#cbd5e1',
                padding: '7px 14px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
                marginBottom: '12px',
              }}
            >
              <ArrowLeft size={15} />
              <span>返回地圖找場館</span>
            </button>
            <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 900, color: '#ffffff' }}>
              我的預約紀錄
            </h1>
            <p style={{ margin: '6px 0 0', fontSize: '13px', color: '#94a3b8' }}>
              查看申請中與歷史預約狀態。若場館婉拒或逾時未回覆，系統將自動取消並退還預約額度；僅於場館同意預約成功後正式扣除額度。
            </p>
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
            borderBottom: '1px solid #1e293b',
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
                  borderRadius: '999px',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: active ? '1px solid #b4ff04' : '1px solid #26334a',
                  background: active ? 'rgba(180, 255, 4, 0.14)' : 'rgba(255,255,255,0.03)',
                  color: active ? '#b4ff04' : '#cbd5e1',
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
                border: '1px dashed #233048',
                borderRadius: '16px',
                background: '#0d1320',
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
                bg: 'rgba(245, 158, 11, 0.15)',
                border: 'rgba(245, 158, 11, 0.4)',
                color: '#fbbf24',
                icon: <Hourglass size={14} />,
              };
              if (eff === 'approved') {
                statusBadge = {
                  text: '預約成功',
                  bg: 'rgba(180, 255, 4, 0.14)',
                  border: 'rgba(180, 255, 4, 0.45)',
                  color: '#b4ff04',
                  icon: <CheckCircle2 size={14} />,
                };
              } else if (eff === 'expired') {
                statusBadge = {
                  text: '預約失敗（場館逾時未回覆已自動取消）',
                  bg: 'rgba(239, 68, 68, 0.14)',
                  border: 'rgba(239, 68, 68, 0.4)',
                  color: '#f87171',
                  icon: <XCircle size={14} />,
                };
              } else if (eff === 'rejected') {
                statusBadge = {
                  text: '預約失敗（場館已婉拒）',
                  bg: 'rgba(239, 68, 68, 0.14)',
                  border: 'rgba(239, 68, 68, 0.4)',
                  color: '#f87171',
                  icon: <XCircle size={14} />,
                };
              }

              return (
                <div
                  key={b.bookingId}
                  style={{
                    background: '#111827',
                    border: '1px solid #243147',
                    borderRadius: '16px',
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
                      <div style={{ fontSize: '12px', color: '#94a3b8', fontWeight: 700 }}>
                        預約單號 #{b.bookingId}
                      </div>
                      <div style={{ fontSize: '18px', fontWeight: 900, color: '#ffffff', marginTop: '2px' }}>
                        {b.gymName}
                      </div>
                    </div>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 12px',
                        borderRadius: '999px',
                        background: statusBadge.bg,
                        border: `1px solid ${statusBadge.border}`,
                        color: statusBadge.color,
                        fontSize: '12.5px',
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
                        borderRadius: '10px',
                        background: 'rgba(245, 158, 11, 0.1)',
                        border: '1px solid rgba(245, 158, 11, 0.3)',
                        color: '#fcd34d',
                        fontSize: '13px',
                        fontWeight: 700,
                      }}
                    >
                      <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                      <span>
                        廠商超過 <strong style={{ color: '#ffffff' }}>{formatRemainingTime(remainingMs)}</strong> 沒回覆，系統將自動取消並退還預約額度
                      </span>
                    </div>
                  )}

                  {/* Refund Notice for Rejected / Expired */}
                  {(eff === 'rejected' || eff === 'expired') && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '9px 14px',
                        borderRadius: '10px',
                        background: 'rgba(56, 189, 248, 0.08)',
                        border: '1px solid rgba(56, 189, 248, 0.25)',
                        color: '#7dd3fc',
                        fontSize: '12.5px',
                        fontWeight: 700,
                      }}
                    >
                      <RotateCcw size={14} style={{ flexShrink: 0 }} />
                      <span>已自動退還本次預約額度（{b.totalHours || 1} 次），僅於預約成功時正式扣除額度。</span>
                    </div>
                  )}

                  {/* Details Grid (NO phone number) */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '8px 16px',
                      fontSize: '13.5px',
                      color: '#cbd5e1',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Calendar size={14} color="#94a3b8" />
                      <span>日期：{b.dateStr} {b.dayName ? `(${b.dayName})` : ''}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Clock size={14} color="#b4ff04" />
                      <span style={{ color: '#b4ff04', fontWeight: 700 }}>
                        時段：{Array.isArray(b.slots) ? b.slots.join('、') : b.slots}
                      </span>
                    </div>
                    {b.gymAddress && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <MapPin size={14} color="#94a3b8" />
                        <span>地址：{b.gymAddress}</span>
                      </div>
                    )}
                    {b.gymEmail && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Mail size={14} color="#94a3b8" />
                        <span>信箱：{b.gymEmail}</span>
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <FileText size={14} color="#94a3b8" />
                      <span>我的備註：{b.bookingNote || '無特殊需求'}</span>
                    </div>
                  </div>

                  {/* Venue Reply Message */}
                  {eff !== 'pending' && (
                    <div
                      style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        background: eff === 'approved' ? 'rgba(180, 255, 4, 0.06)' : 'rgba(239, 68, 68, 0.08)',
                        border: eff === 'approved' ? '1px solid rgba(180, 255, 4, 0.25)' : '1px solid rgba(239, 68, 68, 0.25)',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        fontSize: '13px',
                        color: '#e2e8f0',
                      }}
                    >
                      <MessageSquare size={15} color={eff === 'approved' ? '#b4ff04' : '#f87171'} style={{ marginTop: '2px', flexShrink: 0 }} />
                      <div>
                        <div style={{ fontSize: '11.5px', fontWeight: 800, color: eff === 'approved' ? '#b4ff04' : '#f87171', marginBottom: '2px' }}>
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
                      borderTop: '1px solid #1e293b',
                      fontSize: '12px',
                      color: '#94a3b8',
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
                      <span>發送預約時間：{b.createdAt || '—'}</span>
                      {b.reviewedAt && <span>場館回覆時間：{b.reviewedAt}</span>}
                    </div>
                    {b.totalPrice != null && (
                      <span>
                        場租費用：<strong style={{ color: '#e2e8f0' }}>NT$ {b.totalPrice}</strong>（{eff === 'approved' ? `已扣除 ${b.totalHours || 1} 次額度` : eff === 'pending' ? `暫扣 ${b.totalHours || 1} 次額度` : `已退還 ${b.totalHours || 1} 次額度`}）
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

