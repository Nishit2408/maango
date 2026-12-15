import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { distanceFrom, ListingRow } from '@/components/ListingCard';
import { C, Chip, Empty, H1, Icon, Row, Small } from '@/components/ui';
import { CATS, catOf, matches } from '@/lib/logic';
import { useStore } from '@/lib/store';

type Sort = 'near' | 'cheap' | 'rated';

export default function Explore() {
  const params = useLocalSearchParams<{ cat?: string; q?: string }>();
  const { me, listings, session } = useStore();
  const [q, setQ] = useState(params.q ?? '');
  const [cat, setCat] = useState<string | null>(params.cat ?? null);
  const [sort, setSort] = useState<Sort>('near');
  const [freeOnly, setFreeOnly] = useState(false);
  useEffect(() => { if (params.cat) setCat(params.cat); }, [params.cat]);
  useEffect(() => { if (params.q) setQ(params.q); }, [params.q]);

  const rows = useMemo(() => {
    const out = listings.filter(l => l.status === 'live' && l.owner_id !== session?.user.id && l.city === me?.city
      && (!cat || l.cat === cat) && (!freeOnly || l.free)
      && matches(`${l.title} ${l.descr} ${catOf(l.cat).l} ${l.area}`, q));
    const dist = (l: (typeof out)[number]) => distanceFrom(me, l) ?? 99;
    out.sort((a, b) => sort === 'near' ? dist(a) - dist(b) : sort === 'cheap' ? a.day - b.day : b.rating - a.rating || b.reviews - a.reviews);
    return out;
  }, [listings, me, cat, q, sort, freeOnly, session]);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 6, gap: 12 }}>
        <H1>Search</H1>
        <Row style={{ backgroundColor: C.card, borderRadius: 14, height: 50, paddingHorizontal: 14, borderWidth: 1, borderColor: C.line }}>
          <Icon name="search" color={C.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="What do you need?" placeholderTextColor={C.faint} returnKeyType="search"
            style={{ flex: 1, fontSize: 16, color: C.ink, height: '100%' }} clearButtonMode="while-editing" autoCorrect={false} />
        </Row>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 12 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
        <Chip label="All" on={!cat} onPress={() => setCat(null)} />
        {CATS.map(c => <Chip key={c.k} label={c.l} icon={c.icon} on={cat === c.k} onPress={() => setCat(cat === c.k ? null : c.k)} />)}
      </ScrollView>
      <Row style={{ paddingHorizontal: 16, marginTop: 10 }} gap={8}>
        <Chip label="Nearest" on={sort === 'near'} onPress={() => setSort('near')} />
        <Chip label="Cheapest" on={sort === 'cheap'} onPress={() => setSort('cheap')} />
        <Chip label="Top rated" on={sort === 'rated'} onPress={() => setSort('rated')} />
        <Chip label="Free" on={freeOnly} onPress={() => setFreeOnly(!freeOnly)} />
      </Row>
      <FlatList
        data={rows} keyExtractor={l => l.id} keyboardDismissMode="on-drag"
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}
        ListHeaderComponent={<Small>{rows.length} item{rows.length === 1 ? '' : 's'} in {me?.city}</Small>}
        renderItem={({ item }) => <ListingRow l={item} me={me} />}
        ListEmptyComponent={<Empty icon="search-outline" title="Nothing found" text="Try fewer words, or ask your neighbours from the Home tab." />}
      />
    </SafeAreaView>
  );
}
