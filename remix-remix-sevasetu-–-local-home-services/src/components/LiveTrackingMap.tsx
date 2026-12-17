import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Clock, Navigation, Radio } from 'lucide-react';
import { calculateHaversineKm, estimateEtaMinutes } from '../utils/location';

interface LiveTrackingMapProps {
  customerLat?: number;
  customerLng?: number;
  providerLat?: number;
  providerLng?: number;
  providerName: string;
  customerAddress: string;
  trackingActive?: boolean;
  updatedAt?: string;
  distanceKm?: number;
  etaMinutes?: number;
}

function makeCustomerPin(): L.DivIcon {
  return L.divIcon({
    className: 'sc-customer-pin',
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:#059669;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(5,150,105,0.45);display:flex;align-items:center;justify-content:center;">
      <div style="width:8px;height:8px;border-radius:9999px;background:#ffffff;"></div>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function makeProviderPin(): L.DivIcon {
  return L.divIcon({
    className: 'sc-provider-pin',
    html: `<div style="width:32px;height:32px;border-radius:9999px;background:#1D4ED8;border:3px solid #ffffff;box-shadow:0 4px 14px rgba(29,78,216,0.5);display:flex;align-items:center;justify-content:center;color:white;font-size:13px;font-weight:700;">
      ★
    </div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

export function LiveTrackingMap({
  customerLat,
  customerLng,
  providerLat,
  providerLng,
  providerName,
  customerAddress,
  trackingActive,
  updatedAt,
  distanceKm,
  etaMinutes,
}: LiveTrackingMapProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const custMarkerRef = useRef<L.Marker | null>(null);
  const proMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);

  const hasCustomerCoords = typeof customerLat === 'number' && typeof customerLng === 'number';
  const hasProviderCoords = typeof providerLat === 'number' && typeof providerLng === 'number';

  const computedDist =
    typeof distanceKm === 'number'
      ? distanceKm
      : hasCustomerCoords && hasProviderCoords
      ? calculateHaversineKm(providerLat!, providerLng!, customerLat!, customerLng!)
      : undefined;

  const computedEta =
    typeof etaMinutes === 'number'
      ? etaMinutes
      : computedDist !== undefined
      ? estimateEtaMinutes(computedDist)
      : undefined;

  useEffect(() => {
    if (!mapElRef.current || !hasCustomerCoords) return;
    if (mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [customerLat!, customerLng!],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const custMarker = L.marker([customerLat!, customerLng!], {
      icon: makeCustomerPin(),
    })
      .bindPopup(`<strong>Your Location</strong><br/>${customerAddress}`)
      .addTo(map);

    mapRef.current = map;
    custMarkerRef.current = custMarker;

    const timer = window.setTimeout(() => map.invalidateSize(), 150);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      custMarkerRef.current = null;
      proMarkerRef.current = null;
      routeLineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasCustomerCoords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hasCustomerCoords) return;

    custMarkerRef.current?.setLatLng([customerLat!, customerLng!]);

    if (hasProviderCoords) {
      if (!proMarkerRef.current) {
        proMarkerRef.current = L.marker([providerLat!, providerLng!], {
          icon: makeProviderPin(),
        })
          .bindPopup(`<strong>${providerName}</strong><br/>On the way`)
          .addTo(map);
      } else {
        proMarkerRef.current.setLatLng([providerLat!, providerLng!]);
      }

      if (!routeLineRef.current) {
        routeLineRef.current = L.polyline(
          [
            [providerLat!, providerLng!],
            [customerLat!, customerLng!],
          ],
          {
            color: '#1D4ED8',
            weight: 4,
            dashArray: '8 6',
            opacity: 0.85,
          }
        ).addTo(map);
      } else {
        routeLineRef.current.setLatLngs([
          [providerLat!, providerLng!],
          [customerLat!, customerLng!],
        ]);
      }

      const bounds = L.latLngBounds([
        [customerLat!, customerLng!],
        [providerLat!, providerLng!],
      ]);
      map.fitBounds(bounds, { padding: [38, 38], maxZoom: 15 });
    } else {
      if (proMarkerRef.current) {
        proMarkerRef.current.remove();
        proMarkerRef.current = null;
      }
      if (routeLineRef.current) {
        routeLineRef.current.remove();
        routeLineRef.current = null;
      }
      map.setView([customerLat!, customerLng!], 14);
    }
  }, [customerLat, customerLng, providerLat, providerLng, hasCustomerCoords, hasProviderCoords, providerName]);

  if (!hasCustomerCoords) {
    return null;
  }

  return (
    <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio
            className={`w-4 h-4 ${
              trackingActive && hasProviderCoords ? 'text-emerald-600 animate-pulse' : 'text-blue-700 dark:text-blue-400'
            }`}
          />
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              Live Arrival Tracking — {providerName}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {trackingActive && hasProviderCoords
                ? `Updated ${updatedAt ? new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'just now'}`
                : 'Waiting for the professional to start live GPS sharing'}
            </p>
          </div>
        </div>

        {computedEta !== undefined && computedDist !== undefined && (
          <div className="flex items-center gap-3 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
            <span className="inline-flex items-center gap-1 font-bold text-blue-700 dark:text-blue-400">
              <Clock className="w-3.5 h-3.5" />
              <span>ETA ~{computedEta} min</span>
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {computedDist} km away
            </span>
          </div>
        )}
      </div>

      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 h-56 bg-slate-100 dark:bg-slate-800">
        <div ref={mapElRef} className="w-full h-full" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
            <span>Your Doorstep</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-700 inline-block" />
            <span>Professional Live Pin</span>
          </span>
        </div>
        <span className="inline-flex items-center gap-1">
          <Navigation className="w-3 h-3 text-blue-600" />
          <span>Updates live while booking is active</span>
        </span>
      </div>
    </div>
  );
}
