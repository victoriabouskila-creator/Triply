// Notifications sur le téléphone (version web installée sur l'écran d'accueil).
// Sur iPhone : il faut iOS 16.4 ou plus ET avoir ouvert FriendTrip depuis son icône.
import { Platform } from 'react-native';
import { SUPABASE_URL } from './publicConfig';
import { supabase } from './supabase';

export type PushState = 'unsupported' | 'needs-install' | 'default' | 'granted' | 'denied';

const BASE_PATH = process.env.EXPO_PUBLIC_BASE_PATH ?? '';

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

export function pushState(): PushState {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'unsupported';
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return ios && !isStandalone() ? 'needs-install' : 'unsupported';
  }
  return Notification.permission as PushState;
}

function keyBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` });
}

/** Enregistre (ou rafraîchit) l'abonnement de cet appareil pour la personne connectée. */
async function saveSubscription(reg: ServiceWorkerRegistration) {
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const r = await fetch(`${SUPABASE_URL}/functions/v1/push`);
    const { publicKey } = await r.json();
    if (!publicKey) throw new Error('clé indisponible');
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  }
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const { error } = await supabase.rpc('save_push_subscription', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  if (error) throw error;
}

/** À appeler sur un toucher (obligatoire sur iPhone) : demande l'autorisation puis abonne l'appareil. */
export async function enablePush(): Promise<PushState> {
  if (pushState() === 'unsupported' || pushState() === 'needs-install') return pushState();
  const reg = await registration();
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm as PushState;
  await saveSubscription(reg);
  return 'granted';
}

/** Au lancement : si la personne a déjà accepté, on s'assure que l'abonnement est bien à son nom. */
export async function syncPush() {
  try {
    if (pushState() !== 'granted') return;
    await saveSubscription(await registration());
  } catch {
    // pas grave : on réessaiera au prochain lancement
  }
}

/** À la déconnexion : retire l'abonnement de cet appareil, sinon le téléphone reçoit encore les notifications de l'ancien compte. */
export async function unsubscribePush() {
  try {
    if (pushState() !== 'granted') return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  } catch {
    // pas grave : l'abonnement sera ignoré si le compte n'existe plus
  }
}
