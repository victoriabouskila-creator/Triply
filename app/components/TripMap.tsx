import { type ComponentType, useMemo } from 'react';
import { Platform, Text, View } from 'react-native';
import { MAPBOX_TOKEN } from '@/lib/mapbox';
import { colors, radius, space, type } from '@/lib/theme';

export interface MapPoint { key: string; lat: number; lng: number; label: string }

// Cadre web : on n'utilise un iframe que sur le web (le site Netlify, aussi sur iPhone via Safari).
const Frame = 'iframe' as unknown as ComponentType<Record<string, unknown>>;

function buildHtml(points: MapPoint[], connect: boolean): string {
  const data = JSON.stringify(points.map((p, i) => ({ n: i + 1, lat: p.lat, lng: p.lng, label: p.label })));
  return `<!doctype html><html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
<link href="https://api.mapbox.com/mapbox-gl-js/v2.15.0/mapbox-gl.css" rel="stylesheet" />
<style>html,body,#map{margin:0;height:100%;width:100%}
.pin{width:28px;height:28px;border-radius:14px;background:#E0412F;color:#fff;font:700 13px system-ui;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.25)}</style>
</head><body><div id="map"></div>
<script src="https://api.mapbox.com/mapbox-gl-js/v2.15.0/mapbox-gl.js"></script>
<script>
mapboxgl.accessToken = ${JSON.stringify(MAPBOX_TOKEN)};
var points = ${data};
var map = new mapboxgl.Map({ container: 'map', style: 'mapbox://styles/mapbox/streets-v12', center: [2.35, 48.85], zoom: 3 });
map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
map.on('load', function () {
  if (points.length === 0) return;
  var bounds = new mapboxgl.LngLatBounds();
  points.forEach(function (p) {
    bounds.extend([p.lng, p.lat]);
    var el = document.createElement('div'); el.className = 'pin'; el.textContent = p.n;
    new mapboxgl.Marker({ element: el }).setLngLat([p.lng, p.lat])
      .setPopup(new mapboxgl.Popup({ offset: 18 }).setText(p.label)).addTo(map);
  });
  ${connect ? `if (points.length > 1) {
    map.addSource('route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: points.map(function (p) { return [p.lng, p.lat]; }) } } });
    map.addLayer({ id: 'route', type: 'line', source: 'route', paint: { 'line-color': '#E0412F', 'line-width': 3, 'line-dasharray': [1, 1.5] } });
  }` : ''}
  if (points.length === 1) map.flyTo({ center: [points[0].lng, points[0].lat], zoom: 12 });
  else map.fitBounds(bounds, { padding: 48, maxZoom: 13, duration: 0 });
});
</script></body></html>`;
}

export function TripMap({ points, connect = false, height = 300, emptyText }: {
  points: MapPoint[]; connect?: boolean; height?: number; emptyText: string;
}) {
  const html = useMemo(() => buildHtml(points, connect), [points, connect]);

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
