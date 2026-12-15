import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { C, H1, Note, P } from './ui';

/** Shown when .env doesn't have the Supabase keys yet. */
export function SetupNeeded() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: C.brand, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 30, fontWeight: '900', color: C.ink }}>m</Text>
        </View>
        <H1>Almost there</H1>
        <P>The app is running, but it doesn&apos;t know where your Supabase backend is yet.</P>
        <Note>
          On your computer, copy the file <Text style={{ fontWeight: '700' }}>.env.example</Text> to a new file called{' '}
          <Text style={{ fontWeight: '700' }}>.env</Text>, paste in your Project URL and publishable key, then stop the
          server (Ctrl + C) and run <Text style={{ fontWeight: '700' }}>npx expo start</Text> again.
        </Note>
        <P>SETUP.md, step 5, shows exactly where to find both values.</P>
      </ScrollView>
    </SafeAreaView>
  );
}
