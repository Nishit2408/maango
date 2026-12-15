import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { catOf } from '@/lib/logic';
import { photoUrl } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

export const C = {
  brand: '#FFC21A', brandDark: '#E0A400', brandSoft: '#FFF4CC',
  ink: '#1d1b16', muted: '#6b6558', faint: '#9a9384',
  bg: '#faf7f0', card: '#ffffff', line: '#ece6d8',
  green: '#2b8a3e', greenSoft: '#e6f4ea', red: '#c92a2a', redSoft: '#fdecec',
  blue: '#1c63b8', blueSoft: '#e7f0fb', purple: '#6741d9', purpleSoft: '#f0ebff',
};
export type IconName = ComponentProps<typeof Ionicons>['name'];
export const Icon = ({ name, size = 20, color = C.ink }: { name: IconName; size?: number; color?: string }) => (
  <Ionicons name={name} size={size} color={color} />
);

type TProps = { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number };
export const H1 = ({ children, style }: TProps) => <Text style={[s.h1, style]}>{children}</Text>;
export const H2 = ({ children, style }: TProps) => <Text style={[s.h2, style]}>{children}</Text>;
export const H3 = ({ children, style, numberOfLines }: TProps) => <Text numberOfLines={numberOfLines} style={[s.h3, style]}>{children}</Text>;
export const P = ({ children, style, numberOfLines }: TProps) => <Text numberOfLines={numberOfLines} style={[s.p, style]}>{children}</Text>;
export const Small = ({ children, style, numberOfLines }: TProps) => <Text numberOfLines={numberOfLines} style={[s.small, style]}>{children}</Text>;
export const B = ({ children, style }: TProps) => <Text style={[{ fontWeight: '700', color: C.ink }, style]}>{children}</Text>;

/** Top-level wrapper for tab screens (they draw their own title). */
export function Screen({ title, right, children, scroll = true }: { title?: string; right?: ReactNode; children: ReactNode; scroll?: boolean }) {
  const head = title ? (
    <View style={s.screenHead}><H1 style={{ flex: 1 }}>{title}</H1>{right}</View>
  ) : null;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
          {head}{children}
        </ScrollView>
      ) : (<View style={{ flex: 1 }}>{head ? <View style={{ paddingHorizontal: 16 }}>{head}</View> : null}{children}</View>)}
    </SafeAreaView>
  );
}

/** Scroll body for stack screens that have a native header above them. */
export function Body({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <SafeAreaView edges={['bottom']} style={s.footer}>{footer}</SafeAreaView> : null}
    </View>
  );
}

