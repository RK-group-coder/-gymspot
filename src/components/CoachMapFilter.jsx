import React, { useRef, useEffect, useCallback } from 'react';
import { MapPin, Zap, Layers } from 'lucide-react';

function buildWatermarkGradients(leftPct, rightPct) {
  const feather = 6;
  const gStart = Math.max(0, Math.min(100, leftPct));
  const gEnd = Math.max(gStart, Math.min(100, rightPct));
  const fadeInStart = Math.max(0, gStart - feather);
  const fadeOutEnd = Math.min(100, gEnd + feather);

  const textStops = [];
  if (fadeInStart > 0) textStops.push('rgba(255, 255, 255, 0.14) 0%');
  if (gStart > 0) textStops.push(`rgba(255, 255, 255, 0.14) ${fadeInStart.toFixed(2)}%`);
  textStops.push(`rgba(180, 255, 4, 0.72) ${gStart.toFixed(2)}%`);
  textStops.push(`rgba(180, 255, 4, 0.72) ${gEnd.toFixed(2)}%`);
  if (gEnd < 100) textStops.push(`rgba(255, 255, 255, 0.14) ${fadeOutEnd.toFixed(2)}%`);
  if (fadeOutEnd < 100) textStops.push('rgba(255, 255, 255, 0.14) 100%');

  const glowStops = [];
  if (fadeInStart > 0) glowStops.push('rgba(180, 255, 4, 0) 0%');
  if (gStart > 0) glowStops.push(`rgba(180, 255, 4, 0) ${fadeInStart.toFixed(2)}%`);
  glowStops.push(`rgba(180, 255, 4, 0.42) ${gStart.toFixed(2)}%`);
  glowStops.push(`rgba(180, 255, 4, 0.42) ${gEnd.toFixed(2)}%`);
  if (gEnd < 100) glowStops.push(`rgba(180, 255, 4, 0) ${fadeOutEnd.toFixed(2)}%`);
  if (fadeOutEnd < 100) glowStops.push('rgba(180, 255, 4, 0) 100%');

  return {
    textGradient: `linear-gradient(90deg, ${textStops.join(', ')})`,
    glowGradient: `linear-gradient(90deg, ${glowStops.join(', ')})`
  };
}

