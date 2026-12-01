import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { TRIP_SELECT, TripCard } from '@/components/TripCard';
import { Button, Card, Chip, EmptyState, ErrorText, Field, Screen } from '@/components/ui';
import {
  boardTripIds, createBoard, deleteBoard, ensureIdeas, listMyBoards, removeTripFromBoard, renameBoard, type Board,
} from '@/lib/boards';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, fonts, space, type } from '@/lib/theme';
import type { Trip } from '@/lib/types';

// « Mes idées » : tableau par défaut + sous-tableaux renommables, pour ranger les voyages d'amis.
export default function Ideas() {
  const { session } = useAuth();
  const me = session!.user.id;
  const [boards, setBoards] = useState<Board[]>([]);
  const [ideas, setIdeas] = useState<Board | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [newName, setNewName] = useState('');
  const [parentId, setParentId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const ideasBoard = await ensureIdeas(me);
    const all = await listMyBoards(me);
    setIdeas(ideasBoard);
    setBoards(all);
    setParentId((p) => p ?? ideasBoard.id);
  }, [me]);

  useFocusEffect(useCallback(() => { load().catch(() => setError('Impossible de charger tes tableaux.')); }, [load]));

  async function openBoard(b: Board) {
    if (openId === b.id) { setOpenId(null); return; }
    setOpenId(b.id);
    const ids = await boardTripIds(b.id);
    if (!ids.length) { setTrips([]); return; }
    const { data } = await supabase.from('trips').select(TRIP_SELECT).in('id', ids);
    setTrips((data as unknown as Trip[]) ?? []);
  }

  async function addBoard() {
    const name = newName.trim();
    if (!name) return;
    const { error: e } = await createBoard(me, name, parentId);
    if (e) { setError(e); return; }
    setNewName('');
    setError(null);
    await load();
  }

  async function saveRename(b: Board) {
    const name = editName.trim();
    if (!name) return;
    const { error: e } = await renameBoard(b.id, name);
    if (e) { setError(e); return; }
    setEditingId(null);
    await load();
  }

  async function removeBoard(b: Board) {
    const { error: e } = await deleteBoard(b.id);
    if (e) { setError(e); return; }
    if (openId === b.id) setOpenId(null);
    await load();
  }

  async function removeTrip(boardId: string, tripId: string) {
    const { error: e } = await removeTripFromBoard(boardId, tripId);
    if (e) { setError(e); return; }
    setTrips((ts) => ts.filter((t) => t.id !== tripId));
  }

  if (!ideas) return <Screen title="Mes idées"><Text style={type.small}>Chargement…</Text></Screen>;

  const subBoards = boards.filter((b) => b.parent_id !== null);
  const topBoards = boards.filter((b) => b.parent_id === null);

  return (
    <Screen title="Mes idées">
      <Text style={[type.small, { marginBottom: space.md }]}>
        Touchez ♡ sur un voyage pour le ranger ici. Créez des sous-tableaux (Japon, USA…) pour vous y retrouver.
      </Text>

      {topBoards.map((b) => (
        <Card key={b.id}>
          <Pressable accessibilityRole="button" onPress={() => openBoard(b)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[type.h2, { flex: 1 }]}>{b.name}</Text>
            <Text style={type.small}>{openId === b.id ? 'Fermer' : 'Ouvrir'}</Text>
          </Pressable>

          {openId === b.id ? (
            <View style={{ marginTop: space.md }}>
              {trips.length ? trips.map((t) => (
                <View key={t.id}>
                  <TripCard trip={t} showOwner />
                  <Button label="Retirer de ce tableau" variant="secondary" onPress={() => removeTrip(b.id, t.id)} />
                </View>
              )) : <EmptyState title="Rien ici" text="Touchez ♡ sur un voyage pour l’ajouter." />}
            </View>
          ) : null}

          {!b.is_default ? (
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
              <Button label="Renommer" variant="secondary" onPress={() => { setEditingId(b.id); setEditName(b.name); }} />
              <Button label="Supprimer" variant="secondary" onPress={() => removeBoard(b)} />
            </View>
          ) : null}

          {editingId === b.id ? (
            <View style={{ marginTop: space.sm }}>
              <Field label="Nouveau nom" value={editName} onChangeText={setEditName} maxLength={80} />
              <Button label="Enregistrer le nom" onPress={() => saveRename(b)} />
            </View>
          ) : null}

          {subBoards.filter((s) => s.parent_id === b.id).map((s) => (
            <View key={s.id} style={{ marginTop: space.md, paddingLeft: space.md, borderLeftWidth: 2, borderLeftColor: colors.line }}>
              <Pressable accessibilityRole="button" onPress={() => openBoard(s)}>
                <Text style={{ fontFamily: fonts.semibold, color: colors.ink }}>{s.name}</Text>
              </Pressable>
              {openId === s.id ? (
                <View style={{ marginTop: space.sm }}>
                  {trips.length ? trips.map((t) => (
                    <View key={t.id}>
                      <TripCard trip={t} showOwner />
                      <Button label="Retirer de ce tableau" variant="secondary" onPress={() => removeTrip(s.id, t.id)} />
                    </View>
                  )) : <EmptyState title="Rien ici" text="Ajoutez un voyage depuis un ♡." />}
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.xs }}>
                <Button label="Renommer" variant="secondary" onPress={() => { setEditingId(s.id); setEditName(s.name); }} />
                <Button label="Supprimer" variant="secondary" onPress={() => removeBoard(s)} />
              </View>
              {editingId === s.id ? (
                <View style={{ marginTop: space.sm }}>
                  <Field label="Nouveau nom" value={editName} onChangeText={setEditName} maxLength={80} />
                  <Button label="Enregistrer le nom" onPress={() => saveRename(s)} />
                </View>
              ) : null}
            </View>
          ))}
        </Card>
      ))}

      <Card>
        <Text style={[type.label, { marginBottom: space.sm }]}>Nouveau sous-tableau</Text>
        <Text style={[type.small, { marginBottom: space.sm }]}>Rangé dans :</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.md }}>
          {topBoards.map((b) => (
            <Chip key={b.id} label={b.name} selected={parentId === b.id} onPress={() => setParentId(b.id)} />
          ))}
        </View>
        <Field label="Nom (ex. Voyage Japon)" value={newName} onChangeText={setNewName} maxLength={80} />
        <Button label="Créer le tableau" onPress={addBoard} disabled={!newName.trim()} />
      </Card>

      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}
