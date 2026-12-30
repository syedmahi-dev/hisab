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
  Vibration,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { digits, monthName } from './format';
import { useT } from './i18n';
import { Icon, type IconName } from './icons';
import type { Wallet } from './parser';
import { useColors } from './theme';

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
  const hasBangla = typeof children === 'string' && /[\u0980-\u09FF]/.test(children);
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      numberOfLines={lines}
      style={{
        color: color ?? (soft ? c.soft : c.ink),
        fontFamily: medium ? 'Geist_500Medium' : 'Geist_400Regular',
        fontSize: size,
        lineHeight: Math.round(size * (size > 20 ? 1.15 : 1.38)),
        letterSpacing: hasBangla ? 0 : size > 20 ? -size * 0.03 : -size * 0.008,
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
  color,
  strike,
  fit,
}: {
  paisa: number;
  size?: number;
  sign?: string;
  color?: string;
  strike?: boolean;
  fit?: boolean;
}) {
  const c = useColors();
  const textColor = strike ? c.soft : (color ?? c.ink);
  const symbolColor = strike ? c.soft : (color ?? c.soft);
  return (
    <Text
      maxFontSizeMultiplier={size > 30 ? 1.2 : 1.6}
      numberOfLines={1}
      adjustsFontSizeToFit={fit || size > 30}
      minimumFontScale={size > 30 ? 0.55 : 0.68}
      style={{
        color: textColor,
        fontFamily: strike ? 'Geist_400Regular' : 'Geist_500Medium',
        fontSize: size,
        lineHeight: Math.round(size * (size > 20 ? 1.15 : 1.38)),
        fontVariant: ['tabular-nums'],
        letterSpacing: size > 30 ? -size * 0.045 : -0.2,
        textDecorationLine: strike ? 'line-through' : 'none',
      }}
    >
      {sign}
      <Text style={{ color: symbolColor, opacity: color ? 0.8 : 1, fontFamily: 'AnekBangla_500Medium', fontSize: size * 0.74, letterSpacing: 0 }}>৳</Text>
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
  if (Platform.OS === 'android') return;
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
  hitSlop?: number | { top?: number; bottom?: number; left?: number; right?: number };
  style?: StyleProp<ViewStyle>;
};

export function Tap({ children, onPress, label, selected, disabled, hitSlop, style }: TapProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);
  const press = (toScale: number, toOpacity: number, duration: number) => {
    animRef.current?.stop();
    const anim = Animated.parallel([
      Animated.timing(scale, { toValue: toScale, duration, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(opacity, { toValue: toOpacity, duration, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]);
    animRef.current = anim;
    anim.start();
  };
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={onPress}
      onPressIn={() => {
        if (!disabled) press(0.975, 0.78, 65);
      }}
      onPressOut={() => {
        if (!disabled) press(1, 1, 110);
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
    <View style={[{ flexShrink: 1, borderRadius: radius }, Platform.OS === 'ios' ? { boxShadow } : undefined, style]}>
      <BlurView
        blurTarget={target ?? undefined}
        blurMethod={CAN_BLUR && blurReady ? 'dimezisBlurViewSdk31Plus' : 'none'}
        blurReductionFactor={4}
        intensity={sheet ? 68 : 58}
        tint={c.dark ? 'dark' : 'light'}
        style={{ flexShrink: 1, borderRadius: radius, borderWidth: 1, borderColor: c.edge, overflow: 'hidden' }}
      >
        <View style={[StyleSheet.absoluteFill, { backgroundColor: color }]} />
        {children}
      </BlurView>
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

const WALLET_MONOGRAM: Partial<Record<Wallet, string>> = {
  bkash: 'b',
  nagad: 'N',
  rocket: 'R',
};

// Crisp flat-tinted wallet badge (zero gradients) used on Home wallet balance cards.
export function WalletBadge({ wallet, size = 24 }: { wallet: Wallet; size?: number }) {
  const c = useColors();
  const tintMap: Record<Wallet, { bg: string; fg: string }> = {
    bkash: { bg: c.dark ? 'rgba(255,95,162,0.18)' : 'rgba(232,49,127,0.12)', fg: c.bkash },
    nagad: { bg: c.dark ? 'rgba(255,162,77,0.18)' : 'rgba(229,114,0,0.12)', fg: c.nagad },
    rocket: { bg: c.dark ? 'rgba(155,130,255,0.18)' : 'rgba(122,90,248,0.12)', fg: c.rocket },
    bank: { bg: c.dark ? 'rgba(152,162,179,0.18)' : 'rgba(94,107,128,0.12)', fg: c.bank },
    cash: { bg: c.dark ? 'rgba(142,142,147,0.18)' : 'rgba(124,133,152,0.12)', fg: c.cash },
  };
  const letter = WALLET_MONOGRAM[wallet];
  const { bg, fg } = tintMap[wallet];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 3,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {letter ? (
        <Text
          style={{
            color: fg,
            fontFamily: 'Geist_500Medium',
            fontSize: Math.round(size * 0.56),
            includeFontPadding: false,
          }}
        >
          {letter}
        </Text>
      ) : (
        <WalletMark wallet={wallet} size={Math.round(size * 0.44)} />
      )}
    </View>
  );
}

export function Tile({ tone, size = 40, children }: { tone?: { fg: string; bg: string }; size?: number; children?: ReactNode }) {
  const c = useColors();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 3,
        borderWidth: tone ? 0 : 1,
        borderColor: c.edge,
        backgroundColor: tone ? tone.bg : c.tile,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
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

// Bespoke sliding-pill segmented control driven entirely on the native thread.
export function Segmented<V extends string>({
  options,
  value,
  onChange,
  compact,
}: {
  options: readonly (readonly [V, string])[];
  value: V;
  onChange: (value: V) => void;
  compact?: boolean;
}) {
  const c = useColors();
  const [innerWidth, setInnerWidth] = useState(0);
  const selectedIndex = Math.max(0, options.findIndex(([id]) => id === value));
  const slide = useRef(new Animated.Value(selectedIndex)).current;

  useEffect(() => {
    Animated.spring(slide, {
      toValue: selectedIndex,
      stiffness: 400,
      damping: 32,
      mass: 0.75,
      useNativeDriver: true,
    }).start();
  }, [selectedIndex, slide]);

  const count = options.length;
  const pillWidth = innerWidth > 0 && count > 0 ? innerWidth / count : 0;
  const radius = compact ? 13 : 16;

  return (
    <View
      style={{
        padding: 4,
        borderRadius: radius,
        backgroundColor: c.fill,
      }}
    >
      <View
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && Math.abs(w - innerWidth) > 0.5) setInnerWidth(w);
        }}
        style={{ flexDirection: 'row', position: 'relative' }}
      >
        {pillWidth > 0 && count > 1 && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 0,
              width: pillWidth,
              borderRadius: radius - 4,
              borderWidth: 1,
              borderColor: c.edge,
              backgroundColor: c.panel,
              transform: [
                {
                  translateX: slide.interpolate({
                    inputRange: [0, count - 1],
                    outputRange: [0, pillWidth * (count - 1)],
                  }),
                },
              ],
            }}
          />
        )}
        {options.map(([id, name]) => {
          const on = id === value;
          return (
            <Tap
              key={id}
              label={name}
              selected={on}
              onPress={() => {
                if (!on && Platform.OS === 'android') Vibration.vibrate(5);
                onChange(id);
              }}
              style={{
                flex: 1,
                minHeight: compact ? 34 : 38,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 8,
                borderRadius: radius - 4,
              }}
            >
              <T size={compact ? 12.5 : 13} medium={on} color={on ? c.ink : c.soft} lines={1}>
                {name}
              </T>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

// Bespoke tactile pill toggle with spring thumb, press squish, and smooth state tint.
export function Toggle({
  value,
  onChange,
  label,
  disabled,
  accent,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  accent?: string;
}) {
  const c = useColors();
  const progress = useRef(new Animated.Value(value ? 1 : 0)).current;
  const press = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(progress, {
      toValue: value ? 1 : 0,
      stiffness: 420,
      damping: 30,
      mass: 0.72,
      useNativeDriver: false,
    }).start();
  }, [value, progress]);

  const onColor = accent ?? c.positive;
  const trackBg = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [c.empty, onColor],
  });
  const thumbX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [3, 23],
  });
  const thumbScaleX = press.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.16],
  });
  const thumbScaleY = press.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.92],
  });

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPressIn={() => {
        if (!disabled) {
          Animated.timing(press, { toValue: 1, duration: 75, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
        }
      }}
      onPressOut={() => {
        Animated.spring(press, { toValue: 0, stiffness: 360, damping: 24, useNativeDriver: true }).start();
      }}
      onPress={() => {
        if (disabled) return;
        if (Platform.OS === 'android') Vibration.vibrate(8);
        onChange(!value);
      }}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <Animated.View
        style={{
          width: 50,
          height: 30,
          borderRadius: 15,
          backgroundColor: trackBg,
          justifyContent: 'center',
        }}
      >
        <Animated.View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: '#FFFFFF',
            transform: [{ translateX: thumbX }],
            shadowColor: '#000000',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.18,
            shadowRadius: 2,
            elevation: 2,
          }}
        >
          <Animated.View
            style={{
              flex: 1,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              transform: [{ scaleX: thumbScaleX }, { scaleY: thumbScaleY }],
            }}
          />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

