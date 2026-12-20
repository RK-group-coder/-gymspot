import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, ExternalLink, Navigation, Layers } from 'lucide-react';
import { buildGoogleMapsRouteUrl, formatDistance } from '../utils/geo';

export default function LeafletMap({
  gyms = [],
  userLat,
  userLng,
  selectedGym,
  onSelectGym,
  onOpenDetail,
  onRequestLocate,
  isLocating = false,
  focusTarget
}) {
  const mapContainerRef = useRef(null);
  const [map, setMap] = useState(null);
  const markersRef = useRef({});
  const userMarkerRef = useRef(null);
  const tileLayerRef = useRef(null);
  const onOpenDetailRef = useRef(onOpenDetail);

  useEffect(() => {
    onOpenDetailRef.current = onOpenDetail;
  }, [onOpenDetail]);

  // Map Style: 'google' (Google Maps standard) | 'dark' (Google Maps dark) | 'satellite' (Google Hybrid)
  const [mapStyle, setMapStyle] = useState('google');

  // 1. Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Reset container if Leaflet left an ID
    if (mapContainerRef.current._leaflet_id) {
      mapContainerRef.current._leaflet_id = null;
    }

    const initialLat = userLat || 25.0428;
    const initialLng = userLng || 121.5512;

    // 限制世界地圖單一邊界（裁切極端南極洲麥卡托拉伸區，並鎖死不可超出邊界）
    const worldBounds = L.latLngBounds(
      L.latLng(-72, -180),
      L.latLng(82, 180)
    );

    const mapInstance = L.map(mapContainerRef.current, {
      center: [initialLat, initialLng],
      zoom: 14,
      minZoom: 3,
      maxZoom: 20,
      maxBounds: worldBounds,
      maxBoundsViscosity: 1.0,
      worldCopyJump: false,
      zoomControl: false,
      attributionControl: false,
      touchZoom: true
    });

    const updateMinZoomToFillViewport = () => {
      const coverZoom = mapInstance.getBoundsZoom(worldBounds, true);
      mapInstance.setMinZoom(Math.max(3, coverZoom));
      if (mapInstance.getZoom() < mapInstance.getMinZoom()) {
        mapInstance.setZoom(mapInstance.getMinZoom());
      }
    };
    updateMinZoomToFillViewport();

    // Zoom control at bottom-right (desktop only; mobile uses pinch-to-zoom)
    if (window.innerWidth > 768) {
      L.control.zoom({ position: 'bottomright' }).addTo(mapInstance);
    }

    setMap(mapInstance);

    // Trigger invalidateSize to smoothly recalculate full viewport size
    const timer1 = setTimeout(() => {
      mapInstance.invalidateSize();
      updateMinZoomToFillViewport();
    }, 100);
    const timer2 = setTimeout(() => {
      mapInstance.invalidateSize();
      updateMinZoomToFillViewport();
    }, 400);

    const handleResize = () => {
      mapInstance.invalidateSize();
      updateMinZoomToFillViewport();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      window.removeEventListener('resize', handleResize);
      markersRef.current = {};
      userMarkerRef.current = null;
      tileLayerRef.current = null;
      mapInstance.remove();
      setMap(null);
    };
  }, []);

  // 2. Switch Google Maps Tile Layer
  useEffect(() => {
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    let url = 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}';
    let className = '';

    if (mapStyle === 'satellite') {
      url = 'https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';
    } else if (mapStyle === 'dark') {
      url = 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}';
      className = 'map-tiles-dark';
    }

    const tileLayer = L.tileLayer(url, {
      subdomains: ['0', '1', '2', '3'],
      minZoom: 3,
      maxZoom: 20,
      noWrap: true,
      bounds: L.latLngBounds(L.latLng(-72, -180), L.latLng(82, 180)),
      className,
      attribution: '&copy; Google Maps'
    }).addTo(map);

    tileLayerRef.current = tileLayer;
    map.invalidateSize();
  }, [map, mapStyle]);

  // 3. Update User Marker
  useEffect(() => {
    if (!map || !userLat || !userLng) return;

    if (userLat == null || userLng == null) {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      return;
    }
    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng([userLat, userLng]);
    } else {
      const userIcon = L.divIcon({
        className: 'user-pulse-marker',
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      });

      const userMarker = L.marker([userLat, userLng], {
        icon: userIcon,
        zIndexOffset: 1000
      }).addTo(map);

      userMarker.bindTooltip('您的目前定位點', {
        permanent: false,
        direction: 'top',
        className: 'user-tooltip'
      });

      userMarkerRef.current = userMarker;
    }
  }, [map, userLat, userLng]);

  // 4. Update Gym Markers (Only displays the stores specified in the gyms array!)
  useEffect(() => {
    if (!map) return;

    // Clear old markers that no longer exist
    Object.keys(markersRef.current).forEach((id) => {
      if (!gyms.some((g) => g.id === id)) {
        markersRef.current[id].remove();
        delete markersRef.current[id];
      }
    });

    // Add or update markers
    gyms.forEach((gym) => {
      const isSelected = selectedGym && selectedGym.id === gym.id;
      const isExposure = gym.listingType === 'exposure';
      const rawRate = Number(gym.pricing?.hourlyRate ?? gym.hourlyRate ?? 0);
      const hasPrice = Number.isFinite(rawRate) && rawRate > 0;
      const priceText = hasPrice ? `$${rawRate}/h` : (isExposure ? '場租' : '$200/h');
      const bubbleClass = `pin-bubble ${isExposure ? 'exposure' : ''} ${isSelected ? 'active' : ''}`.trim();

      const displayPinName = (gym.shortName || gym.name || '').trim();
      const iconHtml = `
        <div class="${bubbleClass}" title="${gym.name} (${hasPrice ? `$${rawRate}/h` : '依場館公告'})">
          <span class="pin-dot"></span>
          <span class="pin-gym-name">${displayPinName}</span>
          <span class="pin-divider"></span>
          <span class="pin-price-badge">${priceText}</span>
          <div class="pin-tail"></div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'custom-gym-pin',
        html: iconHtml,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
        popupAnchor: [0, -36]
      });

      const createPopupElement = () => {
        const container = document.createElement('div');
        container.style.cssText = 'width: 245px; padding: 14px; font-family: system-ui, sans-serif;';
        const tierBadgeHtml = isExposure
          ? `<span style="display:inline-block;font-size:10.5px;font-weight:800;color:#cbd5e1;background:rgba(148,163,184,0.18);border:1px solid rgba(203,213,225,0.35);padding:2px 8px;border-radius:999px;margin-bottom:6px;">場租場館</span>`
          : `<span style="display:inline-block;font-size:10.5px;font-weight:900;color:#b4ff04;background:rgba(180,255,4,0.12);border:1px solid rgba(180,255,4,0.45);padding:2px 8px;border-radius:999px;margin-bottom:6px;">⚡ 預約系統合作場館</span>`;
        const priceBoxValueHtml = hasPrice
          ? `<div style="display: flex; align-items: baseline; gap: 2px;">
               <span style="font-size: 18px; font-weight: 900; color: ${isExposure ? '#f8fafc' : '#b4ff04'};">$${rawRate}</span>
               <span style="font-size: 12px; color: #94a3b8; font-weight: 700;">/小時</span>
             </div>`
          : `<span style="font-size: 13px; font-weight: 800; color: #cbd5e1;">依場館公告</span>`;
        container.innerHTML = `
          ${tierBadgeHtml}
          <div style="font-size: 12px; color: ${isExposure ? '#cbd5e1' : '#b4ff04'}; font-weight: 900; margin-bottom: 3px;">
            ${gym.city} · ${gym.district}
          </div>
          <div style="font-size: 15px; font-weight: 800; color: #f8fafc; margin-bottom: 10px; line-height: 1.3;">
            ${gym.name}
          </div>
          <div style="display: flex; justify-content: space-between; align-items: baseline; background: #0a0a0a; padding: 9px 12px; border-radius: 8px; margin-bottom: 12px; border: 1px solid ${isExposure ? 'rgba(148, 163, 184, 0.35)' : 'rgba(255, 255, 255, 0.75)'};">
            <span style="font-size: 12px; color: #94a3b8; font-weight: 600;">小時制場租</span>
            ${priceBoxValueHtml}
          </div>
          <button type="button" class="popup-view-gym-btn" style="
            width: 100%;
            text-align: center;
            background: ${isExposure ? '#f8fafc' : '#b4ff04'};
            color: #0a1402;
            border: none;
            padding: 8px 10px;
            border-radius: 7px;
            font-weight: 800;
            font-size: 13px;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
          ">
            查看場館
          </button>
        `;
        const viewBtn = container.querySelector('.popup-view-gym-btn');
        if (viewBtn) {
          viewBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (onOpenDetailRef.current) {
              onOpenDetailRef.current(gym);
            }
          });
        }
        return container;
      };

      const zOffset = isSelected ? 1000 : (isExposure ? 0 : 15);
      if (markersRef.current[gym.id]) {
        markersRef.current[gym.id].setIcon(customIcon);
        markersRef.current[gym.id].setLatLng([gym.lat, gym.lng]);
        markersRef.current[gym.id].setZIndexOffset(zOffset);
        markersRef.current[gym.id].setPopupContent(createPopupElement());
      } else {
        const marker = L.marker([gym.lat, gym.lng], { 
          icon: customIcon,
          zIndexOffset: zOffset 
        }).addTo(map);

        marker.on('click', () => {
          onSelectGym(gym);
        });

        marker.bindPopup(createPopupElement(), { maxWidth: 280, minWidth: 240 });

        markersRef.current[gym.id] = marker;
      }
    });
  }, [map, gyms, selectedGym, userLat, userLng]);

  // 5. Center on selected gym
  useEffect(() => {
    if (!map || !selectedGym) return;
    map.flyTo([selectedGym.lat, selectedGym.lng], 15, { duration: 0.8 });
    if (markersRef.current[selectedGym.id]) {
      markersRef.current[selectedGym.id].openPopup();
    }
  }, [map, selectedGym]);

  // 6. Smoothly fly to city / district focus target
  useEffect(() => {
    if (!map || !focusTarget) return;
    map.flyTo([focusTarget.lat, focusTarget.lng], focusTarget.zoom || 13, { duration: 0.9 });
  }, [map, focusTarget]);

  // 7. Handle re-center on user (每次點擊都重新請求瀏覽器 GPS 定位)
  const handleRecenter = async () => {
    if (onRequestLocate) {
      await onRequestLocate();
      return;
    }
    if (!map || !userLat || !userLng) return;
    map.flyTo([userLat, userLng], 14, { duration: 0.8 });
  };

  return (
    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%', overflow: 'hidden' }}>
      <div ref={mapContainerRef} style={{ width: '100%', height: '100%', position: 'absolute', inset: 0 }} />

      {/* Floating Map Controls Bar (Google Maps Style Switcher + Recenter) */}
      <div style={{
        position: 'absolute',
        top: '16px',
        right: '16px',
        zIndex: 900,
        display: 'flex',
        alignItems: 'center',
        gap: '8px'
      }}>
        {/* Style Switcher */}
        <div style={{
          background: 'rgba(17, 24, 39, 0.94)',
          backdropFilter: 'blur(10px)',
          border: '1px solid #141414',
          borderRadius: '10px',
          padding: '3px',
          display: 'flex',
          gap: '3px',
          boxShadow: '0 4px 14px rgba(0, 0, 0, 0.5)'
        }}>
          {[
            { id: 'google', label: 'Google 街道' },
            { id: 'satellite', label: 'Google 衛星' }
          ].map(s => (
            <button
              key={s.id}
              onClick={() => setMapStyle(s.id)}
              style={{
                background: mapStyle === s.id ? '#b4ff04' : 'transparent',
                color: mapStyle === s.id ? '#0a1402' : '#cbd5e1',
                border: 'none',
                borderRadius: '7px',
                padding: '6px 10px',
                fontSize: '11px',
                fontWeight: mapStyle === s.id ? 800 : 500,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                whiteSpace: 'nowrap'
              }}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Re-center Button */}
        <button
          onClick={handleRecenter}
          title="移至我的目前位置"
          style={{
            background: 'rgba(17, 24, 39, 0.94)',
            backdropFilter: 'blur(10px)',
            color: '#ffffff',
            border: '1px solid rgba(255, 255, 255, 0.75)',
            borderRadius: '10px',
            padding: '8px 12px',
            fontSize: '11px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            boxShadow: '0 0 12px rgba(255, 255, 255, 0.35), 0 4px 14px rgba(0, 0, 0, 0.5)',
            textShadow: '0 0 6px rgba(255, 255, 255, 0.7)'
          }}
        >
          <Crosshair size={14} color="#ffffff" style={{ filter: 'drop-shadow(0 0 4px rgba(255, 255, 255, 0.8))' }} />
          <span>{isLocating ? '定位中...' : '定位'}</span>
        </button>
      </div>
    </div>
  );
}
