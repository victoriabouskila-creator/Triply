import { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { colors, HIT, space, type } from '@/lib/theme';
import type { Country } from '@/lib/types';
import { Button, Field } from './ui';

let cache: Country[] | null = null;

export function useCountries() {
  const [list, setList] = useState<Country[]>(cache ?? []);
  useEffect(() => {
    if (cache) return;
    supabase.from('countries').select('code, name_fr, continent').order('name_fr').then(({ data }) => {
      cache = (data as Country[]) ?? [];
      setList(cache);
    });
  }, []);
  return list;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function CountryPicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (c: Country) => void }) {
  const countries = useCountries();
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const n = norm(q.trim());
    return n ? countries.filter((c) => norm(c.name_fr).includes(n) || c.code.toLowerCase() === n) : countries;
  }, [q, countries]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: space.lg }}>
        <Text style={[type.h2, { marginBottom: space.md }]} accessibilityRole="header">Choisir un pays</Text>
        <Field label="Rechercher" value={q} onChangeText={setQ} placeholder="Italie, Japon…" autoFocus />
        <FlatList
          data={filtered}
          keyExtractor={(c) => c.code}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => { onPick(item); setQ(''); }}
              style={{ minHeight: HIT, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: colors.line }}
            >
              <Text style={type.body}>{item.name_fr}</Text>
              <Text style={type.small}>{t.continents[item.continent]}</Text>
            </Pressable>
          )}
        />
        <View style={{ paddingTop: space.md }}>
          <Button label="Fermer" variant="secondary" onPress={onClose} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}
