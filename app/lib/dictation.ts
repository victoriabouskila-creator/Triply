import { useRef, useState } from 'react';
import { Platform } from 'react-native';

// Dictée vocale « maison » (bouton Dicter) sur le web : Chrome, Safari, iPhone compris.
// Le texte apparaît PENDANT qu'on parle (résultats provisoires), puis se fixe.
// Sur iPhone, Safari gère mal l'écoute continue (phrases répétées) : on écoute phrase par phrase
// et on relance l'écoute automatiquement tant que la personne n'a pas touché « Arrêter ».
export function useDictation(getText: () => string, setText: (v: string) => void) {
  const rec = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const wanted = useRef(false);
  const [listening, setListening] = useState(false);
  const [denied, setDenied] = useState(false);
  const ios = Platform.OS === 'web' && typeof navigator !== 'undefined'
    && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const SR = Platform.OS === 'web' && typeof window !== 'undefined'
    ? ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => any) | undefined
    : undefined;

  const join = (a: string, b: string) => (a.trim() ? (b.trim() ? `${a.trimEnd()} ${b.trim()}` : a) : b.trim());

  function listen() {
    if (!SR) return;
    const base = getText();           // texte déjà là : la dictée s'écrit à la suite
    const r = new SR();
    r.lang = 'fr-FR';
    r.interimResults = true;
    r.continuous = !ios;
    r.maxAlternatives = 1;
    r.onresult = (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => {
      let said = '';
      for (let i = 0; i < e.results.length; i++) said += (said ? ' ' : '') + e.results[i][0].transcript.trim();
      // Première lettre en majuscule, comme une phrase.
      if (said) said = said[0].toUpperCase() + said.slice(1);
      setText(join(base, said));
    };
    r.onerror = (ev: { error?: string }) => {
      if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') { wanted.current = false; setDenied(true); setListening(false); }
    };
    r.onend = () => {
      // iPhone : une phrase est finie → on réécoute aussitôt pour la suivante.
      if (wanted.current) { try { listen(); return; } catch { /* on s'arrête */ } }
      wanted.current = false; setListening(false);
    };
    rec.current = r;
    r.start();
  }

  function toggle() {
    if (!SR) return;
    if (listening) { wanted.current = false; rec.current?.stop(); setListening(false); return; }
    setDenied(false); wanted.current = true; setListening(true);
    try { listen(); } catch { wanted.current = false; setListening(false); }
  }
  return { available: !!SR, listening, denied, toggle, stop: () => { wanted.current = false; rec.current?.stop(); } };
}
