import { Component, type ReactNode, useEffect } from 'react';
import {
  AdvancedMarker, APIProvider, Map, useMap, useApiLoadingStatus, APILoadingStatus,
} from '@vis.gl/react-google-maps';
import { env } from '../lib/env';
import { DEFAULT_CENTER } from '../lib/geo';
import type { Ambulance, Center, Hospital, LatLng } from '../lib/types';
import { AMB_STATUS } from '../lib/status';
import { AmbIcon, PinIcon } from '../components/icons';

/** يلف التطبيق بمزود Google Maps (مرة واحدة) */
export function MapsProvider({ children }: { children: ReactNode }) {
  if (!env.googleMapsKey) return <>{children}</>;
  return (
    <APIProvider apiKey={env.googleMapsKey} language="ar" region="IQ">
      {children}
    </APIProvider>
  );
}

interface Props {
  center?: LatLng;
  zoom?: number;
  onMapClick?: (p: LatLng) => void;
  children?: ReactNode;
  fit?: LatLng[];
  fitKey?: string;
  legend?: boolean;
}

export function MapView({ center, zoom = 14, onMapClick, children, fit, fitKey, legend = true }: Props) {
  if (!env.googleMapsKey) {
    return (
      <div className="nomap">
        <b>الخريطة غير مفعّلة بعد.</b>
        <p>أضف مفتاح Google Maps في المتغير <code dir="ltr">VITE_GOOGLE_MAPS_API_KEY</code> (راجع ملف README).</p>
      </div>
    );
  }
  return (
    <MapErrorBoundary>
    <div className="mapbox">
      <MapStatus />
      <Map
        defaultCenter={center ?? DEFAULT_CENTER}
        defaultZoom={zoom}
        mapId={env.googleMapId}
        gestureHandling="greedy"
        clickableIcons={false}
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={false}
        onClick={(e) => {
          const ll = e.detail.latLng;
          if (ll && onMapClick) onMapClick({ lat: ll.lat, lng: ll.lng });
        }}
        style={{ position: 'absolute', inset: 0 }}
      >
        {children}
      </Map>
      {fit && <FitBounds points={fit} fitKey={fitKey ?? JSON.stringify(fit)} />}
      {legend && (
        <div className="maplegend">
          <span className="chip c-g">متاحة</span> <span className="chip c-a">محجوزة/بانتظار</span>{' '}
          <span className="chip c-r">مشغولة</span> <span className="chip c-x">خارج الخدمة</span>
        </div>
      )}
    </div>
    </MapErrorBoundary>
  );
}

/** عطل في الخريطة (مفتاح خاطئ مثلاً) لا يجب أن يوقف بقية الصفحة: الطلب يبقى ممكنًا */
class MapErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error('Map error', e); }
  render() {
    if (this.state.failed) {
      return (
        <div className="nomap">
          <b>تعذّر عرض الخريطة.</b>
          <p>يمكنك متابعة الطلب من القائمة الجانبية. تحقق من مفتاح Google Maps وتفعيل الخدمات المطلوبة.</p>
          <button className="bo" onClick={() => this.setState({ failed: false })}>إعادة المحاولة</button>
        </div>
      );
    }
    return this.props.children;
  }
}

function MapStatus() {
  const st = useApiLoadingStatus();
  if (st === APILoadingStatus.FAILED || st === APILoadingStatus.AUTH_FAILURE) {
    return <div className="maperr">تعذّر تحميل خرائط Google. تحقق من المفتاح والقيود المضافة عليه في Google Cloud.</div>;
  }
  return null;
}

function FitBounds({ points, fitKey }: { points: LatLng[]; fitKey: string }) {
  const map = useMap();
  useEffect(() => {
    if (!map || !points.length) return;
    if (points.length === 1) { map.panTo(points[0]); return; }
    const b = new google.maps.LatLngBounds();
    points.forEach((p) => b.extend(p));
    map.fitBounds(b, 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey]);
  return null;
}

export const ambTone = (a: Ambulance) => (a.awaiting_ready ? 'a' : AMB_STATUS[a.status][1]);

export function AmbulanceMarker({ a, selected, onClick, centerName }: {
  a: Ambulance; selected?: boolean; onClick?: () => void; centerName?: string;
}) {
  return (
    <AdvancedMarker
      position={{ lat: a.lat, lng: a.lng }}
      onClick={onClick}
      clickable={!!onClick}
      zIndex={selected ? 1000 : 500}
      title={`${a.code} – ${AMB_STATUS[a.status][0]}${centerName ? ' – ' + centerName : ''}`}
    >
      <div className={`am st-${ambTone(a)}${selected ? ' sel' : ''}`}>
        <AmbIcon />
        <b><span>{a.code}</span></b>
      </div>
    </AdvancedMarker>
  );
}

export function PatientMarker({ p, draggable, onMove }: { p: LatLng; draggable?: boolean; onMove?: (p: LatLng) => void }) {
  return (
    <AdvancedMarker
      position={p}
      draggable={draggable}
      zIndex={2000}
      title="موقع المريض"
      onDragEnd={(e) => {
        const ll = e.latLng;
        if (ll && onMove) onMove({ lat: ll.lat(), lng: ll.lng() });
      }}
    >
      <div className="pin"><PinIcon /></div>
    </AdvancedMarker>
  );
}

export function PlaceMarkers({ centers, hospitals }: { centers: Center[]; hospitals: Hospital[] }) {
  return (
    <>
      {centers.map((c) => (
        <AdvancedMarker key={c.id} position={c} title={c.name} zIndex={10}>
          <div className="poi">م</div>
        </AdvancedMarker>
      ))}
      {hospitals.map((h) => (
        <AdvancedMarker key={h.id} position={h} title={h.name} zIndex={10}>
          <div className="poi h">H</div>
        </AdvancedMarker>
      ))}
    </>
  );
}
