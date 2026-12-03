import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BackHeader } from '@/components/Header';
import { Avatar, Button, EmptyState, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { listThreads, type Thread } from '@/lib/messages';
import { colors, fonts, space, type } from '@/lib/theme';

function when(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

// Liste des conversations privées avec ses amis.
export default function Messages() {
  const router = useRouter();
  const { session } = useAuth();
  const me = session!.user.id;
  const [threads, setThreads] = useState<Thread[] | null>(null);

  useFocusEffect(useCallback(() => { listThreads(me).then(setThreads); }, [me]));

  return (
    <Screen header={<BackHeader title="Messages" subtitle="Vos conversations avec vos amis" fallback="/" />}>
      <Button label="Nouveau message" icon="create-outline" onPress={() => router.push('/messages/new')} style={{ marginBottom: space.xl }} />
      {threads && !threads.length ? (
        <EmptyState icon="chatbubbles-outline" title="Aucune conversation" text="Écrivez à un ami, ou répondez à l’une de ses publications depuis l’accueil." />
      ) : null}
      {(threads ?? []).map((t) => (
        <Pressable key={t.id} accessibilityRole="link" accessibilityLabel={`Conversation avec ${t.other.display_name}${t.unread ? ', non lue' : ''}`}
          onPress={() => router.push(`/messages/${t.id}`)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: colors.line, opacity: pressed ? 0.7 : 1 })}>
          <Avatar path={t.other.avatar_path} name={t.other.display_name} size={48} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ fontFamily: t.unread ? fonts.bold : fonts.semibold, fontSize: 16, color: colors.ink }} numberOfLines={1}>{t.other.display_name}</Text>
              <Text style={type.small}>{when(t.last_message_at)}</Text>
            </View>
            <Text style={[type.small, { color: t.unread ? colors.ink : colors.muted, fontFamily: t.unread ? fonts.semibold : undefined }]} numberOfLines={1}>
              {t.last?.sender_id === me ? 'Vous : ' : ''}{t.last?.body ?? (t.last?.photo_path ? '📷 Photo' : 'Publication partagée')}
            </Text>
          </View>
          {t.unread ? <View accessibilityElementsHidden style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} /> : null}
        </Pressable>
      ))}
    </Screen>
  );
}