type BtnKind = 'primary' | 'dark' | 'ghost' | 'danger' | 'soft';
export function Button({ title, onPress, kind = 'primary', icon, disabled, busy, style, small }: {
  title: string; onPress?: () => void; kind?: BtnKind; icon?: IconName; disabled?: boolean; busy?: boolean;
  style?: StyleProp<ViewStyle>; small?: boolean;
}) {
  const bg = { primary: C.brand, dark: C.ink, ghost: 'transparent', danger: C.redSoft, soft: C.brandSoft }[kind];
  const fg = { primary: C.ink, dark: '#fff', ghost: C.ink, danger: C.red, soft: C.ink }[kind];
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress} disabled={disabled || busy}
      style={({ pressed }) => [s.btn, small && s.btnSmall, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        kind === 'ghost' && { borderWidth: 1, borderColor: C.line, backgroundColor: C.card }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : (
        <>
          {icon ? <Icon name={icon} size={small ? 16 : 19} color={fg} /> : null}
          <Text style={[s.btnText, small && { fontSize: 14 }, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export const Card = ({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) =>
  onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }, style]}>{children}</Pressable>
  ) : <View style={[s.card, style]}>{children}</View>;

export const Row = ({ children, style, gap = 10 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) =>
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;

export function Pill({ text, tone = 'muted', icon }: { text: string; tone?: 'muted' | 'green' | 'red' | 'blue' | 'brand' | 'purple'; icon?: IconName }) {
  const map = {
    muted: ['#f1ede3', C.muted], green: [C.greenSoft, C.green], red: [C.redSoft, C.red],
    blue: [C.blueSoft, C.blue], brand: [C.brandSoft, '#8a6400'], purple: [C.purpleSoft, C.purple],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[s.pill, { backgroundColor: bg }]}>
      {icon ? <Icon name={icon} size={13} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: 12.5, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

export function Chip({ label, on, onPress, icon }: { label: string; on?: boolean; onPress?: () => void; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, on && { backgroundColor: C.ink, borderColor: C.ink }]}>
      {icon ? <Icon name={icon} size={15} color={on ? '#fff' : C.ink} /> : null}
      <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, hint, style, ...rest }: TextInputProps & { label?: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <TextInput placeholderTextColor={C.faint} style={[s.input, rest.multiline && { minHeight: 84, textAlignVertical: 'top', paddingTop: 12 }, style]} {...rest} />
      {hint ? <Small>{hint}</Small> : null}
    </View>
  );
}
export const Label = ({ children }: { children: ReactNode }) => <Text style={s.label}>{children}</Text>;

export function Stepper({ value, onChange, min = 1, max = 30, suffix = '' }: { value: number; onChange: (n: number) => void; min?: number; max?: number; suffix?: string }) {
  return (
    <Row gap={14}>
      <Pressable accessibilityLabel="Less" onPress={() => onChange(Math.max(min, value - 1))} style={s.step} disabled={value <= min}>
        <Icon name="remove" color={value <= min ? C.faint : C.ink} />
      </Pressable>
      <Text style={{ fontSize: 17, fontWeight: '700', minWidth: 64, textAlign: 'center', color: C.ink }}>{value}{suffix}</Text>
      <Pressable accessibilityLabel="More" onPress={() => onChange(Math.min(max, value + 1))} style={s.step} disabled={value >= max}>
        <Icon name="add" color={value >= max ? C.faint : C.ink} />
      </Pressable>
    </Row>
  );
}

export function Line({ label, value, bold, tone }: { label: string; value: string; bold?: boolean; tone?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <Text style={[s.p, { flex: 1 }, bold && { fontWeight: '700', color: C.ink }]}>{label}</Text>
      <Text style={[s.p, { fontWeight: bold ? '800' : '600', color: tone ?? C.ink, flexShrink: 0 }]}>{value}</Text>
    </Row>
  );
}

export const Divider = () => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginVertical: 4 }} />;

export function Note({ children, tone = 'brand', icon = 'information-circle-outline' }: { children: ReactNode; tone?: 'brand' | 'blue' | 'red' | 'green' | 'purple'; icon?: IconName }) {
  const bg = { brand: C.brandSoft, blue: C.blueSoft, red: C.redSoft, green: C.greenSoft, purple: C.purpleSoft }[tone];
  const fg = { brand: '#7a5800', blue: C.blue, red: C.red, green: C.green, purple: C.purple }[tone];
  return (
    <View style={[s.note, { backgroundColor: bg }]}>
      <Icon name={icon} size={18} color={fg} />
      <Text style={{ flex: 1, color: C.ink, fontSize: 14, lineHeight: 20 }}>{children}</Text>
    </View>
  );
}

export function Avatar({ p, size = 40 }: { p?: Pick<Profile, 'name' | 'color'> | null; size?: number }) {
  const initials = (p?.name ?? '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: p?.color ?? C.faint, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

export function Thumb({ cat, path, size = 64, radius = 14, style }: { cat: string; path?: string | null; size?: number | '100%'; radius?: number; style?: StyleProp<ViewStyle> }) {
  const c = catOf(cat);
  const uri = photoUrl(path);
  const dims = size === '100%' ? { width: '100%' as const, aspectRatio: 4 / 3 } : { width: size, height: size };
  if (uri) return <Image source={{ uri }} style={[dims, { borderRadius: radius, backgroundColor: c.tint }]} resizeMode="cover" />;
  const iconSize = size === '100%' ? 72 : Math.max(22, size * 0.42);
  return (
    <View style={[dims, { borderRadius: radius, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Icon name={c.icon} size={iconSize} color="rgba(29,27,22,0.72)" />
    </View>
  );
}

export function Stars({ value, onChange, size = 30 }: { value: number; onChange?: (n: number) => void; size?: number }) {
  return (
    <Row gap={6}>
      {[1, 2, 3, 4, 5].map(n => (
        <Pressable key={n} onPress={() => onChange?.(n)} disabled={!onChange} accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}>
          <Icon name={n <= value ? 'star' : 'star-outline'} size={size} color={n <= value ? C.brandDark : C.faint} />
        </Pressable>
      ))}
    </Row>
  );
}

export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', padding: 28, gap: 8 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={30} color="#8a6400" />
      </View>
      <H3 style={{ textAlign: 'center' }}>{title}</H3>
      {text ? <P style={{ textAlign: 'center' }}>{text}</P> : null}
      {action}
    </View>
  );
}

export const s = StyleSheet.create({
  h1: { fontSize: 28, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  h2: { fontSize: 21, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  h3: { fontSize: 17, fontWeight: '700', color: C.ink },
  p: { fontSize: 15, color: C.muted, lineHeight: 21 },
  small: { fontSize: 13, color: C.muted, lineHeight: 18 },
  label: { fontSize: 13.5, fontWeight: '700', color: C.ink },
  screenHead: { flexDirection: 'row', alignItems: 'center', paddingTop: 6, paddingBottom: 2, gap: 10 },
  btn: { minHeight: 50, borderRadius: 14, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnSmall: { minHeight: 38, borderRadius: 11, paddingHorizontal: 12 },
  btnText: { fontSize: 16, fontWeight: '700' },
  card: { backgroundColor: C.card, borderRadius: 18, padding: 16, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, alignSelf: 'flex-start' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 38, borderRadius: 99, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 14, fontSize: 16, color: C.ink },
  step: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, alignItems: 'flex-start' },
  footer: { backgroundColor: C.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
});
