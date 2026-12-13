import { useRef, useState } from 'react';
import { Platform } from 'react-native';

// Dictée vocale sur le web (Chrome, Safari) : le texte dicté s'ajoute à la fin du récit.
// Sur iPhone et Android, le micro du clavier fait la même chose.
export function useDictation(append: (text: string) => void) {
  const rec = useRef<{ stop: () => void } | null>(null);
  const [listening, setListening] = useState(false);
  // Sur iPhone / iPad, la reconnaissance du navigateur est lente et approximative : on laisse le micro du clavier,
  // bien meilleur (l'astuce est affichée sous le champ).
  const ios = Platform.OS === 'web' && typeof navigator !== 'undefined'
    && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const SR = Platform.OS === 'web' && typeof window !== 'undefined' && !ios
    ? ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => any) | undefined
    : undefined;
  function toggle() {
    if (!SR) return;
    if (listening) { rec.current?.stop(); return; }
    const r = new SR();
    r.lang = 'fr-FR'; r.continuous = true; r.interimResults = false;
    r.onresult = (e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => {
      let add = '';
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) add += e.results[i][0].transcript;
      if (add.trim()) append(add.trim());
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r; r.start(); setListening(true);
  }
  return { available: !!SR, listening, toggle, stop: () => rec.current?.stop() };
}
