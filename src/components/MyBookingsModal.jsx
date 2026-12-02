import React, { useState, useEffect } from 'react';
import { X, Calendar, Clock, MapPin, CheckCircle2, XCircle, Hourglass, AlertTriangle, Phone, Mail, FileText } from 'lucide-react';
import { getVenueBookings } from '../utils/venuePortalStore';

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
    // 若無精確時間戳，預設給 90 分鐘
    return 90 * 60 * 1000;
  }

  const createdDate = new Date(createdMs);
  const hour = createdDate.getHours();

  let deadlineMs;
  if (hour >= 22) {
    // 22:00 ~ 23:59 -> 次日 09:30
    const nextDay = new Date(createdDate);
    nextDay.setDate(nextDay.getDate() + 1);
    nextDay.setHours(9, 30, 0, 0);
    deadlineMs = nextDay.getTime();
  } else if (hour < 8) {
    // 00:00 ~ 07:59 -> 當日 09:30
    const sameDay = new Date(createdDate);
    sameDay.setHours(9, 30, 0, 0);
    deadlineMs = sameDay.getTime();
  } else {
    // 08:00 ~ 21:59 -> +90 分鐘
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

export default function MyBookingsModal({ isOpen, onClose }) {
  const [bookings, setBookings] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all' | 'pending' | 'approved' | 'rejected'
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (!isOpen) return;
    const loadBookings = () => {
      const all = getVenueBookings();
      setBookings(Array.isArray(all) ? all : []);
    };
    loadBookings();
    window.addEventListener('gymspot_venue_bookings_updated', loadBookings);
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => {
      window.removeEventListener('gymspot_venue_bookings_updated', loadBookings);
      clearInterval(timer);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const getEffectiveStatus = (b) => {
    if (b.status === 'approved') return 'approved';
    if (b.status === 'rejected' || b.status === 'cancelled' || b.status === 'expired') return 'rejected';
    // pending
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
        position: 'fixed',
        inset: 0,
        zIndex: 4500,
        backgroundColor: 'rgba(5, 8, 15, 0.84)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '720px',
          maxHeight: '88vh',
          backgroundColor: '#0e131e',
          border: '1px solid #233048',
          borderRadius: '20px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.7)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#f8fafc',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 22px',
            borderBottom: '1px solid #1e293b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#0a0f19',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 900, color: '#ffffff' }}>
              我的預約紀錄
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#94a3b8' }}>
              查看目前申請中與歷史預約狀態（場館逾時未回覆將自動取消並退還額度）
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="關閉我的預約"
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid #2a374f',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Filter Tabs */}
        <div
          style={{
            padding: '12px 22px',
            borderBottom: '1px solid #1e293b',
            display: 'flex',
            gap: '8px',
            flexWrap: 'wrap',
            background: '#0d1320',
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
                  padding: '6px 14px',
                  borderRadius: '999px',
                  fontSize: '12.5px',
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

        {/* Body List */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '18px 22px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          {filteredBookings.length === 0 ? (
            <div
              style={{
                padding: '48px 20px',
                textAlign: 'center',
                color: '#64748b',
                border: '1px dashed #233048',
                borderRadius: '14px',
                fontSize: '14px',
              }}
            >
              目前尚無符合條件的預約紀錄。
            </div>
          ) : (
            filteredBookings.map((b) => {
              const eff = getEffectiveStatus(b);
              const remainingMs = eff === 'pending' ? computeRemainingReviewMs(b, nowMs) : 0;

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
                    background: '#131b2b',
                    border: '1px solid #243147',
                    borderRadius: '14px',
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  {/* Top Row: Venue Name + Status Badge */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '10px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '12px', color: '#94a3b8', fontWeight: 700 }}>
                        預約單號 #{b.bookingId}
                      </div>
                      <div style={{ fontSize: '16px', fontWeight: 900, color: '#ffffff', marginTop: '2px' }}>
                        {b.gymName}
                      </div>
                    </div>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '5px 10px',
                        borderRadius: '999px',
                        background: statusBadge.bg,
                        border: `1px solid ${statusBadge.border}`,
                        color: statusBadge.color,
                        fontSize: '12px',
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
                        padding: '8px 12px',
                        borderRadius: '10px',
                        background: 'rgba(245, 158, 11, 0.1)',
                        border: '1px solid rgba(245, 158, 11, 0.3)',
                        color: '#fcd34d',
                        fontSize: '12.5px',
                        fontWeight: 700,
                      }}
                    >
                      <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                      <span>
                        廠商超過 <strong style={{ color: '#ffffff' }}>{formatRemainingTime(remainingMs)}</strong> 沒回覆，系統將自動取消並退還預約額度
                      </span>
                    </div>
                  )}

                  {/* Details Grid */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                      gap: '8px 14px',
                      fontSize: '13px',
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
                    {b.gymPhone && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Phone size={14} color="#94a3b8" />
                        <span>電話：{b.gymPhone}</span>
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
                      <span>備註：{b.bookingNote || '無特殊需求'}</span>
                    </div>
                  </div>

                  {/* Footer Meta */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px',
                      paddingTop: '8px',
                      borderTop: '1px solid #1e293b',
                      fontSize: '12px',
                      color: '#64748b',
                    }}
                  >
                    <span>申請時間：{b.createdAt || '—'}</span>
                    {b.totalPrice != null && (
                      <span>
                        場租費用：<strong style={{ color: '#e2e8f0' }}>NT$ {b.totalPrice}</strong>（已使用 {b.totalHours || 1} 次額度）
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