// Compact animated status pill (e.g. ON / OFF) that pops softly when text/tone updates.
export function StatusPill({
  label,
  tone = 'muted',
}: {
  label: string;
  tone?: 'positive' | 'negative' | 'warning' | 'info' | 'muted';
}) {
  const c = useColors();
  const pop = useRef(new Animated.Value(1)).current;
  const firstRef = useRef(true);

  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    pop.setValue(0.86);
    Animated.spring(pop, {
      toValue: 1,
      stiffness: 380,
      damping: 22,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [label, tone, pop]);

  const colors =
    tone === 'positive'
      ? { bg: c.positiveSoft, fg: c.positive }
      : tone === 'negative'
        ? { bg: c.negativeSoft, fg: c.negative }
        : tone === 'warning'
          ? { bg: c.warningSoft, fg: c.warning }
          : tone === 'info'
            ? { bg: c.infoSoft, fg: c.info }
            : { bg: c.fill, fg: c.soft };

  return (
    <Animated.View
      style={{
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 99,
        backgroundColor: colors.bg,
        transform: [{ scale: pop }],
      }}
    >
      <T size={11} medium color={colors.fg} lines={1}>
        {label}
      </T>
    </Animated.View>
  );
}

// Smooth GPU fade + slide entrance for conditional panels, banners, and inline status text.
export function Reveal({ children, offset = -6, duration = 180 }: { children: ReactNode; offset?: number; duration?: number }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [anim, duration]);
  return (
    <Animated.View
      style={{
        opacity: anim,
        transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [offset, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

export function Banner(props: {
  icon: IconName;
  title: string;
  text: string;
  action: string;
  badge?: string;
  tone?: 'warning' | 'info';
  onPress: () => void;
  onDismiss?: () => void;
}) {
  const c = useColors();
  const tileTone =
    props.tone === 'warning'
      ? { fg: c.warning, bg: c.warningSoft }
      : props.tone === 'info'
        ? { fg: c.info, bg: c.infoSoft }
        : undefined;
  return (
    <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 24 }}>
      <View style={{ flexShrink: 0 }}>
        <Tile size={40} tone={tileTone}>
          <Icon name={props.icon} size={19} color={tileTone?.fg ?? c.ink} />
        </Tile>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ flexShrink: 1 }}>
            <T size={14} medium lines={1}>
              {props.title}
            </T>
          </View>
          {props.badge && <StatusPill label={props.badge} tone="muted" />}
        </View>
        <T size={12.5} soft lines={2}>
          {props.text}
        </T>
      </View>
      <View style={{ flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
        <Button small onPress={props.onPress}>
          {props.action}
        </Button>
        {props.onDismiss && (
          <Tap
            label={`Dismiss ${props.title}`}
            hitSlop={8}
            onPress={props.onDismiss}
            style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="close" size={16} color={c.soft} />
          </Tap>
        )}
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
  const str = useT();
  const arrow: ViewStyle = { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Tap label="Choose a month" onPress={onOpen} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 }}>
        <T size={16} medium>
          {month === null ? str.allTime : monthName(month)}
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
  const str = useT();
  const { left, right, bottom } = useSafeAreaInsets();
  const { tablet, dockMax } = useLayout();
  const labels: Record<Tab, string> = { home: str.home, in: str.moneyIn, out: str.moneyOut };
  const [innerWidth, setInnerWidth] = useState(0);
  const pillIndex = useRef(new Animated.Value(TABS.findIndex(([id]) => id === tab))).current;

  useEffect(() => {
    const idx = TABS.findIndex(([id]) => id === tab);
    Animated.spring(pillIndex, {
      toValue: idx,
      stiffness: 380,
      damping: 32,
      mass: 0.8,
      useNativeDriver: true,
    }).start();
  }, [tab, pillIndex]);

  const pillWidth = innerWidth > 0 ? innerWidth / TABS.length : 0;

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
          <View style={{ padding: 5 }}>
            <View
              onLayout={(e) => {
                const w = e.nativeEvent.layout.width;
                if (w > 0 && w !== innerWidth) setInnerWidth(w);
              }}
              style={{ flexDirection: 'row', position: 'relative' }}
            >
              {pillWidth > 0 && (
                <Animated.View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: 0,
                    width: pillWidth,
                    borderRadius: 28,
                    backgroundColor: c.fill,
                    transform: [
                      {
                        translateX: pillIndex.interpolate({
                          inputRange: [0, TABS.length - 1],
                          outputRange: [0, pillWidth * (TABS.length - 1)],
                        }),
                      },
                    ],
                  }}
                />
              )}
              {TABS.map(([id]) => {
                const name = labels[id];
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
  const dragVal = useRef(0);
  const scrollY = useRef(0);
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const maxHeight = Math.max(240, height - top - bottom - 24);

  const dismiss = useRef(() => {
    if (closing.current) return;
    closing.current = true;
    const endDrag = Math.max(tablet ? 28 : 110, dragVal.current + (tablet ? 28 : 130));
    Animated.parallel([
      Animated.timing(up, { toValue: 0, duration: 170, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(dragY, { toValue: endDrag, duration: 170, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start(() => onCloseRef.current());
  }).current;

  const onDragMove = (_: unknown, g: { dy: number }) => {
    const next = g.dy > 0 ? g.dy : g.dy * 0.18;
    dragVal.current = next;
    dragY.setValue(next);
  };
  const onDragEnd = (_: unknown, g: { dy: number; vy: number }) => {
    if (g.dy > 90 || g.vy > 0.75) {
      dismiss();
    } else {
      dragVal.current = 0;
      Animated.spring(dragY, { toValue: 0, damping: 28, stiffness: 360, mass: 0.8, useNativeDriver: true }).start();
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
    Animated.timing(up, {
      toValue: 1,
      duration: 230,
      easing: Easing.out(Easing.cubic),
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
  // Pure GPU translateY (no offscreen alpha saveLayer or hardware-texture re-rasterization over BlurView).
  const translateY = Animated.add(
    up.interpolate({ inputRange: [0, 1], outputRange: [tablet ? 30 : 96, 0] }),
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
