import { BlurView } from 'expo-blur';
import { type ComponentRef, createContext, type ReactNode, type RefObject, useContext, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  KeyboardAvoidingView,
  LayoutAnimation,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  type StyleProp,
  StyleSheet,
  Text,
  UIManager,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { digits, monthName } from './format';
import { Icon, type IconName } from './icons';
import type { Wallet } from './parser';
import { type Shares, useColors } from './theme';

// ---------- Layout ----------

export function useLayout() {
  const { width, height } = useWindowDimensions();
  const tablet = width >= 600;
  return { width, height, tablet, contentMax: 720, narrowMax: 520, sheetMax: 500, dockMax: 460 };
}

// ---------- Text ----------

type TextProps = {
  children: ReactNode;
  size?: number;
  medium?: boolean;
  soft?: boolean;
  color?: string;
  lines?: number;
  center?: boolean;
  right?: boolean;
};

export function T({ children, size = 15, medium, soft, color, lines, center, right }: TextProps) {
  const c = useColors();
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      numberOfLines={lines}
      style={{
        color: color ?? (soft ? c.soft : c.ink),
        fontFamily: medium ? 'Geist_500Medium' : 'Geist_400Regular',
        fontSize: size,
        lineHeight: Math.round(size * (size > 20 ? 1.15 : 1.38)),
        letterSpacing: size > 20 ? -size * 0.03 : -size * 0.008,
        textAlign: center ? 'center' : right ? 'right' : 'left',
      }}
    >
      {children}
    </Text>
  );
}

export function Money({
  paisa,
  size = 15,
  sign = '',
  strike,
  fit,
}: {
  paisa: number;
  size?: number;
  sign?: string;
  strike?: boolean;
  fit?: boolean;
}) {
  const c = useColors();
  return (
    <Text
      maxFontSizeMultiplier={size > 30 ? 1.2 : 1.6}
      numberOfLines={1}
      adjustsFontSizeToFit={fit || size > 30}
      minimumFontScale={size > 30 ? 0.55 : 0.68}
      style={{
        color: strike ? c.soft : c.ink,
        fontFamily: strike ? 'Geist_400Regular' : 'Geist_500Medium',
        fontSize: size,
        lineHeight: Math.round(size * (size > 20 ? 1.15 : 1.38)),
        fontVariant: ['tabular-nums'],
        letterSpacing: size > 30 ? -size * 0.045 : -0.2,
        textDecorationLine: strike ? 'line-through' : 'none',
      }}
    >
      {sign}
      <Text style={{ color: c.soft, fontFamily: 'AnekBangla_500Medium', fontSize: size * 0.74, letterSpacing: 0 }}>৳</Text>
      {digits(paisa)}
    </Text>
  );
}

// ---------- Motion ----------

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  try {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  } catch {}
}

export function animateLayout() {
  LayoutAnimation.configureNext({
    duration: 200,
    create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
    update: { type: LayoutAnimation.Types.easeInEaseOut },
    delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  });
}

