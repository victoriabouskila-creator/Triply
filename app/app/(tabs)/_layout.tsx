import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { View, type ColorValue } from 'react-native';
import { t } from '@/lib/i18n';
import { fonts } from '@/lib/theme';

const ACTIVE = '#E0412F';
const INACTIVE = '#15595A';

type IconName = 'home' | 'compass' | 'briefcase' | 'person-circle';

// Icônes nettes et sans fond : on ne réutilise plus les découpes de la maquette.
function tabIcon(name: IconName) {
  return ({ focused, color }: { focused: boolean; color: ColorValue }) => (
    <Ionicons name={focused ? name : (`${name}-outline` as IconName)} size={26} color={color as string} />
  );
}

// Toujours 5 onglets. Amis et messages sont en haut de l'accueil.
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: ACTIVE,
        tabBarInactiveTintColor: INACTIVE,
        tabBarStyle: {
          backgroundColor: '#FBF1EC',
          borderRadius: 36,
          borderTopWidth: 0,
          marginHorizontal: 12,
          marginBottom: 10,
          height: 84,
          paddingTop: 6,
          shadowColor: '#7A4B3A',
          shadowOpacity: 0.12,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        },
        tabBarLabelStyle: { fontSize: 12, fontFamily: fonts.bold },
        tabBarItemStyle: { paddingHorizontal: 0 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t.tabs.home, tabBarIcon: tabIcon('home') }} />
      <Tabs.Screen name="explore" options={{ title: t.tabs.explore, tabBarIcon: tabIcon('compass') }} />
      <Tabs.Screen
        name="create"
        options={{
          title: t.tabs.create,
          tabBarAccessibilityLabel: 'Créer un voyage',
          tabBarLabel: () => null,
          tabBarIcon: () => (
            <View style={{ marginTop: -16, borderRadius: 20, shadowColor: '#7A1A0E', shadowOpacity: 0.4, shadowRadius: 9, shadowOffset: { width: 0, height: 6 }, elevation: 6 }}>
              <LinearGradient
                colors={['#FF8A6E', '#E0412F']}
                start={{ x: 0.2, y: 0 }}
                end={{ x: 0.8, y: 1 }}
                style={{ width: 62, height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderTopWidth: 0 }}
              >
                <View style={{ position: 'absolute', top: 3, left: 6, right: 6, height: 14, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.35)' }} />
                <Ionicons name="add" size={36} color="#FFFFFF" />
              </LinearGradient>
            </View>
          ),
        }}
      />
      <Tabs.Screen name="trips" options={{ title: t.tabs.trips, tabBarIcon: tabIcon('briefcase') }} />
      <Tabs.Screen name="profile" options={{ title: t.tabs.profile, tabBarIcon: tabIcon('person-circle') }} />
    </Tabs>
  );
}
