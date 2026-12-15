import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { C } from '@/components/ui';
import { SetupNeeded } from '@/components/SetupNeeded';
import { StoreProvider, useStore } from '@/lib/store';
import { configured } from '@/lib/supabase';

function Nav() {
  const { ready, session } = useStore();
  if (!ready) return null;
  const signedIn = !!session;
  return (
    <Stack screenOptions={{
      headerTransparent: false, headerShadowVisible: false, headerTintColor: C.ink,
      headerStyle: { backgroundColor: C.bg }, contentStyle: { backgroundColor: C.bg },
      headerBackButtonDisplayMode: 'minimal', headerTitleStyle: { fontWeight: '700' },
    }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Home' }} />
        <Stack.Screen name="item/[id]" options={{ title: '' }} />
        <Stack.Screen name="checkout" options={{ title: 'Book it' }} />
        <Stack.Screen name="booking/[id]" options={{ title: 'Rental' }} />
        <Stack.Screen name="chat/[id]" options={{ title: 'Chat' }} />
        <Stack.Screen name="verify" options={{ title: 'Get verified', presentation: 'modal' }} />
        <Stack.Screen name="location" options={{ title: 'Your area', presentation: 'modal' }} />
        <Stack.Screen name="wanted" options={{ title: 'Neighbours are looking for' }} />
        <Stack.Screen name="how" options={{ title: 'How deposits work' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {configured ? <StoreProvider><Nav /></StoreProvider> : <SetupNeeded />}
    </SafeAreaProvider>
  );
}