// ---------- Touch, panels and glass ----------

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type TapProps = {
  children: ReactNode;
  onPress: () => void;
  label?: string;
  selected?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Tap({ children, onPress, label, selected, disabled, style }: TapProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const press = (toScale: number, toOpacity: number) => {
    Animated.parallel([
      Animated.spring(scale, { toValue: toScale, speed: 36, bounciness: 4, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: toOpacity, duration: 90, useNativeDriver: true }),
    ]).start();
  };
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => {
        if (!disabled) press(0.975, 0.72);
      }}
      onPressOut={() => {
        if (!disabled) press(1, 1);
      }}
      style={[style, { opacity: disabled ? 0.35 : opacity, transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[{ backgroundColor: c.panel, borderColor: c.edge, borderWidth: 1, borderRadius: 26 }, style]}>
      {children}
    </View>
  );
}

// The view that the glass blurs. App.tsx fills it.
export const BlurTarget = createContext<RefObject<ComponentRef<typeof View> | null> | null>(null);
const CAN_BLUR = Platform.OS === 'ios' || (Platform.OS === 'android' && Platform.Version >= 31);

type GlassProps = { children: ReactNode; radius: number; sheet?: boolean; style?: StyleProp<ViewStyle> };

export function Glass({ children, radius, sheet, style }: GlassProps) {
  const c = useColors();
  const target = useContext(BlurTarget);
  const [blurReady, setBlurReady] = useState(false);
  useEffect(() => {
    if (!CAN_BLUR) return;
    const frame = requestAnimationFrame(() => setBlurReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const color = CAN_BLUR ? (sheet ? c.sheet : c.bar) : c.solid;
  const boxShadow = sheet ? '0px 24px 60px rgba(10,14,28,0.30)' : '0px 14px 34px rgba(10,14,28,0.16)';
  return (
    <View style={[{ flexShrink: 1, borderRadius: radius, boxShadow }, style]}>
      <BlurView
        blurTarget={target ?? undefined}
        blurMethod={CAN_BLUR && blurReady ? 'dimezisBlurViewSdk31Plus' : 'none'}
        blurReductionFactor={2}
        intensity={sheet ? 90 : 80}
        tint={c.dark ? 'dark' : 'light'}
        style={{ flexShrink: 1, borderRadius: radius, borderWidth: 1, borderColor: c.edge, overflow: 'hidden' }}
      >
        <View style={[StyleSheet.absoluteFill, { backgroundColor: color }]} />
        {children}
      </BlurView>
    </View>
  );
}

// ---------- Light behind the glass ----------

const LIGHTS = [
  ['bkash', 0.14, 0.15, '#FF4F93'],
  ['nagad', 0.72, 0.03, '#FFA24D'],
  ['rocket', 0.96, 0.38, '#8364FF'],
] as const;
const GlowCircle = Animated.createAnimatedComponent(Circle);

function Light({ name, x, y, size }: { name: string; x: number; y: number; size: number }) {
  const targetR = Math.max(1, size);
  const targetOpacity = size > 0 ? 1 : 0;
  const r = useRef(new Animated.Value(targetR)).current;
  const opacity = useRef(new Animated.Value(targetOpacity)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(r, { toValue: targetR, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.timing(opacity, { toValue: targetOpacity, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
    ]).start();
  }, [r, opacity, targetR, targetOpacity]);
  return <GlowCircle cx={x} cy={y} r={r} opacity={opacity} fill={`url(#${name})`} />;
}

// Each wallet has one light. It grows with that wallet's share of the money on the screen.
export function Lights({ shares }: { shares: Shares }) {
  const c = useColors();
  const { width, height } = useWindowDimensions();
  if (width <= 0 || height <= 0) return null;
  const total = shares.bkash + shares.nagad + shares.rocket;
  const scale = Math.min(1.65, Math.max(1, width / 440));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Defs>
          {LIGHTS.map(([name, , , color]) => (
            <RadialGradient key={name} id={name} cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
              <Stop offset="0" stopColor={color} stopOpacity={c.glow} />
              <Stop offset="0.5" stopColor={color} stopOpacity={c.glow * 0.62} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {LIGHTS.map(([name, x, y]) => (
          <Light
            key={name}
            name={name}
            x={width * x}
            y={height * y}
            size={shares[name] > 0 && total > 0 ? (110 + 160 * Math.sqrt(shares[name] / total)) * scale : 0}
          />
        ))}
      </Svg>
    </View>
  );
}

// ---------- Small parts ----------

const MARKS: Record<Wallet, string> = {
  bkash: 'M0 5A5 5 0 1 0 10 5A5 5 0 1 0 0 5Z',
  nagad: 'M2.6 0.6H7.4A2 2 0 0 1 9.4 2.6V7.4A2 2 0 0 1 7.4 9.4H2.6A2 2 0 0 1 0.6 7.4V2.6A2 2 0 0 1 2.6 0.6Z',
  rocket: 'M5 0L10 5L5 10L0 5Z',
  bank: 'M5 0.5L9.2 3V7L5 9.5L0.8 7V3Z',
  cash: 'M1.2 5A3.8 3.8 0 1 0 8.8 5A3.8 3.8 0 1 0 1.2 5Z',
};

export function WalletMark({ wallet, size = 8 }: { wallet: Wallet; size?: number }) {
  const c = useColors();
  const ring = wallet === 'cash';
  return (
    <Svg width={size} height={size} viewBox="0 0 10 10">
      <Path d={MARKS[wallet]} fill={ring ? 'none' : c[wallet]} stroke={ring ? c.cash : 'none'} strokeWidth={2.4} />
    </Svg>
  );
}

export function Tile({ wallet, size = 40, children }: { wallet?: Wallet; size?: number; children?: ReactNode }) {
  const c = useColors();
  const lit = wallet && wallet !== 'cash' && wallet !== 'bank' ? c[wallet] : null;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 3,
        borderWidth: 1,
        borderColor: c.edge,
        backgroundColor: c.tile,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {lit && size > 0 && (
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="lit" cx="84%" cy="92%" r="78%" fx="84%" fy="92%">
              <Stop offset="0" stopColor={lit} stopOpacity={0.7} />
              <Stop offset="1" stopColor={lit} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={size} height={size} fill="url(#lit)" />
        </Svg>
      )}
      {children}
    </View>
  );
}

export function Logo({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="26 26 56 56">
      <Rect x={28} y={50} width={20} height={28} rx={10} fill="#FFA24D" />
      <Rect x={44} y={30} width={20} height={48} rx={10} fill="#FF4F93" fillOpacity={0.88} />
      <Rect x={60} y={40} width={20} height={38} rx={10} fill="#7C5CFF" fillOpacity={0.88} />
    </Svg>
  );
}

export function Pill({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        borderRadius: 99,
        borderWidth: 1,
        borderColor: c.edge,
        backgroundColor: c.panel,
        paddingHorizontal: 10,
        paddingVertical: 4,
      }}
    >
      <T size={12.5}>{children}</T>
    </View>
  );
}

type ButtonProps = { children: string; onPress: () => void; icon?: IconName; quiet?: boolean; small?: boolean };

export function Button({ children, onPress, icon, quiet, small }: ButtonProps) {
  const c = useColors();
  const color = quiet ? c.ink : c.onButton;
  return (
    <Tap
      label={children}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        minHeight: small ? 40 : 52,
        paddingHorizontal: small ? 14 : 18,
        borderRadius: 26,
        borderWidth: quiet ? 1 : 0,
        borderColor: c.edge,
        backgroundColor: quiet ? c.tile : c.button,
      }}
    >
      {icon && <Icon name={icon} size={small ? 17 : 19} color={color} />}
      <T size={small ? 13.5 : 15.5} medium color={color}>
        {children}
      </T>
    </Tap>
  );
}

type ChipsProps<V extends string> = {
  options: readonly (readonly [V, string])[];
  value: V;
  onChange: (value: V) => void;
};

export function Chips<V extends string>({ options, value, onChange }: ChipsProps<V>) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {options.map(([id, name]) => {
        const on = id === value;
        return (
          <Tap
            key={id}
            label={name}
            selected={on}
            onPress={() => onChange(id)}
            style={{
              minHeight: 40,
              justifyContent: 'center',
              paddingHorizontal: 14,
              borderRadius: 99,
              borderWidth: 1,
              borderColor: on ? c.button : c.edge,
              backgroundColor: on ? c.button : c.panel,
            }}
          >
            <T size={13.5} medium={on} color={on ? c.onButton : c.ink}>
              {name}
            </T>
          </Tap>
        );
      })}
    </View>
  );
}

