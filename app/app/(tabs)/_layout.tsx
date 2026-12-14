import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode } from 'react';
import {
  Image,
  Pressable,
  View,
  type ColorValue,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { t } from '@/lib/i18n';
import { fonts } from '@/lib/theme';

const ACTIVE = '#E0412F';
const INACTIVE = '#15595A';

// Icônes 3D découpées sur fond transparent (maquette validée par le gérant).
const TAB_IMAGES = {
  home: require('../../assets/tabs/home.png'),
  compass: require('../../assets/tabs/compass.png'),
  briefcase: require('../../assets/tabs/trips.png'),
  'person-circle': require('../../assets/tabs/profile.png'),
} as const;

type IconName = keyof typeof TAB_IMAGES;

// Icône 3D toujours nette, sans transparence.
function tabIcon(name: IconName) {
  return () => (
    <Image
      source={TAB_IMAGES[name]}
      accessibilityIgnoresInvertColors
      style={{ width: 32, height: 32, opacity: 1 }}
      resizeMode="contain"
    />
  );
}

// Bouton d'onglet : l'onglet actif (icône + titre) reçoit un fond de couleur très pâle.
type TabButtonProps = {
  onPress?: (event: GestureResponderEvent) => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  accessibilityState?: { selected?: boolean };
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

function TabButton({ onPress, onLongPress, accessibilityState, accessibilityLabel, testID, style, children }: TabButtonProps) {
  const selected = !!accessibilityState?.selected;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[style, { alignItems: 'center', justifyContent: 'center', opacity: 1 }]}
    >
      <View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: 76,
          paddingHorizontal: 10,
          paddingVertical: 4,
          borderRadius: 22,
          backgroundColor: selected ? '#F8DCD2' : 'transparent',
          opacity: 1,
        }}
      >
        {children}
      </View>
    </Pressable>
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
        tabBarShowLabel: true,
        tabBarButton: (props) => <TabButton {...props} />,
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
          tabBarAccessibilityLabel: 'Raconter un voyage',
          tabBarLabel: () => null,
          tabBarIcon: () => (
            <View accessible accessibilityRole="button" accessibilityLabel="Raconter un voyage" style={{ marginTop: -16, borderRadius: 20, shadowColor: '#7A1A0E', shadowOpacity: 0.4, shadowRadius: 9, shadowOffset: { width: 0, height: 6 }, elevation: 6 }}>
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
