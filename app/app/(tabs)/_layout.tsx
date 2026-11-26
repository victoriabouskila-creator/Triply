import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { View, type ColorValue } from 'react-native';
import { t } from '@/lib/i18n';
import { colors, fonts } from '@/lib/theme';

type IconName = keyof typeof Ionicons.glyphMap;
const icon = (off: IconName, on: IconName) => ({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) => (
  <Ionicons name={focused ? on : off} color={color as string} size={size} />
);

// Toujours 5 onglets. Amis, notifications et messages sont en haut de l'accueil.
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: '#5B6478',
        tabBarStyle: { backgroundColor: 'rgba(255,255,255,0.97)', borderTopColor: '#EFE7DC', height: 84, paddingTop: 8 },
        tabBarLabelStyle: { fontSize: 10.5, fontFamily: fonts.semibold },
        tabBarItemStyle: { paddingHorizontal: 0 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t.tabs.home, tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="explore" options={{ title: t.tabs.explore, tabBarIcon: icon('compass-outline', 'compass') }} />
      <Tabs.Screen
        name="create"
        options={{
          title: t.tabs.create,
          tabBarAccessibilityLabel: 'Créer un voyage',
          tabBarIcon: () => (
            <View style={{ width: 50, height: 50, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: -18, shadowColor: colors.primary, shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4 }}>
              <Ionicons name="add" size={30} color="#FFFFFF" />
            </View>
          ),
          tabBarLabelStyle: { fontSize: 11, fontFamily: fonts.bold, color: colors.primary },
        }}
      />
      <Tabs.Screen name="trips" options={{ title: t.tabs.trips, tabBarIcon: icon('briefcase-outline', 'briefcase') }} />
      <Tabs.Screen name="profile" options={{ title: t.tabs.profile, tabBarIcon: icon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}
