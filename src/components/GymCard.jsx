import React from 'react';
import { 
  Navigation, 
  Calendar,
  Eye,
  ExternalLink,
  Zap
} from 'lucide-react';
import { formatDistance, buildGoogleMapsRouteUrl, buildGoogleMapsPlaceUrl } from '../utils/geo';
import { trackGaEvent } from '../utils/analytics';

export default function GymCard({ 
  gym, 
  userLat, 
  userLng, 
  isSelected, 
  onSelect, 
  onOpenDetail,
  onOpenBooking
}) {
  const googleRouteUrl = buildGoogleMapsRouteUrl(gym.address, userLat, userLng);
  const googlePlaceUrl = gym.googleMapsUrl || buildGoogleMapsPlaceUrl(gym.name, gym.address);
  const isExposure = gym.listingType === 'exposure';
  const rawRate = Number(gym.pricing?.hourlyRate ?? gym.pricing?.offPeakPerHour ?? gym.hourlyRate ?? 0);
  const hasPrice = Number.isFinite(rawRate) && rawRate > 0;
  const externalUrl = (gym.externalUrl || '').trim();
  return (
    <div
      onClick={onSelect}
      style={{
        background: isSelected ? 'linear-gradient(180deg, #171717 0%, #0f0f0f 100%)' : '#141414',
        borderRadius: '16px',
        border: isSelected ? '2px solid #b4ff04' : '1px solid #171717',
        overflow: 'hidden',
        boxShadow: isSelected 
          ? '0 12px 28px rgba(0,0,0,0.6), 0 0 16px rgba(180, 255, 4, 0.35)' 
          : '0 4px 16px rgba(0,0,0,0.3)',
        transition: 'all 0.22s cubic-bezier(0.4, 0, 0.2, 1)',
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        flexShrink: 0
      }}
    >

      {/* Top Image + Distance Badge */}
      <div style={{ position: 'relative', height: '170px', overflow: 'hidden', background: '#11161f' }}>
        {gym.coverImage && !gym.coverImage.startsWith('blob:') ? (
          <img
            src={gym.coverImage}
            alt={gym.name}
            loading="lazy"
            decoding="async"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transition: 'transform 0.4s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.06)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
          />
        ) : (
          <div style={{
            width: '100%',
            height: '100%',
            background: 'linear-gradient(110deg, #131922 8%, #1d2633 18%, #131922 33%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#475569',
            fontSize: '12px',
            fontWeight: 600
          }}>
            GYMspot
          </div>
        )}
        <div style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(180deg, rgba(0,0,0,0.1) 40%, rgba(0, 0, 0,0.95) 100%)'
        }} />
        {/* 場館類型徽章 */}
        <div style={{
          position: 'absolute',
          top: '10px',
          left: '10px',
          zIndex: 2,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '4px 10px',
          borderRadius: '9999px',
          fontSize: '11px',
          fontWeight: 800,
          letterSpacing: '0.02em',
          backdropFilter: 'blur(8px)',
          background: isExposure ? 'rgba(15, 23, 42, 0.84)' : 'rgba(10, 20, 4, 0.86)',
          border: isExposure ? '1px solid rgba(203, 213, 225, 0.45)' : '1px solid rgba(180, 255, 4, 0.65)',
          color: isExposure ? '#e2e8f0' : '#b4ff04',
          boxShadow: isExposure ? '0 2px 8px rgba(0,0,0,0.45)' : '0 0 12px rgba(180, 255, 4, 0.25)'
        }}>
          {!isExposure && <Zap size={11} fill="#b4ff04" color="#b4ff04" />}
          <span>{isExposure ? '場租場館' : '預約系統合作場館'}</span>
        </div>
      </div>

      {/* Card Body */}
      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', flex: 1, gap: '12px' }}>
        {/* Name and Region */}
        <div>
          <div style={{ marginBottom: '4px' }}>
            <span style={{
              fontSize: '11px',
              color: '#ffffff',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              textShadow: '0 0 8px rgba(255, 255, 255, 0.6)'
            }}>
              {gym.city} · {gym.district}
            </span>
          </div>
          <h3 style={{ 
            fontSize: '17px', 
            fontWeight: 800, 
            color: '#f8fafc', 
            lineHeight: 1.35,
            margin: 0
          }}>
            {gym.name}
          </h3>
        </div>

        {/* Pricing Dashboard */}
        <div style={{
          background: '#0a0a0a',
          borderRadius: '12px',
          padding: '12px 14px',
          border: '1px solid #141414',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <span style={{ fontSize: '12px', color: '#94a3b8', fontWeight: 600 }}>小時制場租</span>
          {hasPrice ? (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '2px' }}>
              <span style={{ fontSize: '24px', fontWeight: 900, color: isExposure ? '#f8fafc' : '#b4ff04' }}>
                ${rawRate}
              </span>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>/小時</span>
            </div>
          ) : (
            <span style={{ fontSize: '14px', fontWeight: 800, color: '#cbd5e1' }}>
              依場館公告
            </span>
          )}
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '6px', marginTop: 'auto', paddingTop: '6px' }}>
          {/* Primary Action: Booking (合作場館) OR External Link (純曝光場租場館) */}
          {isExposure ? (
            externalUrl ? (
              <a
                href={externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.stopPropagation();
                  trackGaEvent('click_external_venue', {
                    gym_id: gym.id,
                    gym_name: gym.name,
                    gym_city: gym.city || '',
                    external_url: externalUrl
                  });
                }}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  background: '#1e293b',
                  color: '#f8fafc',
                  border: '1px solid rgba(203, 213, 225, 0.4)',
                  borderRadius: '10px',
                  padding: '9px 6px',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  textDecoration: 'none',
                  cursor: 'pointer',
                  transition: 'background 0.18s',
                  whiteSpace: 'nowrap'
                }}
                title="前往場館官方頁面聯繫場租"
              >
                <ExternalLink size={13} color="#ffffff" />
                <span>前往聯繫</span>
              </a>
            ) : null
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (onOpenBooking) {
                  onOpenBooking(gym);
                } else {
                  onOpenDetail(gym, 'booking');
                }
              }}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                background: '#0f0f0f',
                color: '#f8fafc',
                border: '1px solid #334155',
                borderRadius: '10px',
                padding: '9px 6px',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'background 0.18s',
                whiteSpace: 'nowrap'
              }}
            >
              <Calendar size={14} color="#ffffff" style={{ filter: 'drop-shadow(0 0 3px rgba(255, 255, 255, 0.7))' }} />
              <span>預約上課</span>
            </button>
          )}

          {/* View Venue on Google Maps Button (查看場館) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail(gym, 'view');
            }}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              background: '#141414',
              color: '#f8fafc',
              border: '1px solid #2a3b53',
              borderRadius: '10px',
              padding: '9px 6px',
              fontSize: '12.5px',
              fontWeight: 700,
              textDecoration: 'none',
              cursor: 'pointer',
              transition: 'background 0.18s',
              whiteSpace: 'nowrap'
            }}
            title="查看場館所有照片與場館介紹"
          >
            <Eye size={14} color="#ffffff" style={{ filter: 'drop-shadow(0 0 3px rgba(255, 255, 255, 0.7))' }} />
            <span>查看場館</span>
          </button>

          {/* Google Maps Route Button */}
          <a
            href={googleRouteUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              background: 'linear-gradient(135deg, #b4ff04 0%, #8ce000 100%)',
              color: '#0a1402',
              textDecoration: 'none',
              borderRadius: '10px',
              padding: '9px 6px',
              fontSize: '12.5px',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 10px rgba(180, 255, 4, 0.35)',
              whiteSpace: 'nowrap'
            }}
            title="開啟 Google Maps 路線導航"
          >
            <Navigation size={14} />
            <span>路線導航</span>
          </a>
        </div>
      </div>
    </div>
  );
}
