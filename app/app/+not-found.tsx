import { useRouter } from 'expo-router';
import { Button, EmptyState, Screen } from '@/components/ui';

// Page introuvable (lien cassé ou adresse tapée à la main).
export default function NotFound() {
  const router = useRouter();
  return (
    <Screen>
      <EmptyState icon="compass-outline" title="Page introuvable" text="Cette page n’existe pas ou a été déplacée."
        action={<Button label="Retour à l’accueil" onPress={() => router.replace('/')} />} />
    </Screen>
  );
}