export default function CoachMapFilter({
  activeCity,
  onCityChange,
  cityList = [],
  venueMode = 'all',
  onVenueModeChange,
  allCount = 0,
  bookingPartnerCount = 0
}) {
  const scrollRef = useRef(null);
  const textLayerRef = useRef(null);
  const glowLayerRef = useRef(null);

  const syncWatermarkHighlight = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const sw = el.scrollWidth || 1;
    const cw = el.clientWidth || sw;
    const leftPct = (el.scrollLeft / sw) * 100;
    const rightPct = ((el.scrollLeft + cw) / sw) * 100;
    const { textGradient, glowGradient } = buildWatermarkGradients(leftPct, rightPct);
    if (textLayerRef.current) {
      textLayerRef.current.style.backgroundImage = textGradient;
    }
    if (glowLayerRef.current) {
      glowLayerRef.current.style.backgroundImage = glowGradient;
    }
  }, []);

  useEffect(() => {
    syncWatermarkHighlight();
    window.addEventListener('resize', syncWatermarkHighlight);
    return () => window.removeEventListener('resize', syncWatermarkHighlight);
  }, [syncWatermarkHighlight, cityList.length]);

  const initialGradients = buildWatermarkGradients(0, 24);
  const watermarkBaseStyle = {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '20px',
    right: '20px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
    userSelect: 'none',
    fontSize: '58px',
    fontWeight: 900,
    fontStyle: 'italic',
    letterSpacing: '0.22em',
    whiteSpace: 'nowrap',
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
    WebkitTextFillColor: 'transparent',
    zIndex: 0
  };

  return (
    <div style={{
      background: '#0a0a0a',
      padding: '14px 20px',
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      position: 'relative',
      overflow: 'hidden',
      borderTop: '2px solid rgba(180, 255, 4, 0.75)',
      borderBottom: '2px solid rgba(180, 255, 4, 0.75)',
      boxShadow: '0 -4px 18px rgba(180, 255, 4, 0.22), 0 4px 18px rgba(180, 255, 4, 0.22)'
    }}>
      {/* 柔和螢光暈層（隨滑動條即時滑動發亮） */}
      <div
        ref={glowLayerRef}
        aria-hidden="true"
        style={{
          ...watermarkBaseStyle,
          backgroundImage: initialGradients.glowGradient,
          filter: 'blur(7px)'
        }}
      >
        GYMspot
      </div>
      {/* 主浮水印層（隨下方滑動條位置絲滑掃過亮起螢光綠） */}
      <div
        ref={textLayerRef}
        aria-hidden="true"
        style={{
          ...watermarkBaseStyle,
          backgroundImage: initialGradients.textGradient
        }}
      >
        GYMspot
      </div>
      {/* 模式切換：全部場館 vs 僅預約系統合作場館 */}
      {onVenueModeChange && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1.25fr',
          gap: '6px',
          background: 'rgba(15, 15, 15, 0.92)',
          padding: '4px',
          borderRadius: '11px',
          border: '1px solid #222222',
          position: 'relative',
          zIndex: 1
        }}>
          <button
            type="button"
            onClick={() => onVenueModeChange('all')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
              padding: '7px 10px',
              borderRadius: '8px',
              border: venueMode === 'all' ? '1px solid rgba(255, 255, 255, 0.35)' : '1px solid transparent',
              background: venueMode === 'all' ? '#1e293b' : 'transparent',
              color: venueMode === 'all' ? '#ffffff' : '#94a3b8',
              fontSize: '12px',
              fontWeight: venueMode === 'all' ? 800 : 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              whiteSpace: 'nowrap'
            }}
          >
            <Layers size={13} />
            <span>全部場館 ({allCount})</span>
          </button>
          <button
            type="button"
            onClick={() => onVenueModeChange('booking_partner')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
              padding: '7px 10px',
              borderRadius: '8px',
              border: venueMode === 'booking_partner' ? '1px solid #b4ff04' : '1px solid transparent',
              background: venueMode === 'booking_partner' ? 'rgba(180, 255, 4, 0.16)' : 'transparent',
              color: venueMode === 'booking_partner' ? '#b4ff04' : '#94a3b8',
              fontSize: '12px',
              fontWeight: venueMode === 'booking_partner' ? 900 : 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              boxShadow: venueMode === 'booking_partner' ? '0 0 10px rgba(180, 255, 4, 0.28)' : 'none',
              whiteSpace: 'nowrap'
            }}
          >
            <Zap size={13} fill={venueMode === 'booking_partner' ? '#b4ff04' : 'none'} />
            <span>僅預約系統合作 ({bookingPartnerCount})</span>
          </button>
        </div>
      )}

      {/* 縣市篩選 (各縣市左側皆標示場館數量) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', position: 'relative', zIndex: 1 }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '11px',
          fontWeight: 700,
          color: '#ffffff',
          letterSpacing: '0.04em'
        }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <MapPin size={12} color="#b4ff04" />
            縣市探索
          </span>
        </div>

        {/* 縣市標籤列 (左側標示登記場館數量) */}
        <div
          ref={scrollRef}
          onScroll={syncWatermarkHighlight}
          className="chip-scroll"
          style={{
            display: 'flex',
            gap: '6px',
            overflowX: 'auto',
            paddingBottom: '8px'
          }}
        >
          {cityList.map((c) => {
            const isActive = activeCity === c.name;
            return (
              <button
                key={c.name}
                onClick={() => onCityChange(c.name)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 11px 5px 6px',
                  borderRadius: '9999px',
                  border: isActive ? '1px solid #b4ff04' : '1px solid #141414',
                  background: isActive ? 'rgba(180, 255, 4, 0.16)' : '#0f0f0f',
                  color: isActive ? '#b4ff04' : '#ffffff',
                  fontSize: '12px',
                  fontWeight: isActive ? 800 : 500,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease',
                  flexShrink: 0,
                  boxShadow: isActive ? '0 0 10px rgba(180, 255, 4, 0.35)' : 'none'
                }}
              >
                {/* 縣市左側標示場館數量 */}
                <span style={{
                  background: isActive ? '#b4ff04' : '#0f0f0f',
                  color: isActive ? '#0a1402' : '#ffffff',
                  fontWeight: 900,
                  fontSize: '11px',
                  padding: '2px 7px',
                  borderRadius: '9999px',
                  lineHeight: 1,
                  boxShadow: isActive ? '0 0 8px rgba(180, 255, 4, 0.8)' : 'none'
                }}>
                  {c.count}
                </span>
                <span>{c.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
