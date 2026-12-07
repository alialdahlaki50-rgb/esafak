import { useEffect, useMemo } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AttributionControl, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { DEFAULT_CENTER } from '../../lib/geo';
import { AMB_STATUS } from '../../lib/status';
import { env } from '../../lib/env';
import type { Ambulance, Center, Hospital, LatLng } from '../../lib/types';
import { AmbIcon, PinIcon } from '../../components/icons';
import { ambTone, MapErrorBoundary, MapLegend, type MapViewProps } from '../common';

const html = (el: React.ReactElement) => renderToStaticMarkup(el);

/** خريطة OpenStreetMap المجانية (Leaflet) */
export function MapView({ center, zoom = 14, onMapClick, children, fit, fitKey, legend = true }: MapViewProps) {
  return (
    <MapErrorBoundary>
      <div className="mapbox">
        <MapContainer
          center={center ?? DEFAULT_CENTER}
          zoom={zoom}
          zoomControl
          attributionControl={false}
          style={{ position: 'absolute', inset: 0 }}
        >
          <AttributionControl prefix="Leaflet" />
          <TileLayer url={env.tileUrl} attribution={env.tileAttribution} maxZoom={19} />
          <ClickHandler onMapClick={onMapClick} />
          <Resize />
          {fit && <FitBounds points={fit} fitKey={fitKey ?? JSON.stringify(fit)} />}
          {children}
        </MapContainer>
        {legend && <MapLegend />}
      </div>
    </MapErrorBoundary>
  );
}

function ClickHandler({ onMapClick }: { onMapClick?: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onMapClick?.({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function Resize() {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 80);
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => { clearTimeout(t); ro.disconnect(); };
  }, [map]);
  return null;
}

function FitBounds({ points, fitKey }: { points: LatLng[]; fitKey: string }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) { map.setView(points[0], Math.max(map.getZoom(), 15)); return; }
    map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [60, 60], maxZoom: 16 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey]);
  return null;
}

export function AmbulanceMarker({ a, selected, onClick, centerName }: {
  a: Ambulance; selected?: boolean; onClick?: () => void; centerName?: string;
}) {
  const tone = ambTone(a);
  const icon = useMemo(() => L.divIcon({
    className: '',
    html: html(<div className={`am st-${tone}${selected ? ' sel' : ''}`}><AmbIcon /><b><span>{a.code}</span></b></div>),
    iconSize: [56, 40], iconAnchor: [28, 20],
  }), [a.code, tone, selected]);
  return (
    <Marker position={[a.lat, a.lng]} icon={icon} zIndexOffset={selected ? 1000 : 500}
      eventHandlers={onClick ? { click: onClick } : undefined}>
      <Tooltip>{a.code} – {AMB_STATUS[a.status][0]}{centerName ? ' – ' + centerName : ''}</Tooltip>
    </Marker>
  );
}

const pinIcon = L.divIcon({ className: '', html: html(<div className="pin"><PinIcon /></div>), iconSize: [30, 42], iconAnchor: [15, 41] });

export function PatientMarker({ p, draggable, onMove }: { p: LatLng; draggable?: boolean; onMove?: (p: LatLng) => void }) {
  return (
    <Marker position={[p.lat, p.lng]} icon={pinIcon} draggable={draggable} zIndexOffset={2000}
      eventHandlers={{ dragend: (e) => { const ll = (e.target as L.Marker).getLatLng(); onMove?.({ lat: ll.lat, lng: ll.lng }); } }}>
      <Tooltip>موقع المريض</Tooltip>
    </Marker>
  );
}

const centerIcon = L.divIcon({ className: '', html: '<div class="poi">م</div>', iconSize: [26, 26] });
const hospIcon = L.divIcon({ className: '', html: '<div class="poi h">H</div>', iconSize: [26, 26] });

export function PlaceMarkers({ centers, hospitals }: { centers: Center[]; hospitals: Hospital[] }) {
  return (
    <>
      {centers.map((c) => <Marker key={c.id} position={[c.lat, c.lng]} icon={centerIcon} zIndexOffset={-100}><Tooltip>{c.name}</Tooltip></Marker>)}
      {hospitals.map((h) => <Marker key={h.id} position={[h.lat, h.lng]} icon={hospIcon} zIndexOffset={-100}><Tooltip>{h.name}</Tooltip></Marker>)}
    </>
  );
}

export function RouteLine({ path, color = '#0a7a4a', dashed }: { path?: LatLng[] | null; color?: string; dashed?: boolean }) {
  if (!path || path.length < 2) return null;
  return <Polyline positions={path.map((p) => [p.lat, p.lng] as [number, number])} pathOptions={{ color, weight: 5, opacity: 0.85, dashArray: dashed ? '8 8' : undefined }} interactive={false} />;
}
