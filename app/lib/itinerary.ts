import { supabase } from './supabase';

// Programme IA d'un voyage, fait par morceaux de 3 journées : chaque réponse de l'IA reste courte,
// donc jamais coupée, et les journées apparaissent au fur et à mesure.
export async function generateProgram(
  tripId: string,
  onStep?: (info: { done: number[]; remaining: number }) => void | Promise<void>,
): Promise<{ error: string | null; inserted: number }> {
  let inserted = 0;
  for (let i = 0; i < 12; i++) {
    const { data, error } = await supabase.functions.invoke('generate-itinerary', { body: { trip_id: tripId } });
    if (error) {
      let msg = 'Le programme n’a pas pu être généré. Réessayez plus tard.';
      try {
        const body = await (error as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.();
        if (body?.error) msg = body.error;
      } catch { /* message par défaut */ }
      return { error: msg, inserted };
    }
    if (data?.error) return { error: data.error as string, inserted };
    const got = Number(data?.inserted ?? 0);
    inserted += got;
    const remaining = Number(data?.remaining ?? 0);
    // Rien de proposé pour ces journées : on s'arrête au lieu de redemander les mêmes jours en boucle.
    if (!got && (data?.done as number[] | undefined)?.length) return { error: 'L’IA n’a rien proposé pour ces journées. Réessayez.', inserted };
    await onStep?.({ done: (data?.done as number[]) ?? [], remaining });
    if (remaining <= 0) break;
  }
  return { error: null, inserted };
}
