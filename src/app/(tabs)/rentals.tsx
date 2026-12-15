import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, C, Chip, Empty, H1, Pill, Row, Small, Thumb } from '@/components/ui';
import { fmtD, inr, STATUS_LABEL } from '@/lib/logic';
import { todo, useStore } from '@/lib/store';

export default function Rentals() {
  const router = useRouter();
  const { bookings, session, person, loading, refreshBookings } = useStore();
  const uid = session?.user.id;
  const [side, setSide] = useState<'borrow' | 'lend'>('borrow');
  const rows = bookings.filter(b => (side === 'borrow' ? b.borrower_id === uid : b.owner_id === uid));
  const count = (s: 'borrow' | 'lend') => bookings.filter(b => (s === 'borrow' ? b.borrower_id === uid : b.owner_id === uid) && todo(b, uid)).length;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 6, gap: 12 }}>
        <H1>Rentals</H1>
        <Row gap={8}>
          <Chip label={`Borrowing${count('borrow') ? ` · ${count('borrow')}` : ''}`} on={side === 'borrow'} onPress={() => setSide('borrow')} />
          <Chip label={`Lending${count('lend') ? ` · ${count('lend')}` : ''}`} on={side === 'lend'} onPress={() => setSide('lend')} />
        </Row>
      </View>
      <FlatList
        data={rows} keyExtractor={b => b.id} contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refreshBookings} />}
        renderItem={({ item: b }) => {
          const t = todo(b, uid);
          const other = person(side === 'borrow' ? b.owner_id : b.borrower_id);
          return (
            <Pressable onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}
              style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 12, borderRadius: 18, backgroundColor: C.card, borderWidth: 0.5, borderColor: t ? C.red : C.line, opacity: pressed ? 0.85 : 1 })}>
              <Thumb cat={b.cat} path={b.photo_path} size={60} radius={12} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text numberOfLines={1} style={{ fontWeight: '700', fontSize: 15.5, color: C.ink }}>{b.title}</Text>
                <Small numberOfLines={1}>{side === 'borrow' ? 'from' : 'to'} {other?.name ?? '…'} · {fmtD(b.start_date)} to {fmtD(b.end_date)}</Small>
                <Row gap={6} style={{ flexWrap: 'wrap' }}>
                  <Pill text={STATUS_LABEL[b.status]} tone={['closed'].includes(b.status) ? 'green' : ['lost', 'claim'].includes(b.status) ? 'red' : ['declined', 'cancelled'].includes(b.status) ? 'muted' : 'blue'} />
                  {t ? <Pill text={t} tone="red" /> : null}
                  <Small>{side === 'lend' ? `earn ${inr(Math.round(b.rent * 0.9))}` : `deposit ${inr(b.deposit)}`}</Small>
                </Row>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={side === 'borrow'
          ? <Empty icon="search-outline" title="Nothing borrowed yet" text="Find something nearby and book it. Sample neighbours reply in seconds." action={<Button title="Browse items" onPress={() => router.push('/explore')} />} />
          : <Empty icon="add-circle-outline" title="No one has borrowed from you yet" text="List an item, then use the test button on it to get a request from a sample borrower." action={<Button title="List an item" onPress={() => router.push('/lend')} />} />}
      />
    </SafeAreaView>
  );
}
