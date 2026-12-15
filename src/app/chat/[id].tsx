import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Alert } from '@/lib/dialog';
import { SafeAreaView } from 'react-native-safe-area-context';
import { C, Icon, Small } from '@/components/ui';
import { fmtTime } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { niceError, supabase } from '@/lib/supabase';
import type { Message } from '@/lib/types';

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bookings, session, person } = useStore();
  const headerHeight = useHeaderHeight();
  const uid = session?.user.id;
  const b = bookings.find(x => x.id === id);
  const other = person(b ? (b.owner_id === uid ? b.borrower_id : b.owner_id) : null);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const closed = b ? ['declined', 'cancelled', 'lost'].includes(b.status) : false;

  const load = useCallback(async () => {
    const { data } = await supabase.from('messages').select('*').eq('booking_id', id).order('id', { ascending: false }).limit(200);
    setMsgs((data ?? []) as Message[]);
  }, [id]);
  useEffect(() => {
    load();
    const ch = supabase.channel(`chat-${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `booking_id=eq.${id}` }, p => {
        const m = p.new as Message;
        setMsgs(list => (list.some(x => x.id === m.id) ? list : [m, ...list]));
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, load]);

  async function send() {
    const body = text.trim();
    if (!body || !uid) return;
    setText('');
    const { data, error } = await supabase.from('messages').insert({ booking_id: id, sender_id: uid, body }).select().single();
    if (error) { setText(body); return Alert.alert('Not sent', niceError(error)); }
    setMsgs(list => (list.some(x => x.id === (data as Message).id) ? list : [data as Message, ...list]));
    if (other?.is_demo) {
      setTimeout(async () => { await supabase.rpc('booking_action', { p_id: id, p_action: 'demo_reply', p_payload: {} }); load(); }, 1500);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: other?.name ?? 'Chat' }} />
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={headerHeight}>
        <FlatList
          inverted data={msgs} keyExtractor={m => String(m.id)} contentContainerStyle={{ padding: 14, gap: 8 }}
          renderItem={({ item: m }) => {
            const mine = m.sender_id === uid;
            if (!m.sender_id) return <Small style={{ textAlign: 'center', marginVertical: 4, color: '#6741d9', fontWeight: '600' }}>{m.body}</Small>;
            return (
              <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', backgroundColor: mine ? C.brand : C.card, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9, borderWidth: mine ? 0 : 0.5, borderColor: C.line }}>
                <Text style={{ fontSize: 15.5, color: C.ink, lineHeight: 21 }}>{m.body}</Text>
                <Text style={{ fontSize: 11, color: mine ? 'rgba(29,27,22,0.6)' : C.faint, marginTop: 2, alignSelf: 'flex-end' }}>{fmtTime(m.created_at)}</Text>
              </View>
            );
          }}
          ListFooterComponent={<Small style={{ textAlign: 'center', marginBottom: 8 }}>Keep all talk about the item here. It&apos;s part of the evidence if there&apos;s a problem.</Small>}
        />
        <SafeAreaView edges={['bottom']} style={{ backgroundColor: C.card, borderTopWidth: 0.5, borderTopColor: C.line }}>
          {closed ? <Small style={{ padding: 14, textAlign: 'center' }}>This chat is closed.</Small> : (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10 }}>
              <TextInput value={text} onChangeText={setText} placeholder="Message" placeholderTextColor={C.faint} multiline maxLength={600}
                style={{ flex: 1, minHeight: 42, maxHeight: 120, borderRadius: 21, backgroundColor: C.bg, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 16, color: C.ink }} />
              <Pressable onPress={send} disabled={!text.trim()} accessibilityLabel="Send"
                style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: text.trim() ? C.ink : C.line, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="send" size={18} color="#fff" />
              </Pressable>
            </View>
          )}
        </SafeAreaView>
      </KeyboardAvoidingView>
    </>
  );
}
