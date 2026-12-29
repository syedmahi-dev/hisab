import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Platform, StyleSheet, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { useColors } from '../theme';
import { Button, StatusPill, T, Tap } from '../ui';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RING_SIZE = 168;
const RING_CENTER = RING_SIZE / 2;
const RING_RADIUS = 62;
const CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

type Phase = 'ready' | 'calibrating' | 'success' | 'cancelled' | 'failed';

type Props = {
  onVerify: (promptMessage: string, cancelLabel: string) => Promise<'success' | 'cancelled' | 'failed'>;
  onEnabled: () => void;
  onCancel: () => void;
};

export function FingerprintSetup({ onVerify, onEnabled, onCancel }: Props) {
  const c = useColors();
  const str = useT();
  const { top, bottom } = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>('ready');

  const overlay = useRef(new Animated.Value(0)).current;
  const copyAnim = useRef(new Animated.Value(1)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  const arcProgress = useRef(new Animated.Value(0.18)).current;
  const checkScale = useRef(new Animated.Value(0)).current;
  const fpScale = useRef(new Animated.Value(1)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const radar = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  const busyRef = useRef(false);
  const closingRef = useRef(false);
  const autoRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  // Enter transition & cleanup.
  useEffect(() => {
    Animated.timing(overlay, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    return () => {
      for (const id of timersRef.current) clearTimeout(id);
      timersRef.current = [];
    };
  }, [overlay]);

  // Ambient staggered radar waves + subtle fingerprint breath while awaiting/scanning.
  useEffect(() => {
    if (phase !== 'ready' && phase !== 'calibrating') {
      breathe.stopAnimation();
      radar.forEach((r) => r.stopAnimation());
      return;
    }
    const pulseLoops = radar.map((val, idx) => {
      val.setValue(0);
      return Animated.loop(
        Animated.sequence([
          Animated.delay(idx * 680),
          Animated.timing(val, {
            toValue: 1,
            duration: phase === 'calibrating' ? 1650 : 2100,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      );
    });
    const breatheLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: phase === 'calibrating' ? 750 : 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: phase === 'calibrating' ? 750 : 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    pulseLoops.forEach((l) => l.start());
    breatheLoop.start();
    return () => {
      pulseLoops.forEach((l) => l.stop());
      breatheLoop.stop();
    };
  }, [phase, radar, breathe]);

  const animateCopy = useCallback(() => {
    copyAnim.setValue(0);
    Animated.timing(copyAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [copyAnim]);

  const exitAndRun = useCallback(
    (cb: () => void) => {
      if (closingRef.current) return;
      closingRef.current = true;
      Animated.timing(overlay, {
        toValue: 0,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => cb());
    },
    [overlay],
  );

  const dismissCancel = useCallback(() => {
    if (closingRef.current) return;
    exitAndRun(onCancel);
  }, [exitAndRun, onCancel]);

  const dismissDone = useCallback(() => {
    if (closingRef.current) return;
    exitAndRun(onEnabled);
  }, [exitAndRun, onEnabled]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (phase === 'success') dismissDone();
      else dismissCancel();
      return true;
    });
    return () => sub.remove();
  }, [phase, dismissDone, dismissCancel]);

  const triggerFailure = useCallback(
    (next: 'cancelled' | 'failed') => {
      setPhase(next);
      animateCopy();
      Animated.timing(arcProgress, {
        toValue: 0.24,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
      if (next === 'failed') {
        if (Platform.OS === 'android') Vibration.vibrate(24);
        shake.setValue(0);
        Animated.sequence([
          Animated.timing(shake, { toValue: 10, duration: 50, useNativeDriver: true }),
          Animated.timing(shake, { toValue: -10, duration: 50, useNativeDriver: true }),
          Animated.timing(shake, { toValue: 6, duration: 45, useNativeDriver: true }),
          Animated.timing(shake, { toValue: 0, duration: 45, useNativeDriver: true }),
        ]).start();
      }
    },
    [animateCopy, arcProgress, shake],
  );

  const triggerSuccess = useCallback(() => {
    setPhase('success');
    animateCopy();
    if (Platform.OS === 'android') Vibration.vibrate([0, 12, 42, 18]);
    halo.setValue(0);
    checkScale.setValue(0);
    Animated.parallel([
      Animated.timing(arcProgress, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(fpScale, {
        toValue: 0,
        duration: 160,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(110),
        Animated.spring(checkScale, {
          toValue: 1,
          stiffness: 320,
          damping: 18,
          mass: 0.8,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(100),
        Animated.timing(halo, {
          toValue: 1,
          duration: 680,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start();
    schedule(() => {
      dismissDone();
    }, 1550);
  }, [animateCopy, arcProgress, fpScale, checkScale, halo, schedule, dismissDone]);

  const startCalibration = useCallback(async () => {
    if (busyRef.current || closingRef.current || phase === 'success') return;
    busyRef.current = true;
    setPhase('calibrating');
    animateCopy();
    Animated.timing(arcProgress, {
      toValue: 0.72,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    try {
      const outcome = await onVerify(str.fingerprintSetupPrompt, str.cancel);
      if (closingRef.current) return;
      if (outcome === 'success') {
        triggerSuccess();
      } else {
        triggerFailure(outcome);
      }
    } finally {
      busyRef.current = false;
    }
  }, [phase, animateCopy, arcProgress, onVerify, str.fingerprintSetupPrompt, str.cancel, triggerSuccess, triggerFailure]);

  // Auto-start OS biometric verification shortly after the stage fades in.
  useEffect(() => {
    if (autoRef.current) return;
    autoRef.current = true;
    schedule(() => {
      startCalibration();
    }, 380);
  }, [schedule, startCalibration]);

  const accentColor =
    phase === 'success'
      ? c.positive
      : phase === 'failed'
        ? c.negative
        : phase === 'cancelled'
          ? c.warning
          : c.ink;

  const medallionBg =
    phase === 'success'
      ? c.positiveSoft
      : phase === 'failed'
        ? c.negativeSoft
        : phase === 'cancelled'
          ? c.warningSoft
          : c.panel;

  const title =
    phase === 'success'
      ? str.fingerprintReadyTitle
      : phase === 'cancelled'
        ? str.fingerprintPausedTitle
        : str.fingerprintSetupTitle;

  const subtitle =
    phase === 'success'
      ? str.fingerprintReadySub
      : phase === 'cancelled'
        ? str.fingerprintPausedSub
        : phase === 'failed'
          ? str.fingerprintFailedSub
          : phase === 'calibrating'
            ? str.fingerprintScanning
            : str.fingerprintSetupSub;

  const strokeDashoffset = arcProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [CIRCUMFERENCE, 0],
  });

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
          paddingBottom: Math.max(30, bottom + 18),
          paddingHorizontal: 28,
          opacity: overlay,
          transform: [
            {
              scale: overlay.interpolate({ inputRange: [0, 1], outputRange: [0.975, 1] }),
            },
          ],
        },
      ]}
    >
      <View style={{ alignItems: 'center', gap: 10 }}>
        <StatusPill
          label={phase === 'success' ? str.statusOn : phase === 'calibrating' ? 'LIVE' : 'BIOMETRIC'}
          tone={phase === 'success' ? 'positive' : phase === 'failed' ? 'negative' : phase === 'cancelled' ? 'warning' : 'muted'}
        />
      </View>

      {/* Center biometric scanner stage */}
      <View style={{ alignItems: 'center', gap: 30, width: '100%' }}>
        <Tap
          label={phase === 'success' ? str.fingerprintReadyTitle : str.fingerprintSetupTitle}
          disabled={phase === 'calibrating' || phase === 'success'}
          onPress={startCalibration}
          style={{ width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' }}
        >
          <Animated.View
            style={{
              width: RING_SIZE,
              height: RING_SIZE,
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ translateX: shake }],
            }}
          >
            {/* Staggered breathing radar waves */}
            {(phase === 'ready' || phase === 'calibrating') &&
              radar.map((val, idx) => (
                <Animated.View
                  key={idx}
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    width: 112,
                    height: 112,
                    borderRadius: 56,
                    borderWidth: 1.5,
                    borderColor: c.ink,
                    opacity: val.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.28, 0] }),
                    transform: [{ scale: val.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.52] }) }],
                  }}
                />
              ))}

            {/* Success expanding emerald celebration halo */}
            {phase === 'success' && (
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  width: 112,
                  height: 112,
                  borderRadius: 56,
                  backgroundColor: c.positive,
                  opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.32, 0] }),
                  transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1.78] }) }],
                }}
              />
            )}

            {/* SVG circular track + sweeping progress ring */}
            <Svg width={RING_SIZE} height={RING_SIZE} style={StyleSheet.absoluteFill}>
              <Circle
                cx={RING_CENTER}
                cy={RING_CENTER}
                r={RING_RADIUS}
                stroke={c.empty}
                strokeWidth={3.5}
                fill="none"
              />
              <AnimatedCircle
                cx={RING_CENTER}
                cy={RING_CENTER}
                r={RING_RADIUS}
                stroke={accentColor}
                strokeWidth={3.5}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
                rotation={-90}
                origin={`${RING_CENTER}, ${RING_CENTER}`}
              />
            </Svg>

            {/* Center medallion morphing Fingerprint -> Check */}
            <View
              style={{
                width: 88,
                height: 88,
                borderRadius: 44,
                backgroundColor: medallionBg,
                borderWidth: 1,
                borderColor: phase === 'success' ? c.positive : c.edge,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Animated.View
                style={{
                  position: 'absolute',
                  opacity: fpScale,
                  transform: [
                    {
                      scale: Animated.multiply(
                        fpScale,
                        breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }),
                      ),
                    },
                  ],
                }}
              >
                <Icon name="fingerprint" size={38} color={accentColor} />
              </Animated.View>
              <Animated.View
                style={{
                  position: 'absolute',
                  opacity: checkScale,
                  transform: [{ scale: checkScale }],
                }}
              >
                <Icon name="check" size={38} color={c.positive} />
              </Animated.View>
            </View>
          </Animated.View>
        </Tap>

        <Animated.View
          style={{
            alignItems: 'center',
            gap: 8,
            maxWidth: 320,
            opacity: copyAnim,
            transform: [{ translateY: copyAnim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
          }}
        >
          <T size={24} medium center>
            {title}
          </T>
          <T size={14.5} soft center>
            {subtitle}
          </T>
          {phase === 'success' && (
            <View style={{ marginTop: 6 }}>
              <StatusPill label={str.fingerprintFallbackNote} tone="positive" />
            </View>
          )}
        </Animated.View>
      </View>

      {/* Bottom action area */}
      <View style={{ width: '100%', maxWidth: 320, gap: 10 }}>
        {phase === 'success' ? (
          <Button onPress={dismissDone}>{str.done}</Button>
        ) : phase === 'cancelled' || phase === 'failed' ? (
          <>
            <Button icon="fingerprint" onPress={startCalibration}>
              {str.tryAgain}
            </Button>
            <Button quiet onPress={dismissCancel}>
              {str.cancel}
            </Button>
          </>
        ) : (
          <Button quiet onPress={dismissCancel}>
            {str.cancel}
          </Button>
        )}
      </View>
    </Animated.View>
  );
}
