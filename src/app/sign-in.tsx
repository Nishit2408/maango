import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, C, Chip, Field, H1, Note, P, Row, Small } from '@/components/ui';
import { niceError, supabase } from '@/lib/supabase';

export default function SignIn() {
  const [mode, setMode] = useState<'in' | 'up'>('up');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'red' | 'green'; text: string } | null>(null);

  async function go() {
    setMsg(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setMsg({ tone: 'red', text: 'Enter a valid email.' });
    if (password.length < 6) return setMsg({ tone: 'red', text: 'Use a password with at least 6 characters.' });
    if (mode === 'up' && name.trim().length < 2) return setMsg({ tone: 'red', text: 'Tell us your name.' });
    setBusy(true);
    try {
      if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { name: name.trim() } } });
        if (error) throw error;
        if (!data.session) setMsg({ tone: 'green', text: 'Account made. Check your email to confirm it, or turn off "Confirm email" in Supabase (SETUP.md step 4) and sign in.' });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (e) {
      setMsg({ tone: 'red', text: niceError(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, gap: 16, paddingTop: 40 }} keyboardShouldPersistTaps="handled">
          <View style={{ width: 68, height: 68, borderRadius: 22, backgroundColor: C.brand, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 34, fontWeight: '900', color: C.ink, marginTop: -4 }}>m</Text>
          </View>
          <H1>Borrow instead of buying</H1>
          <P>Rent cameras, tools, trek gear and more from verified neighbours. Your deposit stays in your own bank.</P>
          <Row gap={8}>
            <Chip label="New here" on={mode === 'up'} onPress={() => setMode('up')} />
            <Chip label="I have an account" on={mode === 'in'} onPress={() => setMode('in')} />
          </Row>
          {mode === 'up' ? <Field label="Your name" value={name} onChangeText={setName} placeholder="Asha Kumar" autoComplete="name" textContentType="name" /> : null}
          <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
          <Field label="Password" value={password} onChangeText={setPassword} placeholder="At least 6 characters" secureTextEntry
            textContentType={mode === 'up' ? 'newPassword' : 'password'} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} onSubmitEditing={go} />
          {msg ? <Note tone={msg.tone} icon={msg.tone === 'red' ? 'alert-circle' : 'checkmark-circle'}>{msg.text}</Note> : null}
          <Button title={mode === 'up' ? 'Create account' : 'Sign in'} onPress={go} busy={busy} />
          <Small style={{ textAlign: 'center' }}>Testing tip: make two accounts (for example on your phone and in a web browser) to try both sides of a rental.</Small>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
