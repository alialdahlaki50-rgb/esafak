import { useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { env } from '../../lib/env';
import type { LatLng } from '../../lib/types';

/** بحث عن عنوان أو مكان (Places API New) لنقل دبوس الموقع إليه */
export function PlaceSearch({ onPick }: { onPick: (p: LatLng, address: string) => void }) {
  const places = useMapsLibrary('places');
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onPick);
  cb.current = onPick;

  useEffect(() => {
    if (!places || !box.current) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const El = (places as any).PlaceAutocompleteElement;
    if (!El) return;
    const el = new El({ includedRegionCodes: ['iq'] });
    el.setAttribute('placeholder', 'ابحث عن حي أو شارع أو معلم');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    el.addEventListener('gmp-select', async (ev: any) => {
      try {
        const place = ev.placePrediction.toPlace();
        await place.fetchFields({ fields: ['location', 'formattedAddress', 'displayName'] });
        if (place.location) {
          cb.current(
            { lat: place.location.lat(), lng: place.location.lng() },
            place.formattedAddress || place.displayName || '',
          );
        }
      } catch { /* تجاهل */ }
    });
    box.current.replaceChildren(el);
    return () => el.remove();
  }, [places]);

  if (!env.googleMapsKey) return null;
  return <div ref={box} className="placesearch" />;
}

/** تحويل الإحداثيات إلى عنوان مقروء (Geocoding API) */
export function useReverseGeocode(p: LatLng | null): string {
  const lib = useMapsLibrary('geocoding');
  const [addr, setAddr] = useState('');
  const k = p ? `${p.lat.toFixed(4)},${p.lng.toFixed(4)}` : '';
  useEffect(() => {
    if (!p) { setAddr(''); return; }
    const fallback = `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
    setAddr(fallback);
    if (!lib) return;
    let alive = true;
    const t = setTimeout(() => {
      try {
        Promise.resolve(new lib.Geocoder().geocode({ location: p, language: 'ar' }))
          .then((r) => { if (alive && r?.results?.[0]) setAddr(r.results[0].formatted_address); })
          .catch(() => {});
      } catch { /* نبقي الإحداثيات */ }
    }, 400);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, lib]);
  return addr;
}
