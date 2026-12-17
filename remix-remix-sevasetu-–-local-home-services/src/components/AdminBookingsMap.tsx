import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { Booking } from '../types';

interface AdminBookingsMapProps {
  bookings: Booking[];
}

const STATUS_COLOR: Record<Booking['status'], string> = {
  Pending: '#D97706',
  Accepted: '#1D4ED8',
  Completed: '#059669',
  Cancelled: '#64748B',
  Rejected: '#DC2626',
};

export function AdminBookingsMap({ bookings }: AdminBookingsMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [22.9734, 78.6569],
      zoom: 5,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const timer = window.setTimeout(() => map.invalidateSize(), 150);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const coords: Array<[number, number]> = [];

    for (const b of bookings) {
      if (typeof b.customerLat !== 'number' || typeof b.customerLng !== 'number') continue;
      coords.push([b.customerLat, b.customerLng]);
      const color = STATUS_COLOR[b.status] || '#1D4ED8';
      const icon = L.divIcon({
        className: 'sc-admin-booking-pin',
        html: `<div style="width:16px;height:16px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.35);"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      L.marker([b.customerLat, b.customerLng], { icon })
        .bindPopup(
          `<div style="min-width:190px;font-size:12px;">
            <strong>${b.bookingCode}</strong> · ${b.status}<br/>
            <div><b>${b.serviceTitle}</b> (₹${b.price})</div>
            <div>Customer: ${b.customerName}</div>
            <div>Professional: ${b.providerName}</div>
            <div>${[b.city, b.state, b.pincode].filter(Boolean).join(', ')}</div>
          </div>`
        )
        .addTo(layer);
    }

    if (coords.length === 1) {
      map.setView(coords[0], 12);
    } else if (coords.length > 1) {
      map.fitBounds(L.latLngBounds(coords), { padding: [36, 36], maxZoom: 12 });
    } else {
      map.setView([22.9734, 78.6569], 5);
    }
  }, [bookings]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <span>Showing {bookings.filter((b) => typeof b.customerLat === 'number').length} geolocated bookings across India</span>
        <div className="flex flex-wrap items-center gap-3">
          {(['Accepted', 'Pending', 'Completed', 'Cancelled'] as const).map((st) => (
            <span key={st} className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: STATUS_COLOR[st] }} />
              <span>{st}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 h-[420px] bg-slate-100 dark:bg-slate-800">
        <div ref={containerRef} className="w-full h-full" />
      </div>
    </div>
  );
}
