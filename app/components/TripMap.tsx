import { type ComponentType, useMemo } from 'react';
import { Platform, Text, View } from 'react-native';
import { MAPBOX_TOKEN } from '@/lib/mapbox';
import { colors, radius, space, type } from '@/lib/theme';

// n : numéro affiché sur le repère (par défaut, rang dans la liste).
export interface MapPoint { key: string; lat: number; lng: number; label: string; n?: number }
// Trajet entre deux étapes, avec son moyen de transport (road trip).
export interface Leg { lat1: number; lng1: number; lat2: number; lng2: number; mode: string | null }

export const MODE_STYLE: Record<string, { emoji: string; label: string; color: string; dash: boolean }> = {
  plane: { emoji: '✈️', label: 'Avion', color: '#7C3AED', dash: true },
  car: { emoji: '🚗', label: 'Voiture', color: '#E0412F', dash: false },
  train: { emoji: '🚆', label: 'Train', color: '#0E7490', dash: false },
  bus: { emoji: '🚌', label: 'Bus', color: '#CA8A04', dash: false },
  boat: { emoji: '⛴️', label: 'Bateau', color: '#0369A1', dash: true },
  walk: { emoji: '🚶', label: 'À pied', color: '#15803D', dash: true },
};

// Cadre web : on n'utilise un iframe que sur le web (le site Netlify, aussi sur iPhone via Safari).
const Frame = 'iframe' as unknown as ComponentType<Record<string, unknown>>;

function buildHtml(points: MapPoint[], connect: boolean, legs: Leg[]): string {
  const data = JSON.stringify(points.map((p, i) => ({ n: p.n ?? i + 1, lat: p.lat, lng: p.lng, label: p.label })));
  const legData = JSON.stringify(legs.map((l) => ({
    a: [l.lng1, l.lat1], b: [l.lng2, l.lat2], mode: l.mode ?? 'car',
    style: MODE_STYLE[l.mode ?? 'car'] ?? MODE_STYLE.car,
    label: (MODE_STYLE[l.mode ?? 'car'] ?? MODE_STYLE.car).emoji + ' ' + (MODE_STYLE[l.mode ?? 'car'] ?? MODE_STYLE.car).label,
  })));
  return `<!doctype html><html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
<link href="https://api.mapbox.com/mapbox-gl-js/v2.15.0/mapbox-gl.css" rel="stylesheet" />
<style>html,body,#map{margin:0;height:100%;width:100%}
.pin{width:28px;height:28px;border-radius:14px;background:#E0412F;color:#fff;font:700 13px system-ui;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.25)}
.leg{font:600 12px system-ui;background:#fff;border-radius:8px;padding:2px 6px;box-shadow:0 1px 4px rgba(0,0,0,.2)}</style>
</head><body><div id="map"></div>
<script src="https://api.mapbox.com/mapbox-gl-js/v2.15.0/mapbox-gl.js"></script>
<script>
mapboxgl.accessToken = ${JSON.stringify(MAPBOX_TOKEN)};
var points = ${data};
var legs = ${legData};
var map = new mapboxgl.Map({ container: 'map', style: 'mapbox://styles/mapbox/streets-v12', center: [2.35, 48.85], zoom: 3 });
map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
map.on('load', function () {
  legs.forEach(function (l, i) {
    map.addSource('leg' + i, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [l.a, l.b] } } });
    map.addLayer({ id: 'leg' + i, type: 'line', source: 'leg' + i,
      paint: Object.assign({ 'line-color': l.style.color, 'line-width': 4 }, l.style.dash ? { 'line-dasharray': [1, 1.5] } : {}) });
    var el = document.createElement('div'); el.className = 'leg'; el.textContent = l.label;
    new mapboxgl.Marker({ element: el }).setLngLat([(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2]).addTo(map);
  });
  if (points.length === 0) return;
  var bounds = new mapboxgl.LngLatBounds();
  points.forEach(function (p) {
    bounds.extend([p.lng, p.lat]);
    var el = document.createElement('div'); el.className = 'pin'; el.textContent = p.n;
    new mapboxgl.Marker({ element: el }).setLngLat([p.lng, p.lat])
      .setPopup(new mapboxgl.Popup({ offset: 18 }).setText(p.label)).addTo(map);
  });
  ${connect && legs.length === 0 ? `if (points.length > 1) {
    map.addSource('route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: points.map(function (p) { return [p.lng, p.lat]; }) } } });
    map.addLayer({ id: 'route', type: 'line', source: 'route', paint: { 'line-color': '#E0412F', 'line-width': 3, 'line-dasharray': [1, 1.5] } });
  }` : ''}
  if (points.length === 1) map.flyTo({ center: [points[0].lng, points[0].lat], zoom: 12 });
  else if (points.length > 1) map.fitBounds(bounds, { padding: 48, maxZoom: 13, duration: 0 });
});
</script></body></html>`;
}

export function TripMap({ points, connect = false, legs = [], height = 300, emptyText }: {
  points: MapPoint[]; connect?: boolean; legs?: Leg[]; height?: number; emptyText: string;
}) {
  const html = useMemo(() => buildHtml(points, connect, legs), [points, connect, legs]);

  if (points.length === 0) {
    return (
      <View style={{ height, borderRadius: radius.lg, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center', padding: space.lg }}>
        <Text style={[type.small, { textAlign: 'center' }]}>{emptyText}</Text>
      </View>
    );
  }

  if (Platform.OS !== 'web') {
    return (
      <View style={{ height, borderRadius: radius.lg, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center', padding: space.lg }}>
        <Text style={[type.small, { textAlign: 'center' }]}>La carte s’affiche sur le site Triply pour l’instant.</Text>
      </View>
    );
  }

  return (
    <View style={{ height, borderRadius: radius.lg, overflow: 'hidden' }}>
      <Frame srcDoc={html} title="Carte du voyage" style={{ width: '100%', height: '100%', border: 0 }} />
    </View>
  );
}
