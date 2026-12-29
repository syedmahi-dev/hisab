import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Platform, StyleSheet, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LockGlyph } from '../components/LockGlyph';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { useColors } from '../theme';
import { T, Tap } from '../ui';

const KEYS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'del'],
] as const;

export type PinFlow = 'unlock' | 'setup' | 'change' | 'disable';
type Phase = 'verifyCurrent' | 'enterNew' | 'confirmNew' | 'success' | 'cooldown';

type Props = {
  mode: PinFlow;
  verifyPin?: (pin: string) => boolean;
  getLockoutUntil?: () => number;
  recordAttempt?: (ok: boolean) => { lockedUntil: number; triesLeft: number };
  biometric?: boolean;
  onBiometric?: () => Promise<boolean>;
  onSuccess: (pin: string) => void;
  onCancel?: () => void;
};

export function PinLock({
  mode,
  verifyPin,
  getLockoutUntil,
  recordAttempt,
  biometric,
  onBiometric,
  onSuccess,
  onCancel,
}: Props) {
  const c = useColors();
  const str = useT();
  const { top, bottom } = useSafeAreaInsets();

  const initialPhase = (): Phase => {
    if (mode === 'setup') return 'enterNew';
    if ((getLockoutUntil?.() ?? 0) > Date.now()) return 'cooldown';
    return 'verifyCurrent';
  };

  const [phase, setPhase] = useState<Phase>(initialPhase);
  const [digits, setDigits] = useState('');
  const [firstPin, setFirstPin] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [cooldownSec, setCooldownSec] = useState(() => {
    const rem = Math.ceil(((getLockoutUntil?.() ?? 0) - Date.now()) / 1000);
    return rem > 0 ? rem : 0;
  });

  const busyRef = useRef(false);
  const bioBusyRef = useRef(false);
  const closingRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const overlayAnim = useRef(new Animated.Value(0)).current;
  const overlayScale = useRef(new Animated.Value(0.985)).current;
  const stepAnim = useRef(new Animated.Value(1)).current;
  const successAnim = useRef(new Animated.Value(1)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const bioPulse = useRef(new Animated.Value(0)).current;
  const dotScales = useRef([
    new Animated.Value(1),
    new Animated.Value(1),
    new Animated.Value(1),
    new Animated.Value(1),
  ]).current;

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(overlayAnim, {
        toValue: 1,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(overlayScale, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
    return () => {
      for (const id of timersRef.current) clearTimeout(id);
      timersRef.current = [];
    };
  }, [overlayAnim, overlayScale]);

  const exitAndRun = useCallback(
    (cb: () => void, zoomOut = false) => {
      if (closingRef.current) return;
      closingRef.current = true;
      Animated.parallel([
        Animated.timing(overlayAnim, {
          toValue: 0,
          duration: zoomOut ? 210 : 165,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(overlayScale, {
          toValue: zoomOut ? 1.035 : 0.985,
          duration: zoomOut ? 210 : 165,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => cb());
    },
    [overlayAnim, overlayScale],
  );

  const dismissCancel = useCallback(() => {
    if (!onCancel || closingRef.current) return;
    exitAndRun(onCancel);
  }, [onCancel, exitAndRun]);

  // Handle hardware Back cleanly for setup / change / disable overlays.
  useEffect(() => {
    if (mode === 'unlock') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismissCancel();
      return true;
    });
    return () => sub.remove();
  }, [mode, dismissCancel]);

  // Live 1s countdown during cooldown phase.
  useEffect(() => {
    if (phase !== 'cooldown') return;
    const update = () => {
      const rem = Math.ceil(((getLockoutUntil?.() ?? 0) - Date.now()) / 1000);
      if (rem <= 0) {
        setCooldownSec(0);
        setError('');
        setPhase('verifyCurrent');
      } else {
        setCooldownSec(rem);
      }
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [phase, getLockoutUntil]);

  const transitionToPhase = useCallback(
    (next: Phase) => {
      setPhase(next);
      stepAnim.setValue(0);
      Animated.timing(stepAnim, {
        toValue: 1,
        duration: 190,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    },
    [stepAnim],
  );

  const finishSuccess = useCallback(
    (pin: string) => {
      busyRef.current = true;
      setError('');
      setPhase('success');
      if (Platform.OS === 'android') Vibration.vibrate([0, 10, 36, 14]);
      successAnim.setValue(0.88);
      Animated.spring(successAnim, {
        toValue: 1,
        damping: 16,
        stiffness: 280,
        mass: 0.78,
        useNativeDriver: true,
      }).start();
      schedule(() => {
        exitAndRun(() => onSuccess(pin), true);
      }, mode === 'unlock' ? 420 : 480);
    },
    [successAnim, schedule, exitAndRun, onSuccess],
  );

  const runBiometric = useCallback(async () => {
    if (!biometric || !onBiometric || phase !== 'verifyCurrent' || busyRef.current || bioBusyRef.current || closingRef.current) {
      return;
    }
    bioBusyRef.current = true;
    try {
      const ok = await onBiometric();
      if (ok && !closingRef.current) {
        recordAttempt?.(true);
        finishSuccess('');
      }
    } finally {
      bioBusyRef.current = false;
    }
  }, [biometric, onBiometric, phase, recordAttempt, finishSuccess]);

  const autoBioRef = useRef(false);
  useEffect(() => {
    if (autoBioRef.current || mode !== 'unlock' || !biometric || phase !== 'verifyCurrent') return;
    autoBioRef.current = true;
    schedule(() => {
      runBiometric();
    }, 220);
  }, [mode, biometric, phase, schedule, runBiometric]);

  useEffect(() => {
    if (mode !== 'unlock' || !biometric || phase !== 'verifyCurrent') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bioPulse, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(bioPulse, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [mode, biometric, phase, bioPulse]);

  const popDot = useCallback(
    (index: number) => {
      const v = dotScales[index];
      if (!v) return;
      v.setValue(0.8);
      Animated.sequence([
        Animated.timing(v, { toValue: 1.18, duration: 75, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 1, duration: 95, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]).start();
    },
    [dotScales],
  );

  const triggerShake = useCallback(
    (message: string) => {
      setError(message);
      setDigits('');
      if (Platform.OS === 'android') Vibration.vibrate(24);
      shake.setValue(0);
      Animated.sequence([
        Animated.timing(shake, { toValue: 12, duration: 50, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(shake, { toValue: -12, duration: 50, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 8, duration: 45, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0, duration: 45, easing: Easing.linear, useNativeDriver: true }),
      ]).start();
    },
    [shake],
  );

  const handleDigit = (key: string) => {
    if (key === '' || busyRef.current || closingRef.current || phase === 'cooldown' || phase === 'success') return;
    if (key === 'del') {
      setDigits((prev) => prev.slice(0, -1));
      setError('');
      return;
    }
    if (digits.length >= 4) return;
    const next = digits + key;
    if (Platform.OS === 'android') Vibration.vibrate(6);
    popDot(next.length - 1);
    setDigits(next);
    setError('');
    if (next.length < 4) return;

    busyRef.current = true;
    schedule(() => {
      if (phase === 'verifyCurrent') {
        const ok = verifyPin?.(next) ?? false;
        const result = recordAttempt ? recordAttempt(ok) : { lockedUntil: 0, triesLeft: 5 };
        if (ok) {
          setDigits('');
          if (mode === 'unlock' || mode === 'disable') {
            finishSuccess(next);
          } else {
            busyRef.current = false;
            transitionToPhase('enterNew');
          }
          return;
        }
        if (result.lockedUntil > Date.now()) {
          setDigits('');
          setCooldownSec(Math.max(1, Math.ceil((result.lockedUntil - Date.now()) / 1000)));
          setError('');
          busyRef.current = false;
          transitionToPhase('cooldown');
          return;
        }
        busyRef.current = false;
        triggerShake(recordAttempt ? str.triesLeft(result.triesLeft) : str.wrongPin);
        return;
      }

      if (phase === 'enterNew') {
        setFirstPin(next);
        setDigits('');
        busyRef.current = false;
        transitionToPhase('confirmNew');
        return;
      }

      if (phase === 'confirmNew') {
        if (next === firstPin) {
          finishSuccess(next);
        } else {
          setFirstPin(null);
          busyRef.current = false;
          transitionToPhase('enterNew');
          triggerShake(str.pinMismatch);
        }
      }
    }, 95);
  };

  const title =
    phase === 'success'
      ? mode === 'unlock'
        ? str.unlockedDone
        : mode === 'disable'
          ? str.pinRemovedDone
          : mode === 'change'
            ? str.pinUpdatedDone
            : str.pinEnabledDone
      : phase === 'cooldown'
        ? str.tooManyTries(cooldownSec)
        : phase === 'verifyCurrent'
          ? mode === 'unlock'
            ? str.enterPin
            : str.enterCurrentPin
          : phase === 'enterNew'
            ? str.createPin
            : str.confirmPin;

  const subtitle =
    phase === 'success' || phase === 'cooldown'
      ? ''
      : phase === 'verifyCurrent'
        ? mode === 'unlock'
          ? str.unlockSub
          : mode === 'disable'
            ? str.verifyDisableSub
            : str.verifyCurrentSub
        : phase === 'enterNew'
          ? `${str.stepOf(1, 2)} · ${str.createPinSub}`
          : `${str.stepOf(2, 2)} · ${str.confirmPinSub}`;

  const showStepPill = (mode === 'setup' || mode === 'change') && (phase === 'enterNew' || phase === 'confirmNew');
  const keypadDisabled = phase === 'cooldown' || phase === 'success';

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: c.base,
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: top + 56,
          paddingBottom: Math.max(28, bottom + 16),
          paddingHorizontal: 24,
          opacity: overlayAnim,
          transform: [{ scale: overlayScale }],
        },
      ]}
    >
      <View style={{ alignItems: 'center', gap: 14, width: '100%' }}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Animated.View
            style={{
              width: 60,
              height: 60,
              borderRadius: 30,
              borderWidth: phase === 'success' || phase === 'cooldown' ? 0 : 1,
              borderColor: c.edge,
              backgroundColor:
                phase === 'success'
                  ? c.positiveSoft
                  : phase === 'cooldown'
                    ? c.warningSoft
                    : c.panel,
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ scale: successAnim }],
            }}
          >
            <LockGlyph
              unlocked={phase === 'success' && (mode === 'unlock' || mode === 'disable')}
              size={28}
              color={phase === 'success' ? c.positive : phase === 'cooldown' ? c.warning : c.ink}
            />
          </Animated.View>
        </View>

        <Animated.View
          style={{
            alignItems: 'center',
            gap: 6,
            opacity: stepAnim,
            transform: [
              {
                translateX: stepAnim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }),
              },
            ],
          }}
        >
          <T size={22} medium center>
            {title}
          </T>
          {subtitle !== '' && (
            <T size={13.5} soft center>
              {subtitle}
            </T>
          )}
        </Animated.View>

        {showStepPill && (
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 2 }}>
            {[0, 1].map((idx) => {
              const active = idx === 0 || phase === 'confirmNew';
              return (
                <View
                  key={idx}
                  style={{
                    width: active ? 24 : 16,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: active ? c.ink : c.empty,
                  }}
                />
              );
            })}
          </View>
        )}

        {phase !== 'success' && (
          <Animated.View style={{ flexDirection: 'row', gap: 16, marginTop: 8, transform: [{ translateX: shake }] }}>
            {[0, 1, 2, 3].map((i) => {
              const filled = i < digits.length;
              return (
                <Animated.View
                  key={i}
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 7,
                    borderWidth: 1.5,
                    borderColor: phase === 'cooldown' ? c.warning : error ? c.negative : filled ? c.ink : c.faint,
                    backgroundColor: error ? c.negative : filled ? c.ink : 'transparent',
                    transform: [{ scale: dotScales[i] }],
                  }}
                />
              );
            })}
          </Animated.View>
        )}

        <View style={{ minHeight: 22 }}>
          {error !== '' && (
            <T size={13.5} color={c.negative} center>
              {error}
            </T>
          )}
        </View>
      </View>

      <View style={{ width: '100%', maxWidth: 300, gap: 14, opacity: keypadDisabled ? 0.35 : 1 }}>
        {KEYS.map((row, ri) => (
          <View key={ri} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {row.map((key, ci) => {
              if (key === '') {
                const showBioBtn = mode === 'unlock' && biometric && phase === 'verifyCurrent';
                return (
                  <View key={`empty_${ci}`} style={{ width: 76, height: 76, alignItems: 'center', justifyContent: 'center' }}>
                    {showBioBtn ? (
                      <Tap
                        label={str.fingerprintUnlock}
                        onPress={runBiometric}
                        style={{
                          width: 76,
                          height: 76,
                          borderRadius: 38,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Animated.View
                          pointerEvents="none"
                          style={{
                            position: 'absolute',
                            width: 58,
                            height: 58,
                            borderRadius: 29,
                            borderWidth: 1.5,
                            borderColor: c.ink,
                            opacity: bioPulse.interpolate({ inputRange: [0, 1], outputRange: [0.14, 0.36] }),
                            transform: [{ scale: bioPulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.12] }) }],
                          }}
                        />
                        <Icon name="fingerprint" size={28} color={c.ink} />
                      </Tap>
                    ) : (
                      onCancel &&
                      phase !== 'success' && (
                        <Tap label={str.cancel} onPress={dismissCancel} style={{ padding: 10 }}>
                          <T size={14} soft>
                            {str.cancel}
                          </T>
                        </Tap>
                      )
                    )}
                  </View>
                );
              }
              return (
                <Tap
                  key={key}
                  label={key === 'del' ? 'Backspace' : key}
                  disabled={keypadDisabled}
                  onPress={() => handleDigit(key)}
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: 38,
                    backgroundColor: key === 'del' ? 'transparent' : c.panel,
                    borderWidth: key === 'del' ? 0 : 1,
                    borderColor: c.edge,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {key === 'del' ? (
                    <Icon name="previous" size={24} color={c.soft} />
                  ) : (
                    <T size={26} medium>
                      {key}
                    </T>
                  )}
                </Tap>
              );
            })}
          </View>
        ))}
      </View>
    </Animated.View>
  );
}