export function Banner(props: { icon: IconName; title: string; text: string; action: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 22 }}>
      <View style={{ flexShrink: 0 }}>
        <Tile size={38}>
          <Icon name={props.icon} size={20} color={c.ink} />
        </Tile>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={14} medium>
          {props.title}
        </T>
        <T size={13} soft>
          {props.text}
        </T>
      </View>
      <View style={{ flexShrink: 0 }}>
        <Button small onPress={props.onPress}>
          {props.action}
        </Button>
      </View>
    </Panel>
  );
}

export function Step({ n, title, text }: { n: number; title: string; text: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
      <View
        style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.button, alignItems: 'center', justifyContent: 'center' }}
      >
        <T size={14} medium color={c.onButton}>
          {n}
        </T>
      </View>
      <View style={{ flex: 1 }}>
        <T medium>{title}</T>
        <T size={13} soft>
          {text}
        </T>
      </View>
    </View>
  );
}

export function Fact({ label, first, grow, children }: { label: string; first?: boolean; grow?: boolean; children: ReactNode }) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 44,
        paddingVertical: grow ? 2 : 6,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: c.hair,
      }}
    >
      <View style={{ flexShrink: 0, maxWidth: '46%' }}>
        <T soft>{label}</T>
      </View>
      <View style={{ flex: grow ? 1 : undefined, flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 7 }}>
        {children}
      </View>
    </View>
  );
}

