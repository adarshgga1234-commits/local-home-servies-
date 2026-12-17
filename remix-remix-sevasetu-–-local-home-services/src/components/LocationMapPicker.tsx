import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Compass, Loader2, MapPin, Navigation, Search, ShieldAlert } from 'lucide-react';
import { getCityCoordinates } from '../data/indianCities';
import {
  reverseGeocodeCoordinates,
  searchIndianAddresses,
  type GeoSearchSuggestion,
} from '../utils/location';

export interface MapPickedLocation {
  lat: number;
  lng: number;
  state?: string;
  city?: string;
  pincode?: string;
  area?: string;
  street?: string;
  displayName?: string;
}

interface LocationMapPickerProps {
  lat?: number;
  lng?: number;
  city?: string;
  state?: string;
  onLocationPicked: (loc: MapPickedLocation) => void;
  heightClass?: string;
  showSearch?: boolean;
}

function createPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'sc-custom-map-pin',
    html: `<div style="width:32px;height:40px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 3px 6px rgba(15,23,42,0.35));">
      <svg width="32" height="40" viewBox="0 0 32 40" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M16 0C7.163 0 0 7.163 0 16C0 27.25 16 40 16 40C16 40 32 27.25 32 16C32 7.163 24.837 0 16 0Z" fill="#1D4ED8"/>
        <circle cx="16" cy="15.5" r="6.5" fill="white"/>
      </svg>
    </div>`,
    iconSize: [32, 40],
    iconAnchor: [16, 40],
  });
}

export function LocationMapPicker({
  lat,
  lng,
  city,
  state,
  onLocationPicked,
  heightClass = 'h-60',
  showSearch = true,
}: LocationMapPickerProps) {
  const defaultCenter = getCityCoordinates(city || 'Delhi', state);
  const currentLat = typeof lat === 'number' && Number.isFinite(lat) ? lat : defaultCenter.lat;
  const currentLng = typeof lng === 'number' && Number.isFinite(lng) ? lng : defaultCenter.lng;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onPickRef = useRef(onLocationPicked);
  onPickRef.current = onLocationPicked;

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<GeoSearchSuggestion[]>([]);
  const [locating, setLocating] = useState(false);
  const [reversing, setReversing] = useState(false);
  const [permissionNotice, setPermissionNotice] = useState<string>('');
  const [showConsentPrompt, setShowConsentPrompt] = useState(false);
  const [resolvedCaption, setResolvedCaption] = useState<string>('');

  const handleReverse = async (nextLat: number, nextLng: number) => {
    setReversing(true);
    const info = await reverseGeocodeCoordinates(nextLat, nextLng);
    setReversing(false);
    setResolvedCaption(
      [info.area, info.city, info.state, info.pincode].filter(Boolean).join(', ')
    );
    onPickRef.current({
      lat: Number(nextLat.toFixed(6)),
      lng: Number(nextLng.toFixed(6)),
      state: info.state,
      city: info.city,
      pincode: info.pincode,
      area: info.area,
      street: info.street,
      displayName: info.displayName,
    });
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [currentLat, currentLng],
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([currentLat, currentLng], {
      draggable: true,
      icon: createPinIcon(),
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      void handleReverse(pos.lat, pos.lng);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      void handleReverse(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep marker/map synced when parent coordinates change via State/City/Saved Address selection
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;
    const pos = marker.getLatLng();
    if (Math.abs(pos.lat - currentLat) > 0.0005 || Math.abs(pos.lng - currentLng) > 0.0005) {
      marker.setLatLng([currentLat, currentLng]);
      map.setView([currentLat, currentLng], 13, { animate: true });
    }
  }, [currentLat, currentLng]);

  // Debounced address autocomplete search
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      const list = await searchIndianAddresses(q);
      setSearching(false);
      setSuggestions(list);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const requestCurrentLocation = () => {
    setShowConsentPrompt(false);
    setPermissionNotice('');
    if (!('geolocation' in navigator)) {
      setPermissionNotice(
        'Geolocation is not supported in this browser. Drag the map pin or enter your address manually below.'
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const { latitude, longitude } = pos.coords;
        if (mapRef.current && markerRef.current) {
          markerRef.current.setLatLng([latitude, longitude]);
          mapRef.current.setView([latitude, longitude], 15, { animate: true });
        }
        void handleReverse(latitude, longitude);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setPermissionNotice(
            'Location permission was denied. You can enable it in your browser settings anytime, or simply search and drag the pin on the map.'
          );
        } else {
          setPermissionNotice(
            'Could not pinpoint your GPS signal right now. Please select your locality via search or move the map pin manually.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 }
    );
  };

  const handleSelectSuggestion = (item: GeoSearchSuggestion) => {
    setSuggestions([]);
    setSearchQuery(item.label);
    setResolvedCaption(`${item.area || item.city}, ${item.state}${item.pincode ? ` - ${item.pincode}` : ''}`);
    if (mapRef.current && markerRef.current) {
      markerRef.current.setLatLng([item.lat, item.lng]);
      mapRef.current.setView([item.lat, item.lng], 15, { animate: true });
    }
    onPickRef.current({
      lat: Number(item.lat.toFixed(6)),
      lng: Number(item.lng.toFixed(6)),
      state: item.state,
      city: item.city,
      pincode: item.pincode,
      area: item.area,
      displayName: item.label,
    });
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
        {showSearch ? (
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search street, sector, landmark on map..."
              aria-label="Search address on map"
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:border-blue-600"
            />
            {searching && (
              <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
            )}

            {suggestions.length > 0 && (
              <ul className="absolute left-0 right-0 mt-1 z-[500] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {suggestions.map((item, idx) => (
                  <li key={`${item.lat}-${item.lng}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => handleSelectSuggestion(item)}
                      className="w-full px-3 py-2.5 text-left text-xs hover:bg-blue-50 dark:hover:bg-slate-800 flex items-start gap-2"
                    >
                      <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white line-clamp-1">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {[item.city, item.state, item.pincode].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div />
        )}

        <button
          type="button"
          onClick={() => setShowConsentPrompt(true)}
          disabled={locating}
          className="px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Navigation className="w-3.5 h-3.5" />
          )}
          <span>{locating ? 'Locating...' : 'Use my current location'}</span>
        </button>
      </div>

      {showConsentPrompt && (
        <div className="p-3 rounded-xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-start gap-2 text-slate-700 dark:text-slate-200">
            <Compass className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <p>
              Allow Service Company to access your device GPS once to auto-fill your State, City, Pincode, and service pin?
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowConsentPrompt(false)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={requestCurrentLocation}
              className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold"
            >
              Allow &amp; Detect
            </button>
          </div>
        </div>
      )}

      {permissionNotice && (
        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{permissionNotice}</span>
        </div>
      )}

      <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
        <div ref={containerRef} className={`w-full ${heightClass} bg-slate-100 dark:bg-slate-800`} />
        {reversing && (
          <div className="absolute bottom-2.5 left-2.5 z-[400] px-2.5 py-1 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shadow">
            <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
            <span>Detecting address from pin...</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span>
          Drag the blue pin or tap anywhere on the map to adjust your exact doorstep location.
        </span>
        <span className="font-mono">
          {currentLat.toFixed(5)}, {currentLng.toFixed(5)}
        </span>
      </div>
      {resolvedCaption && (
        <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
          Map pin matched: {resolvedCaption}
        </p>
      )}
    </div>
  );
}
