import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { t } from '@/lib/i18n';
import { colors } from '@/lib/theme';

type IconName = keyof typeof Ionicons.glyphMap;
const icon = (name: IconName) => ({ color, size }: { color: ColorValue; size: number }) => (
  <Ionicons name={name} color={color as string} size={size} />
);

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="index"   options={{ title: t.tabs.home,    tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="explore" options={{ title: t.tabs.explore, tabBarIcon: icon('compass-outline') }} />
      <Tabs.Screen name="create"  options={{ title: t.tabs.create,  tabBarIcon: icon('add-circle') }} />
      <Tabs.Screen name="trips"   options={{ title: t.tabs.trips,   tabBarIcon: icon('airplane-outline') }} />
      <Tabs.Screen name="profile" options={{ title: t.tabs.profile, tabBarIcon: icon('person-circle-outline') }} />
    </Tabs>
  );
}
