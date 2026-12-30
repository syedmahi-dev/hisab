import { useEffect, useRef } from 'react';
import { Animated, Easing, PanResponder, Platform, ScrollView, useWindowDimensions, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PromptItem, QuickAction } from '../context';
import { clock, dayTitle, money, readable } from '../format';
import { Icon } from '../icons';
import { useColors, WALLET_NAMES } from '../theme';
import { T, Tap, WalletMark } from '../ui';
import { LockGlyph } from './LockGlyph';

export type NoticeKind =
  | 'success'
  | 'error'
  | 'warning'
  | 'info'
  | 'unlock'
  | 'lock'
  | 'fingerprintOn'
  | 'fingerprintOff'
  | 'txIn'
  | 'txOut';

export type NoticeAction = {
  label: string;
  onPress: () => void;
  primary?: boolean;
};

export type StatusNotice = {
  id: number;
  title: string;
  subtitle?: string;
  kind: NoticeKind;
  duration?: number;
  action?: NoticeAction;
};

type Props = {
  notice: StatusNotice | null;
  onDismissNotice: () => void;
  prompt?: PromptItem | null;
  queueCount?: number;
  expanded?: boolean;
  onExpandedChange?: (open: boolean) => void;
  onPromptAction?: (item: PromptItem, action: QuickAction) => void;
  onPromptMore?: (item: PromptItem) => void;
  onPromptDismiss?: (item: PromptItem) => void;
  onOpenLoans?: (loanId?: number) => void;
};

