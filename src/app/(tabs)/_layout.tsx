import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { C, Icon, type IconName } from '@/components/ui';
import { todo, useStore } from '@/lib/store';

function icon(name: IconName, active: IconName) {
  function TabIcon({ focused, color }: { focused: boolean; color: ColorValue }) {
    return <Icon name={focused ? active : name} color={typeof color === 'string' ? color : C.ink} size={24} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const { bookings, session } = useStore();
  const due = bookings.filter(b => todo(b, session?.user.id)).length;
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: C.ink, tabBarInactiveTintColor: C.faint,
      tabBarStyle: { backgroundColor: C.card, borderTopColor: C.line }, tabBarLabelStyle: { fontWeight: '600' },
      sceneStyle: { backgroundColor: C.bg },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="explore" options={{ title: 'Search', tabBarIcon: icon('search-outline', 'search') }} />
      <Tabs.Screen name="lend" options={{ title: 'Lend', tabBarIcon: icon('add-circle-outline', 'add-circle') }} />
      <Tabs.Screen name="rentals" options={{ title: 'Rentals', tabBarIcon: icon('swap-horizontal-outline', 'swap-horizontal'), tabBarBadge: due || undefined, tabBarBadgeStyle: { backgroundColor: C.red } }} />
      <Tabs.Screen name="profile" options={{ title: 'You', tabBarIcon: icon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}
