import { useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { useColors } from '../theme';
import { Logo, T, Tap } from '../ui';

const KEYS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'del'],
] as const;

type Props = {
  mode: 'unlock' | 'setup';
  verifyPin?: (pin: string) => boolean;
  onSuccess: (pin: string) => void;
  onCancel?: () => void;
};

export function PinLock({ mode, verifyPin, onSuccess, onCancel }: Props) {
  const c = useColors();
  const str = useT();
  const { top, bottom } = useSafeAreaInsets();
  const [digits, setDigits] = useState('');
  const [firstPin, setFirstPin] = useState<string | null>(null);
  const [error, setError] = useState('');
  const shake = useRef(new Animated.Value(0)).current;

  const triggerShake = (message: string) => {
    setError(message);
    setDigits('');
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 12, duration: 55, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -12, duration: 55, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 8, duration: 50, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 50, easing: Easing.linear, useNativeDriver: true }),
    ]).start();
  };

  const handleDigit = (key: string) => {
    if (key === '') return;
    if (key === 'del') {
      setDigits((prev) => prev.slice(0, -1));
      setError('');
      return;
    }
    if (digits.length >= 4) return;
    const next = digits + key;
    setDigits(next);
    setError('');
    if (next.length < 4) return;

    setTimeout(() => {
      if (mode === 'unlock') {
        if (verifyPin?.(next)) {
          onSuccess(next);
        } else {
          triggerShake(str.wrongPin);
        }
        return;
      }
      if (firstPin === null) {
        setFirstPin(next);
        setDigits('');
      } else if (next === firstPin) {
        onSuccess(next);
      } else {
        setFirstPin(null);
        triggerShake(str.pinMismatch);
      }
    }, 80);
  };

  const title = mode === 'unlock' ? str.enterPin : firstPin === null ? str.createPin : str.confirmPin;

  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: c.base,
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: top + 56,
          paddingBottom: Math.max(28, bottom + 16),
          paddingHorizontal: 24,
        },
      ]}
    >
      <View style={{ alignItems: 'center', gap: 16 }}>
        <Logo size={46} />
        <T size={22} medium>
          {title}
        </T>
        <Animated.View style={{ flexDirection: 'row', gap: 16, marginTop: 6, transform: [{ translateX: shake }] }}>
          {[0, 1, 2, 3].map((i) => {
            const filled = i < digits.length;
            return (
              <View
                key={i}
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  borderWidth: 1.5,
                  borderColor: error ? c.negative : filled ? c.ink : c.faint,
                  backgroundColor: error ? c.negative : filled ? c.ink : 'transparent',
                }}
              />
            );
          })}
        </Animated.View>
        <View style={{ minHeight: 22 }}>
          {error !== '' && (
            <T size={13.5} color={c.negative} center>
              {error}
            </T>
          )}
        </View>
      </View>

      <View style={{ width: '100%', maxWidth: 300, gap: 14 }}>
        {KEYS.map((row, ri) => (
          <View key={ri} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {row.map((key, ci) => {
              if (key === '') {
                return (
                  <View key={`empty_${ci}`} style={{ width: 76, height: 76, alignItems: 'center', justifyContent: 'center' }}>
                    {onCancel && (
                      <Tap label={str.cancel} onPress={onCancel} style={{ padding: 10 }}>
                        <T size={14} soft>
                          {str.cancel}
                        </T>
                      </Tap>
                    )}
                  </View>
                );
              }
              return (
                <Tap
                  key={key}
                  label={key === 'del' ? 'Backspace' : key}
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
    </View>
  );
}