// Apple Dynamic Island-inspired top-edge HUD capsule.
// Handles both transient status notices (with optional Undo/View action)
// and expandable interactive prompts (quick-classify, Pabo/Dibo settlement, overdue reminders).
export function StatusIsland({
  notice,
  onDismissNotice,
  prompt = null,
  queueCount = 0,
  expanded = false,
  onExpandedChange,
  onPromptAction,
  onPromptMore,
  onPromptDismiss,
  onOpenLoans,
}: Props) {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();

  const present = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const swap = useRef(new Animated.Value(1)).current;
  const expandAnim = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeKeyRef = useRef<string | null>(null);

  const onDismissNoticeRef = useRef(onDismissNotice);
  onDismissNoticeRef.current = onDismissNotice;
  const onExpandedChangeRef = useRef(onExpandedChange);
  onExpandedChangeRef.current = onExpandedChange;
  const onPromptDismissRef = useRef(onPromptDismiss);
  onPromptDismissRef.current = onPromptDismiss;
  const noticeRef = useRef(notice);
  noticeRef.current = notice;
  const promptRef = useRef(prompt);
  promptRef.current = prompt;
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;

  const isNotice = notice !== null;
  const showPrompt = !isNotice && prompt !== null;
  const visible = isNotice || showPrompt;
  const currentKey = isNotice ? `n:${notice.id}` : showPrompt ? `p:${prompt.key}` : '';

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const dismissNoticeAnimated = () => {
    clearTimer();
    const hadPrompt = promptRef.current !== null;
    if (hadPrompt) {
      Animated.timing(swap, {
        toValue: 0.9,
        duration: 120,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start(() => {
        dragY.setValue(0);
        onDismissNoticeRef.current();
      });
      return;
    }
    Animated.timing(present, {
      toValue: 0,
      duration: 170,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        dragY.setValue(0);
        activeKeyRef.current = null;
        onDismissNoticeRef.current();
      }
    });
  };

  const dismissPromptAnimated = () => {
    const p = promptRef.current;
    if (!p) return;
    if (Platform.OS === 'android') Vibration.vibrate(6);
    Animated.timing(present, {
      toValue: 0,
      duration: 165,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        dragY.setValue(0);
        activeKeyRef.current = null;
        onExpandedChangeRef.current?.(false);
        onPromptDismissRef.current?.(p);
      }
    });
  };

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 7 && Math.abs(g.dy) > Math.abs(g.dx) * 1.25,
      onPanResponderMove: (_, g) => {
        if (g.dy < 0) {
          dragY.setValue(g.dy);
        } else if (!noticeRef.current && promptRef.current && !expandedRef.current) {
          dragY.setValue(Math.min(20, g.dy * 0.4));
        }
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy < -20 || g.vy < -0.45) {
          if (noticeRef.current) {
            dismissNoticeAnimated();
          } else if (expandedRef.current) {
            dragY.setValue(0);
            onExpandedChangeRef.current?.(false);
          } else if (promptRef.current) {
            dismissPromptAnimated();
          }
          return;
        }
        if (g.dy > 20 && !noticeRef.current && promptRef.current && !expandedRef.current) {
          dragY.setValue(0);
          if (Platform.OS === 'android') Vibration.vibrate(6);
          onExpandedChangeRef.current?.(true);
          return;
        }
        Animated.spring(dragY, {
          toValue: 0,
          stiffness: 380,
          damping: 26,
          useNativeDriver: true,
        }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(dragY, { toValue: 0, stiffness: 380, damping: 26, useNativeDriver: true }).start();
      },
    }),
  ).current;

  useEffect(() => {
    clearTimer();
    if (!visible) {
      activeKeyRef.current = null;
      return;
    }

    const alreadyOpen = activeKeyRef.current !== null;
    activeKeyRef.current = currentKey;
    dragY.setValue(0);

    if (alreadyOpen) {
      swap.setValue(0.88);
      present.setValue(1);
      Animated.spring(swap, {
        toValue: 1,
        stiffness: 420,
        damping: 22,
        mass: 0.72,
        useNativeDriver: true,
      }).start();
    } else {
      present.setValue(0);
      swap.setValue(1);
      Animated.spring(present, {
        toValue: 1,
        stiffness: 380,
        damping: 26,
        mass: 0.78,
        useNativeDriver: true,
      }).start();
    }

    if (notice) {
      if (expandedRef.current) onExpandedChangeRef.current?.(false);
      const ms =
        notice.duration ??
        (notice.action ? 4200 : notice.kind === 'error' || notice.kind === 'warning' ? 3400 : 2350);
      timerRef.current = setTimeout(() => {
        dismissNoticeAnimated();
      }, ms);
    }

    return clearTimer;
  }, [currentKey, visible]);

  useEffect(() => {
    Animated.spring(expandAnim, {
      toValue: showPrompt && expanded ? 1 : 0,
      stiffness: 340,
      damping: 24,
      mass: 0.8,
      useNativeDriver: true,
    }).start();
  }, [showPrompt, expanded, expandAnim]);

  if (!visible) return null;

  // High-contrast Dynamic Island surface: obsidian in light mode, elevated graphite in dark OLED.
  const bg = c.dark ? '#1C1C22' : '#0E1016';
  const border = c.dark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.11)';
  const fg = '#F5F5F7';
  const subFg = 'rgba(245,245,247,0.68)';
  const chipBg = 'rgba(255,255,255,0.11)';
  const chipBorder = 'rgba(255,255,255,0.13)';
  const maxCardWidth = Math.min(392, screenWidth - 24);

  const badge = (() => {
    if (!notice) return { bg: 'rgba(10,132,255,0.22)', fg: '#4DA3FF' };
    switch (notice.kind) {
      case 'unlock':
      case 'lock':
      case 'fingerprintOn':
      case 'success':
      case 'txIn':
        return { bg: 'rgba(48,209,88,0.20)', fg: '#30D158' };
      case 'txOut':
      case 'error':
        return { bg: 'rgba(255,69,58,0.22)', fg: '#FF5A52' };
      case 'fingerprintOff':
        return { bg: 'rgba(142,142,147,0.22)', fg: '#AEAEB2' };
      case 'warning':
        return { bg: 'rgba(255,159,10,0.22)', fg: '#FF9F0A' };
      default:
        return { bg: 'rgba(10,132,255,0.22)', fg: '#4DA3FF' };
    }
  })();

  const translateY = Animated.add(
    present.interpolate({ inputRange: [0, 1], outputRange: [-68, 0] }),
    dragY,
  );
  const scale = Animated.multiply(
    present.interpolate({ inputRange: [0, 1], outputRange: [0.84, 1] }),
    swap,
  );

  const cardShadow =
    Platform.OS === 'ios'
      ? {
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 12 },
          shadowOpacity: 0.34,
          shadowRadius: 24,
        }
      : { elevation: 16 };

  const compactTitle = prompt
    ? prompt.type === 'classify'
      ? `${readable(prompt.entry.name)} · ${money(prompt.entry.amount)}`
      : prompt.type === 'addPing'
        ? `${WALLET_NAMES[prompt.ping.wallet]} ${prompt.ping.name} · ${clock(prompt.ping.time)}`
        : prompt.type === 'settle'
          ? `${prompt.loan.kind === 'lent' ? 'Pabo match' : 'Dibo match'} · ${money(prompt.remaining)}`
          : `${prompt.loan.kind === 'lent' ? 'Pabo due' : 'Dibo due'} · ${readable(prompt.loan.personName)}`
    : '';

  const compactSubtitle = prompt
    ? prompt.type === 'classify'
      ? prompt.subtitle
      : prompt.type === 'addPing'
        ? 'No SMS received · Tap to add amount'
        : prompt.type === 'settle'
          ? `${readable(prompt.entry.name)} · Tap to review`
          : `${money(prompt.remaining)}${prompt.overdueDays > 0 ? ` · ${prompt.overdueDays}d late` : ' · Due today'}`
    : '';

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: Math.max(10, top + 6),
        left: 12,
        right: 12,
        alignItems: 'center',
        zIndex: 999,
        elevation: 20,
      }}
    >
      <Animated.View
        {...pan.panHandlers}
        renderToHardwareTextureAndroid
        accessibilityLiveRegion={isNotice ? 'polite' : undefined}
        style={{
          width: showPrompt && expanded ? '100%' : undefined,
          maxWidth: maxCardWidth,
          opacity: present,
          transform: [{ translateY }, { scale }],
        }}
      >
        {isNotice && notice ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              paddingLeft: 9,
              paddingRight: notice.action ? 8 : 16,
              paddingVertical: 8,
              minHeight: 46,
              borderRadius: 999,
              backgroundColor: bg,
              borderWidth: 1,
              borderColor: border,
              ...cardShadow,
            }}
          >
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor: badge.bg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {notice.kind === 'unlock' ? (
                <LockGlyph key={`u_${notice.id}`} unlocked animateOnMount size={18} color={badge.fg} />
              ) : notice.kind === 'lock' ? (
                <LockGlyph key={`l_${notice.id}`} unlocked={false} size={18} color={badge.fg} />
              ) : notice.kind === 'fingerprintOn' ? (
                <Icon name="fingerprint" size={17} color={badge.fg} />
              ) : notice.kind === 'fingerprintOff' ? (
                <Icon name="fingerprintOff" size={17} color={badge.fg} />
              ) : notice.kind === 'txIn' ? (
                <Icon name="in" size={16} color={badge.fg} />
              ) : notice.kind === 'txOut' ? (
                <Icon name="out" size={16} color={badge.fg} />
              ) : notice.kind === 'success' ? (
                <Icon name="check" size={16} color={badge.fg} />
              ) : notice.kind === 'error' ? (
                <Icon name="close" size={15} color={badge.fg} />
              ) : (
                <Icon name="tocheck" size={16} color={badge.fg} />
              )}
            </View>

            <View style={{ flexShrink: 1, minWidth: 0, justifyContent: 'center', paddingRight: notice.action ? 4 : 0 }}>
              <T size={13.5} medium color={fg} lines={1}>
                {notice.title}
              </T>
              {notice.subtitle ? (
                <T size={11.5} color={subFg} lines={1}>
                  {notice.subtitle}
                </T>
              ) : null}
            </View>

            {notice.action && (
              <Tap
                label={notice.action.label}
                hitSlop={6}
                onPress={() => {
                  const fn = notice.action?.onPress;
                  clearTimer();
                  onDismissNotice();
                  fn?.();
                }}
                style={{
                  minHeight: 32,
                  paddingHorizontal: 13,
                  borderRadius: 999,
                  backgroundColor: notice.action.primary ? '#F5F5F7' : 'rgba(255,255,255,0.16)',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <T size={12.5} medium color={notice.action.primary ? '#0E1016' : fg}>
                  {notice.action.label}
                </T>
              </Tap>
            )}
          </View>
        ) : prompt && !expanded ? (
          <Tap
            label={`${compactTitle}. Tap to expand`}
            onPress={() => {
              if (Platform.OS === 'android') Vibration.vibrate(6);
              onExpandedChange?.(true);
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 9,
              paddingLeft: 10,
              paddingRight: 11,
              paddingVertical: 7,
              minHeight: 44,
              borderRadius: 999,
              backgroundColor: bg,
              borderWidth: 1,
              borderColor: border,
              ...cardShadow,
            }}
          >
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                backgroundColor:
                  prompt.type === 'due'
                    ? 'rgba(255,159,10,0.22)'
                    : prompt.type === 'settle'
                      ? 'rgba(48,209,88,0.20)'
                      : 'rgba(255,255,255,0.10)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {prompt.type === 'classify' ? (
                <WalletMark wallet={prompt.entry.wallet} size={10} />
              ) : prompt.type === 'addPing' ? (
                <WalletMark wallet={prompt.ping.wallet} size={10} />
              ) : (
                <Icon
                  name={prompt.type === 'due' ? 'tocheck' : 'loan'}
                  size={15}
                  color={prompt.type === 'due' ? '#FF9F0A' : '#30D158'}
                />
              )}
            </View>

            <View style={{ flexShrink: 1, minWidth: 0 }}>
              <T size={13} medium color={fg} lines={1}>
                {compactTitle}
              </T>
              <T size={11} color={prompt.type === 'due' ? '#FF9F0A' : subFg} lines={1}>
                {compactSubtitle}
              </T>
            </View>

            {queueCount > 1 && (
              <View
                style={{
                  borderRadius: 999,
                  backgroundColor: 'rgba(255,255,255,0.14)',
                  paddingHorizontal: 7,
                  paddingVertical: 2,
                }}
              >
                <T size={10.5} color={fg}>
                  {`1/${queueCount}`}
                </T>
              </View>
            )}

            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: 'rgba(255,255,255,0.10)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="down" size={13} color={subFg} />
            </View>
          </Tap>
        ) : prompt ? (
          <Animated.View
            style={{
              width: '100%',
              borderRadius: 28,
              backgroundColor: bg,
              borderWidth: 1,
              borderColor: border,
              paddingHorizontal: 14,
              paddingTop: 12,
              paddingBottom: 12,
              gap: 10,
              transform: [
                {
                  scale: expandAnim.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }),
                },
              ],
              ...cardShadow,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor:
                    prompt.type === 'due'
                      ? 'rgba(255,159,10,0.22)'
                      : prompt.type === 'settle'
                        ? 'rgba(48,209,88,0.20)'
                        : 'rgba(255,255,255,0.10)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {prompt.type === 'classify' ? (
                  <WalletMark wallet={prompt.entry.wallet} size={11} />
                ) : prompt.type === 'addPing' ? (
                  <WalletMark wallet={prompt.ping.wallet} size={11} />
                ) : (
                  <Icon
                    name={prompt.type === 'due' ? 'tocheck' : 'loan'}
                    size={17}
                    color={prompt.type === 'due' ? '#FF9F0A' : '#30D158'}
                  />
                )}
              </View>

              <View style={{ flex: 1, minWidth: 0 }}>
                {prompt.type === 'classify' && (
                  <>
                    <T size={14} medium color={fg} lines={1}>
                      {`${readable(prompt.entry.name)} · ${money(prompt.entry.amount)}`}
                    </T>
                    <T size={12} color={subFg} lines={1}>
                      {`${prompt.subtitle} · ${dayTitle(prompt.entry.time)}, ${clock(prompt.entry.time)}`}
                    </T>
                  </>
                )}
                {prompt.type === 'addPing' && (
                  <>
                    <T size={14} medium color={fg} lines={1}>
                      {`${WALLET_NAMES[prompt.ping.wallet]} ${prompt.ping.name} · ${clock(prompt.ping.time)}`}
                    </T>
                    <T size={12} color={subFg} lines={1}>
                      {`${dayTitle(prompt.ping.time)} · Push sent without amount`}
                    </T>
                  </>
                )}
                {prompt.type === 'settle' && (
                  <T size={13.5} medium color={fg} lines={2}>
                    {`${readable(prompt.entry.name)} ${prompt.entry.direction === 'in' ? 'sent' : 'paid'} ${money(prompt.entry.amount)} — Mark ${money(prompt.remaining)} ${prompt.loan.kind === 'lent' ? 'Pabo returned' : 'Dibo repaid'}?`}
                  </T>
                )}
                {prompt.type === 'addPing' && (
                <>
                  <Tap
                    label="Add amount"
                    onPress={() => {
                      onExpandedChange?.(false);
                      onPromptMore?.(prompt);
                    }}
                    style={{
                      minHeight: 38,
                      justifyContent: 'center',
                      paddingHorizontal: 16,
                      borderRadius: 999,
                      backgroundColor: '#F5F5F7',
                    }}
                  >
                    <T size={12.5} medium color="#0E1016">
                      Add amount
                    </T>
                  </Tap>
                  <Tap
                    label="Dismiss"
                    onPress={dismissPromptAnimated}
                    style={{
                      minHeight: 38,
                      justifyContent: 'center',
                      paddingHorizontal: 14,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: chipBorder,
                      backgroundColor: chipBg,
                    }}
                  >
                    <T size={12.5} color={subFg}>
                      Dismiss
                    </T>
                  </Tap>
                </>
              )}

              {prompt.type === 'due' && (
                  <>
                    <T size={14} medium color={fg} lines={1}>
                      {`${prompt.loan.kind === 'lent' ? 'Pabo due' : 'Dibo due'} · ${readable(prompt.loan.personName)}`}
                    </T>
                    <T size={12} color="#FF9F0A" lines={1}>
                      {`${money(prompt.remaining)}${prompt.overdueDays > 0 ? ` · ${prompt.overdueDays}d late` : ' · Due today'}`}
                    </T>
                  </>
                )}
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                {queueCount > 1 && (
                  <View
                    style={{
                      borderRadius: 999,
                      backgroundColor: 'rgba(255,255,255,0.14)',
                      paddingHorizontal: 7,
                      paddingVertical: 2,
                    }}
                  >
                    <T size={10.5} color={fg}>
                      {`1/${queueCount}`}
                    </T>
                  </View>
                )}
                <Tap
                  label="Collapse"
                  hitSlop={10}
                  onPress={() => onExpandedChange?.(false)}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: 'rgba(255,255,255,0.10)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transform: [{ rotate: '180deg' }],
                  }}
                >
                  <Icon name="down" size={14} color={subFg} />
                </Tap>
                <Tap
                  label="Dismiss"
                  hitSlop={10}
                  onPress={dismissPromptAnimated}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: 'rgba(255,255,255,0.10)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="close" size={14} color={subFg} />
                </Tap>
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
              {prompt.type === 'classify' &&
                prompt.actions.map((action) => (
                  <Tap
                    key={action.id}
                    label={action.label}
                    onPress={() => {
                      onExpandedChange?.(false);
                      onPromptAction?.(prompt, action);
                    }}
                    style={{
                      minHeight: 38,
                      justifyContent: 'center',
                      paddingHorizontal: 14,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: chipBorder,
                      backgroundColor: chipBg,
                    }}
                  >
                    <T size={12.5} medium color={fg}>
                      {action.label}
                    </T>
                  </Tap>
                ))}

              {prompt.type === 'classify' && (
                <Tap
                  label="More options"
                  onPress={() => {
                    onExpandedChange?.(false);
                    onPromptMore?.(prompt);
                  }}
                  style={{
                    minHeight: 38,
                    justifyContent: 'center',
                    paddingHorizontal: 14,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: chipBorder,
                    backgroundColor: 'rgba(255,255,255,0.05)',
                  }}
                >
                  <T size={12.5} color={subFg}>
                    More…
                  </T>
                </Tap>
              )}

              {prompt.type === 'settle' && (
                <>
                  {prompt.actions.map((action) => (
                    <Tap
                      key={action.id}
                      label={action.label}
                      onPress={() => {
                        onExpandedChange?.(false);
                        onPromptAction?.(prompt, action);
                      }}
                      style={{
                        minHeight: 38,
                        justifyContent: 'center',
                        paddingHorizontal: 16,
                        borderRadius: 999,
                        backgroundColor: '#F5F5F7',
                      }}
                    >
                      <T size={12.5} medium color="#0E1016">
                        {action.label}
                      </T>
                    </Tap>
                  ))}
                  <Tap
                    label="Partial payment"
                    onPress={() => {
                      onExpandedChange?.(false);
                      onOpenLoans?.(prompt.loan.id);
                    }}
                    style={{
                      minHeight: 38,
                      justifyContent: 'center',
                      paddingHorizontal: 14,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: chipBorder,
                      backgroundColor: chipBg,
                    }}
                  >
                    <T size={12.5} color={fg}>
                      Partial
                    </T>
                  </Tap>
                  <Tap
                    label="Not this loan"
                    onPress={dismissPromptAnimated}
                    style={{
                      minHeight: 34,
                      justifyContent: 'center',
                      paddingHorizontal: 13,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: chipBorder,
                      backgroundColor: 'rgba(255,255,255,0.05)',
                    }}
                  >
                    <T size={12.5} color={subFg}>
                      Not this
                    </T>
                  </Tap>
                </>
              )}

              {prompt.type === 'addPing' && (
                <>
                  <Tap
                    label="Add amount"
                    onPress={() => {
                      onExpandedChange?.(false);
                      onPromptMore?.(prompt);
                    }}
                    style={{
                      minHeight: 38,
                      justifyContent: 'center',
                      paddingHorizontal: 16,
                      borderRadius: 999,
                      backgroundColor: '#F5F5F7',
                    }}
                  >
                    <T size={12.5} medium color="#0E1016">
                      Add amount
                    </T>
                  </Tap>
                  <Tap
                    label="Dismiss"
                    onPress={dismissPromptAnimated}
                    style={{
                      minHeight: 38,
                      justifyContent: 'center',
                      paddingHorizontal: 14,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: chipBorder,
                      backgroundColor: chipBg,
                    }}
                  >
                    <T size={12.5} color={subFg}>
                      Dismiss
                    </T>
                  </Tap>
                </>
              )}

              {prompt.type === 'due' && (
                <>
                  <Tap
                    label="Open loan"
                    onPress={() => {
                      onExpandedChange?.(false);
                      onOpenLoans?.(prompt.loan.id);
                    }}
                    style={{
                      minHeight: 38,
                      justifyContent: 'center',
                      paddingHorizontal: 16,
                      borderRadius: 999,
                      backgroundColor: '#F5F5F7',
                    }}
                  >
                    <T size={12.5} medium color="#0E1016">
                      View
                    </T>
                  </Tap>
                  <Tap
                    label="Snooze until tomorrow"
                    onPress={dismissPromptAnimated}
                    style={{
                      minHeight: 38,
                      justifyContent: 'center',
                      paddingHorizontal: 14,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: chipBorder,
                      backgroundColor: chipBg,
                    }}
                  >
                    <T size={12.5} color={subFg}>
                      Tomorrow
                    </T>
                  </Tap>
                </>
              )}
            </ScrollView>

            <View
              style={{
                alignSelf: 'center',
                width: 34,
                height: 3.5,
                borderRadius: 2,
                backgroundColor: 'rgba(255,255,255,0.22)',
                marginTop: -2,
              }}
            />
          </Animated.View>
        ) : null}
      </Animated.View>
    </View>
  );
}
