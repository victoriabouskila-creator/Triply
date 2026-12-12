import { WEB_URL } from '../lib/links';
import { type ComponentType, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { googleConfig } from '@/lib/google';
import { MAPBOX_TOKEN } from '@/lib/mapbox';
import { colors, radius, space, type } from '@/lib/theme';

// n : numéro affiché sur le repère (par défaut, rang dans la liste).
export interface MapPoint { key: string; lat: number; lng: number; label: string; n?: number }
// Trajet entre deux étapes, avec son moyen de transport (road trip).
export interface Leg { lat1: number; lng1: number; lat2: number; lng2: number; mode: string | null; modes?: string[] }
// Étiquette du trajet : « ✈️ Avion » ou « ✈️ + ⛴️ » quand il y a plusieurs transports.
const legLabel = (l: Leg) => (l.modes && l.modes.length > 1
  ? l.modes.map((m) => (MODE_STYLE[m] ?? MODE_STYLE.car).emoji).join(' + ')
  : `${(MODE_STYLE[l.mode ?? 'car'] ?? MODE_STYLE.car).emoji} ${(MODE_STYLE[l.mode ?? 'car'] ?? MODE_STYLE.car).label}`);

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

// Carte Google (obligatoire pour afficher des lieux Google). Clé « carte » restreinte aux sites FriendTrip.
function buildGoogleHtml(points: MapPoint[], connect: boolean, legs: Leg[], key: string): string {
  const data = JSON.stringify(points.map((p, i) => ({ n: String(p.n ?? i + 1), lat: p.lat, lng: p.lng, label: p.label })));
  const legData = JSON.stringify(legs.map((l) => {
    const st = MODE_STYLE[l.mode ?? 'car'] ?? MODE_STYLE.car;
    return { a: { lat: l.lat1, lng: l.lng1 }, b: { lat: l.lat2, lng: l.lng2 }, color: st.color, dash: st.dash, label: legLabel(l) };
  }));
  return `<!doctype html><html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
<style>html,body,#map{margin:0;height:100%;width:100%}</style>
</head><body><div id="map"></div>
<script>
// Si Google refuse la carte (clé, adresse du site, facturation…), on prévient l'appli qui affiche la carte de secours.
function triplyFail(reason) {
  var msg = JSON.stringify({ triplyMap: 'fail', reason: reason || 'inconnue' });
  try { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(msg); else parent.postMessage(msg, '*'); } catch (e) {}
}
window.gm_authFailure = function () { triplyFail('authentification'); };
var origError = console.error;
console.error = function () {
  var t = Array.prototype.join.call(arguments, ' ');
  var m = t.match(/([A-Za-z]+MapError)/);
  if (m) triplyFail(m[1]);
  origError.apply(console, arguments);
};
var points = ${data};
var legs = ${legData};
function init() {
  var map = new google.maps.Map(document.getElementById('map'), {
    center: { lat: 48.85, lng: 2.35 }, zoom: 3, streetViewControl: false, mapTypeControl: false, fullscreenControl: false, clickableIcons: false,
  });
  var info = new google.maps.InfoWindow();
  var bounds = new google.maps.LatLngBounds();
  legs.forEach(function (l) {
    var line = { path: [l.a, l.b], strokeColor: l.color, strokeWeight: 4, map: map };
    if (l.dash) { line.strokeOpacity = 0; line.icons = [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: l.color, scale: 3 }, offset: '0', repeat: '14px' }]; }
    new google.maps.Polyline(line);
    new google.maps.Marker({ position: { lat: (l.a.lat + l.b.lat) / 2, lng: (l.a.lng + l.b.lng) / 2 }, map: map,
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 0 }, label: { text: l.label, fontSize: '12px', fontWeight: '600' } });
  });
  points.forEach(function (p) {
    bounds.extend(p);
    var m = new google.maps.Marker({ position: { lat: p.lat, lng: p.lng }, map: map,
      label: { text: p.n, color: '#fff', fontWeight: '700' },
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 13, fillColor: '#E0412F', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } });
    m.addListener('click', function () { info.setContent(p.label.replace(/[<>&]/g, '')); info.open({ map: map, anchor: m }); });
  });
  ${connect && legs.length === 0 ? `if (points.length > 1) new google.maps.Polyline({ path: points, strokeColor: '#E0412F', strokeOpacity: 0, map: map,
    icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#E0412F', scale: 3 }, offset: '0', repeat: '14px' }] });` : ''}
  if (points.length === 1) { map.setCenter(points[0]); map.setZoom(13); }
  else if (points.length > 1) map.fitBounds(bounds, 48);
}
</script>
<script async onerror="triplyFail('chargement')" src="https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&language=fr&callback=init"></script>
</body></html>`;
}

function buildHtml(points: MapPoint[], connect: boolean, legs: Leg[]): string {
  const data = JSON.stringify(points.map((p, i) => ({ n: p.n ?? i + 1, lat: p.lat, lng: p.lng, label: p.label })));
  const legData = JSON.stringify(legs.map((l) => ({
    a: [l.lng1, l.lat1], b: [l.lng2, l.lat2], mode: l.mode ?? 'car',
    style: MODE_STYLE[l.mode ?? 'car'] ?? MODE_STYLE.car,
    label: legLabel(l),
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

// ---------- Web : carte Google posée directement dans la page ----------
// (Dans un cadre « srcdoc », Google voit l'adresse « about:srcdoc » et refuse la clé restreinte aux sites FriendTrip.)
/* eslint-disable @typescript-eslint/no-explicit-any */
let gmLoad: Promise<any> | null = null;
const gmFailListeners = new Set<(reason: string) => void>();
function loadGoogleMaps(key: string): Promise<any> {
  const w = window as any;
  if (w.google?.maps?.Map) return Promise.resolve(w.google);
  if (!gmLoad) {
    gmLoad = new Promise((resolve, reject) => {
      w.gm_authFailure = () => gmFailListeners.forEach((f) => f('authentification'));
      w.__triplyGmReady = () => resolve(w.google);
      const sc = document.createElement('script');
      sc.async = true;
      sc.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&language=fr&callback=__triplyGmReady`;
      sc.onerror = () => { gmLoad = null; reject(new Error('chargement')); };
      document.head.appendChild(sc);
    });
  }
  return gmLoad;
}

