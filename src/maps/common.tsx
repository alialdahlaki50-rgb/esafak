import { Component, type ReactNode } from 'react';
import { AMB_STATUS } from '../lib/status';
import type { Ambulance, LatLng } from '../lib/types';

export interface MapViewProps {
  center?: LatLng;
  zoom?: number;
  onMapClick?: (p: LatLng) => void;
  children?: ReactNode;
  fit?: LatLng[];
  fitKey?: string;
  legend?: boolean;
}

export interface RouteInfo {
  path: LatLng[];
  durationSec: number;
  distanceKm: number;
  /** road = مسار طرق فعلي، estimate = تقدير بخط مستقيم */
  source: 'road' | 'estimate';
}

export const ambTone = (a: Ambulance) => (a.awaiting_ready ? 'a' : AMB_STATUS[a.status][1]);

export function MapLegend() {
  return (
    <div className="maplegend">
      <span className="chip c-g">متاحة</span> <span className="chip c-a">محجوزة/بانتظار</span>{' '}
      <span className="chip c-r">مشغولة</span> <span className="chip c-x">خارج الخدمة</span>
    </div>
  );
}

/** عطل في الخريطة لا يجب أن يوقف بقية الصفحة: الطلب يبقى ممكنًا من القائمة */
export class MapErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error('Map error', e); }
  render() {
    if (this.state.failed) {
      return (
        <div className="nomap">
          <b>تعذّر عرض الخريطة.</b>
          <p>يمكنك متابعة الطلب من القائمة الجانبية.</p>
          <button className="bo" onClick={() => this.setState({ failed: false })}>إعادة المحاولة</button>
        </div>
      );
    }
    return this.props.children;
  }
}