type MonthBarProps = {
  month: number | null;
  first: number;
  last: number;
  onChange: (month: number) => void;
  onOpen: () => void;
};

export function MonthBar({ month, first, last, onChange, onOpen }: MonthBarProps) {
  const c = useColors();
  const arrow: ViewStyle = { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Tap label="Choose a month" onPress={onOpen} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 }}>
        <T size={16} medium>
          {month === null ? 'All time' : monthName(month)}
        </T>
        <Icon name="down" size={17} color={c.ink} />
      </Tap>
      {month !== null && (
        <View style={{ flexDirection: 'row' }}>
          <Tap label="Previous month" disabled={month <= first} onPress={() => onChange(month - 1)} style={arrow}>
            <Icon name="previous" size={19} color={c.ink} />
          </Tap>
          <Tap label="Next month" disabled={month >= last} onPress={() => onChange(month + 1)} style={arrow}>
            <Icon name="next" size={19} color={c.ink} />
          </Tap>
        </View>
      )}
    </View>
  );
}

// ---------- Tab bar and sheet ----------

export type Tab = 'home' | 'in' | 'out';
const TABS: [Tab, string][] = [
  ['home', 'Home'],
  ['in', 'Money in'],
  ['out', 'Money out'],
];

export function TopScrim() {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scrimHeight = top + 22;
  if (width <= 0 || scrimHeight <= 0) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: scrimHeight }}>
      <Svg width={width} height={scrimHeight}>
        <Defs>
          <LinearGradient id="top-scrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.base} stopOpacity={1} />
            <Stop offset="0.58" stopColor={c.base} stopOpacity={0.96} />
            <Stop offset="0.82" stopColor={c.base} stopOpacity={0.48} />
            <Stop offset="1" stopColor={c.base} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={scrimHeight} fill="url(#top-scrim)" />
      </Svg>
    </View>
  );
}

export function TabBar({ tab, onTab, onAdd }: { tab: Tab; onTab: (tab: Tab) => void; onAdd: () => void }) {
  const c = useColors();
  const { left, right, bottom } = useSafeAreaInsets();
  const { tablet, dockMax } = useLayout();
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: Math.max(13, left + 8),
        right: Math.max(13, right + 8),
        bottom: Math.max(tablet ? 20 : 13, bottom + 4),
        alignItems: 'center',
      }}
    >
      <View style={{ width: '100%', maxWidth: tablet ? dockMax : undefined, flexDirection: 'row', gap: 8, alignItems: 'stretch' }}>
        <Glass radius={33} style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', padding: 5 }}>
            {TABS.map(([id, name]) => {
              const on = id === tab;
              return (
                <Tap
                  key={id}
                  label={name}
                  selected={on}
                  onPress={() => onTab(id)}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 2,
                    paddingVertical: 8,
                    borderRadius: 28,
                    backgroundColor: on ? c.fill : 'transparent',
                  }}
                >
                  <Icon name={id} color={on ? c.ink : c.soft} />
                  <T size={11.5} medium={on} color={on ? c.ink : c.soft} lines={1}>
                    {name}
                  </T>
                </Tap>
              );
            })}
          </View>
        </Glass>
        <Tap
          label="Add entry"
          onPress={onAdd}
          style={{
            minWidth: 62,
            minHeight: 62,
            paddingHorizontal: 14,
            borderRadius: 99,
            backgroundColor: c.button,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="plus" size={26} color={c.onButton} />
        </Tap>
      </View>
    </View>
  );
}