function drawGoogle(google: any, el: HTMLElement, points: MapPoint[], connect: boolean, legs: Leg[]) {
  const map = new google.maps.Map(el, { center: { lat: 48.85, lng: 2.35 }, zoom: 3, streetViewControl: false, mapTypeControl: false, fullscreenControl: false, clickableIcons: false });
  const info = new google.maps.InfoWindow();
  const bounds = new google.maps.LatLngBounds();
  legs.forEach((l) => {
    const st = MODE_STYLE[l.mode ?? 'car'] ?? MODE_STYLE.car;
    const a = { lat: l.lat1, lng: l.lng1 }; const b = { lat: l.lat2, lng: l.lng2 };
    const line: Record<string, unknown> = { path: [a, b], strokeColor: st.color, strokeWeight: 4, map };
    if (st.dash) { line.strokeOpacity = 0; line.icons = [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: st.color, scale: 3 }, offset: '0', repeat: '14px' }]; }
    new google.maps.Polyline(line);
    new google.maps.Marker({ position: { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 }, map,
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 0 }, label: { text: legLabel(l), fontSize: '12px', fontWeight: '600' } });
  });
  points.forEach((p, i) => {
    const pos = { lat: p.lat, lng: p.lng };
    bounds.extend(pos);
    const m = new google.maps.Marker({ position: pos, map, label: { text: String(p.n ?? i + 1), color: '#fff', fontWeight: '700' },
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 13, fillColor: '#E0412F', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } });
    m.addListener('click', () => { info.setContent(String(p.label).replace(/[<>&]/g, '')); info.open({ map, anchor: m }); });
  });
  if (connect && legs.length === 0 && points.length > 1) {
    new google.maps.Polyline({ path: points.map((p) => ({ lat: p.lat, lng: p.lng })), strokeColor: '#E0412F', strokeOpacity: 0, map,
      icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#E0412F', scale: 3 }, offset: '0', repeat: '14px' }] });
  }
  if (points.length === 1) { map.setCenter({ lat: points[0].lat, lng: points[0].lng }); map.setZoom(13); }
  else if (points.length > 1) map.fitBounds(bounds, 48);
}

function GoogleWebMap({ mapKey, points, connect, legs, onFail }: { mapKey: string; points: MapPoint[]; connect: boolean; legs: Leg[]; onFail: (r: string) => void }) {
  const ref = useRef<unknown>(null);
  useEffect(() => {
    let alive = true;
    gmFailListeners.add(onFail);
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      const m = args.map(String).join(' ').match(/([A-Za-z]+MapError)/);
      if (m) onFail(m[1]);
      origError(...args);
    };
    loadGoogleMaps(mapKey).then((g) => {
      const el = ref.current as unknown as HTMLElement | null;
      if (alive && el) drawGoogle(g, el, points, connect, legs);
    }).catch(() => onFail('chargement'));
    return () => { alive = false; gmFailListeners.delete(onFail); console.error = origError; };
  }, [mapKey, points, connect, legs]);
  return <View ref={ref as never} style={{ width: '100%', height: '100%' }} accessibilityLabel="Carte du voyage" />;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// Une fois Google refusé dans cette session, on ne réessaie plus (carte de secours directement).
let googleFailed: string | null = null;

export function TripMap({ points, connect = false, legs = [], height = 300, emptyText }: {
  points: MapPoint[]; connect?: boolean; legs?: Leg[]; height?: number; emptyText: string;
}) {
  // Google si configuré (clé de carte présente), sinon Mapbox.
  const [g, setG] = useState<{ ready: boolean; key: string | null }>({ ready: false, key: null });
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => { googleConfig().then((c) => setG({ ready: true, key: c.configured && !googleFailed ? c.mapKey : null })); }, []);
  const fail = (reason: string) => {
    if (googleFailed && reason === 'authentification') return; // garder la raison précise déjà reçue
    console.warn('Carte Google refusée :', reason);
    googleFailed = reason;
    setFailed(reason); setG((x) => ({ ...x, key: null }));
  };
  const onFail = (raw: unknown) => {
    try {
      const m = typeof raw === 'string' ? JSON.parse(raw) : null;
      if (m?.triplyMap !== 'fail') return;
      console.warn('Carte Google refusée :', m.reason);
      googleFailed = String(m.reason);
      setFailed(googleFailed); setG((x) => ({ ...x, key: null }));
    } catch { /* message étranger */ }
  };
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const h = (e: MessageEvent) => onFail(e.data);
    window.addEventListener('message', h);
    return () => window.removeEventListener('message', h);
  }, []);
  const html = useMemo(() => (g.key ? buildGoogleHtml(points, connect, legs, g.key) : buildHtml(points, connect, legs)), [points, connect, legs, g.key]);

  if (points.length === 0) {
    return (
      <View style={{ height, borderRadius: radius.lg, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center', padding: space.lg }}>
        <Text style={[type.small, { textAlign: 'center' }]}>{emptyText}</Text>
      </View>
    );
  }

  if (!g.ready) return <View style={{ height, borderRadius: radius.lg, backgroundColor: colors.chip }} />;

  if (Platform.OS !== 'web') {
    // iPhone / Android : même carte, dans une vue web. L'adresse de base correspond au site FriendTrip (clé restreinte).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { WebView } = require('react-native-webview') as typeof import('react-native-webview');
    return (
      <View style={{ height, borderRadius: radius.lg, overflow: 'hidden' }}>
        <WebView originWhitelist={['*']} source={{ html, baseUrl: `${WEB_URL}/` }}
          style={{ flex: 1 }} scrollEnabled={false} accessibilityLabel="Carte du voyage" onMessage={(e) => onFail(e.nativeEvent.data)} />
      </View>
    );
  }

  return (
    <View style={{ height, borderRadius: radius.lg, overflow: 'hidden' }}>
      {g.key ? <GoogleWebMap mapKey={g.key} points={points} connect={connect} legs={legs} onFail={fail} />
        : <Frame srcDoc={html} title="Carte du voyage" style={{ width: '100%', height: '100%', border: 0 }} />}
      {failed ? (
        <Text style={{ position: 'absolute', left: 8, bottom: 8, right: 8, fontSize: 11, color: colors.muted, backgroundColor: 'rgba(255,255,255,.85)', borderRadius: 6, padding: 4 }}>
          Carte Google indisponible ({failed}) : carte de secours affichée.
        </Text>
      ) : null}
    </View>
  );
}