export function Sheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const c = useColors();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { height, tablet, sheetMax } = useLayout();
  const up = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const scrollY = useRef(0);
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const maxHeight = Math.max(240, height - top - bottom - 24);

  const dismiss = useRef(() => {
    if (closing.current) return;
    closing.current = true;
    Animated.parallel([
      Animated.timing(up, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(dragY, { toValue: 180, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(() => onCloseRef.current());
  }).current;

  const onDragMove = (_: unknown, g: { dy: number }) => {
    dragY.setValue(g.dy > 0 ? g.dy : g.dy * 0.18);
  };
  const onDragEnd = (_: unknown, g: { dy: number; vy: number }) => {
    if (g.dy > 90 || g.vy > 0.75) {
      dismiss();
    } else {
      Animated.spring(dragY, { toValue: 0, damping: 22, stiffness: 280, useNativeDriver: true }).start();
    }
  };

  const handlePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
      onPanResponderMove: onDragMove,
      onPanResponderRelease: onDragEnd,
      onPanResponderTerminate: onDragEnd,
    }),
  ).current;

  const bodyPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => !tablet && scrollY.current <= 0 && g.dy > 8 && g.dy > Math.abs(g.dx) * 1.2,
      onPanResponderMove: onDragMove,
      onPanResponderRelease: onDragEnd,
      onPanResponderTerminate: onDragEnd,
    }),
  ).current;

  useEffect(() => {
    Animated.spring(up, {
      toValue: 1,
      damping: 22,
      stiffness: 240,
      mass: 0.9,
      useNativeDriver: true,
    }).start();
  }, [up]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => sub.remove();
  }, [dismiss]);

  const backdropOpacity = Animated.multiply(
    up,
    dragY.interpolate({ inputRange: [0, 320], outputRange: [1, 0], extrapolate: 'clamp' }),
  );
  const translateY = Animated.add(
    up.interpolate({ inputRange: [0, 1], outputRange: [tablet ? 28 : 80, 0] }),
    dragY,
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.dim, opacity: backdropOpacity }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={dismiss} style={{ flex: 1 }} />
      </Animated.View>
      <View
        pointerEvents="box-none"
        style={{
          flex: 1,
          justifyContent: tablet ? 'center' : 'flex-end',
          alignItems: 'center',
          paddingTop: top + 12,
          paddingBottom: tablet ? Math.max(20, bottom + 12) : 8,
          paddingLeft: Math.max(tablet ? 20 : 8, left + 8),
          paddingRight: Math.max(tablet ? 20 : 8, right + 8),
        }}
      >
        <Animated.View
          {...bodyPan.panHandlers}
          style={{
            width: '100%',
            maxWidth: tablet ? sheetMax : undefined,
            maxHeight,
            flexShrink: 1,
            transform: [{ translateY }],
          }}
        >
          <Glass radius={30} sheet>
            {!tablet && (
              <View {...handlePan.panHandlers} style={{ paddingTop: 10, paddingBottom: 10, alignItems: 'center' }}>
                <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: c.faint }} />
              </View>
            )}
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={(e) => {
                scrollY.current = e.nativeEvent.contentOffset.y;
              }}
              style={{ flexShrink: 1 }}
              contentContainerStyle={{
                gap: 12,
                padding: tablet ? 20 : 14,
                paddingTop: tablet ? 20 : 2,
                paddingBottom: tablet ? 20 : 14 + bottom,
              }}
            >
              {children}
            </ScrollView>
          </Glass>
        </Animated.View>
      </View>
    </KeyboardAvoidingView>
  );
}
