import { useEffect, useRef } from 'react';
import { Animated, Easing, PanResponder, Platform, ScrollView, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PromptItem, QuickAction } from '../context';
import { clock, dayTitle, money, readable } from '../format';
import { Icon } from '../icons';
import { iconTone, useColors, WALLET_NAMES } from '../theme';
import { Glass, T, Tap, Tile, useLayout, WalletMark } from '../ui';

type Props = {
  item: PromptItem | null;
  queueCount: number;
  undoText: string | null;
  onAction: (item: PromptItem, action: QuickAction) => void;
  onMore: (item: PromptItem) => void;
  onDismiss: (item: PromptItem) => void;
  onOpenLoans: (loanId?: number) => void;
  onUndo: () => void;
};

// Bottom-docked frosted glass card for one-handed thumb reach.
// Matches StatusIsland's spacing, spring physics, swipe-to-dismiss, and 44pt hit targets.
export function QuickClassifyToast({
  item,
  queueCount,
  undoText,
  onAction,
  onMore,
  onDismiss,
  onOpenLoans,
  onUndo,
}: Props) {
  const c = useColors();
  const { left, right, bottom } = useSafeAreaInsets();
  const { tablet, dockMax } = useLayout();
  const appear = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  const visible = Boolean(item || undoText);
  const currentKey = undoText ? `undo:${undoText}` : item?.key ?? '';
  const itemRef = useRef(item);
  itemRef.current = item;
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const dismissAnimated = () => {
    const target = itemRef.current;
    if (!target) return;
    if (Platform.OS === 'android') Vibration.vibrate(5);
    Animated.timing(appear, {
      toValue: 0,
      duration: 160,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        dragY.setValue(0);
        onDismissRef.current(target);
      }
    });
  };

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && g.dy > Math.abs(g.dx) * 1.25,
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) dragY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (itemRef.current && (g.dy > 28 || g.vy > 0.5)) {
          dismissAnimated();
        } else {
          Animated.spring(dragY, {
            toValue: 0,
            stiffness: 380,
            damping: 26,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(dragY, { toValue: 0, stiffness: 380, damping: 26, useNativeDriver: true }).start();
      },
    }),
  ).current;

  useEffect(() => {
    if (!visible) return;
    dragY.setValue(0);
    appear.setValue(0);
    Animated.spring(appear, {
      toValue: 1,
      stiffness: 360,
      damping: 28,
      mass: 0.78,
      useNativeDriver: true,
    }).start();
  }, [currentKey, visible, appear, dragY]);

  if (!visible) return null;

  const tabBarBottom = Math.max(tablet ? 20 : 13, bottom + 4);
  const toastBottom = tabBarBottom + 62 + 12;
  const translateY = Animated.add(
    appear.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }),
    dragY,
  );

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: Math.max(14, left + 8),
        right: Math.max(14, right + 8),
        bottom: toastBottom,
        alignItems: 'center',
      }}
    >
      <Animated.View
        {...pan.panHandlers}
        style={{
          width: '100%',
          maxWidth: tablet ? dockMax : undefined,
          opacity: appear,
          transform: [{ translateY }],
        }}
      >
        <Glass radius={24}>
          {undoText ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                paddingHorizontal: 14,
                paddingVertical: 11,
                minHeight: 52,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1, minWidth: 0 }}>
                <View
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    backgroundColor: c.positiveSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="check" size={14} color={c.positive} />
                </View>
                <T size={13.5} medium lines={1}>
                  {undoText}
                </T>
              </View>
              <Tap
                label="Undo"
                hitSlop={6}
                onPress={onUndo}
                style={{
                  minHeight: 34,
                  justifyContent: 'center',
                  paddingHorizontal: 14,
                  borderRadius: 999,
                  backgroundColor: c.button,
                }}
              >
                <T size={12.5} medium color={c.onButton}>
                  Undo
                </T>
              </Tap>
            </View>
          ) : item ? (
            <View style={{ padding: 14, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {item.type === 'classify' ? (
                  <Tile size={32}>
                    <WalletMark wallet={item.entry.wallet} size={11} />
                  </Tile>
                ) : item.type === 'addPing' ? (
                  <Tile size={32}>
                    <WalletMark wallet={item.ping.wallet} size={11} />
                  </Tile>
                ) : (
                  <Tile size={32} tone={iconTone(item.type === 'due' ? 'tocheck' : 'loan', c.dark)}>
                    <Icon
                      name={item.type === 'due' ? 'tocheck' : 'loan'}
                      size={16}
                      color={item.type === 'due' ? c.warning : iconTone('loan', c.dark).fg}
                    />
                  </Tile>
                )}

                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  {item.type === 'classify' && (
                    <>
                      <T size={14} medium lines={1}>
                        {`${readable(item.entry.name)} · ${money(item.entry.amount)}`}
                      </T>
                      <T size={12} soft lines={1}>
                        {`${item.subtitle} · ${dayTitle(item.entry.time)}, ${clock(item.entry.time)}`}
                      </T>
                    </>
                  )}
                  {item.type === 'addPing' && (
                    <>
                      <T size={14} medium lines={1}>
                        {`${WALLET_NAMES[item.ping.wallet]} ${item.ping.name} · ${clock(item.ping.time)}`}
                      </T>
                      <T size={12} soft lines={1}>
                        {`${dayTitle(item.ping.time)} · No SMS yet`}
                      </T>
                    </>
                  )}
                  {item.type === 'settle' && (
                    <T size={13.5} medium lines={2}>
                      {`${readable(item.entry.name)} ${item.entry.direction === 'in' ? 'sent' : 'paid'} ${money(item.entry.amount)} — Mark ${money(item.remaining)} ${item.loan.kind === 'lent' ? 'Pabo returned' : 'Dibo repaid'}?`}
                    </T>
                  )}
                  {item.type === 'due' && (
                    <>
                      <T size={14} medium lines={1}>
                        {`${item.loan.kind === 'lent' ? 'Pabo due' : 'Dibo due'} · ${readable(item.loan.personName)}`}
                      </T>
                      <T size={12} color={c.warning} lines={1}>
                        {`${money(item.remaining)}${item.overdueDays > 0 ? ` · ${item.overdueDays}d late` : ' · Due today'}`}
                      </T>
                    </>
                  )}
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                  {queueCount > 1 && (
                    <View
                      style={{
                        borderRadius: 999,
                        backgroundColor: c.fill,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                      }}
                    >
                      <T size={11} soft>
                        {`1/${queueCount}`}
                      </T>
                    </View>
                  )}
                  <Tap
                    label="Dismiss"
                    hitSlop={10}
                    onPress={dismissAnimated}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 15,
                      backgroundColor: c.fill,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon name="close" size={14} color={c.soft} />
                  </Tap>
                </View>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
                {item.type === 'classify' &&
                  item.actions.map((action) => (
                    <Tap
                      key={action.id}
                      label={action.label}
                      hitSlop={{ top: 4, bottom: 4 }}
                      onPress={() => onAction(item, action)}
                      style={{
                        minHeight: 38,
                        justifyContent: 'center',
                        paddingHorizontal: 14,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: c.edge,
                        backgroundColor: c.panel,
                      }}
                    >
                      <T size={12.5} medium>
                        {action.label}
                      </T>
                    </Tap>
                  ))}

                {item.type === 'classify' && (
                  <Tap
                    label="More options"
                    hitSlop={{ top: 4, bottom: 4 }}
                    onPress={() => onMore(item)}
                    style={{
                      minHeight: 38,
                      justifyContent: 'center',
                      paddingHorizontal: 14,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: c.edge,
                      backgroundColor: c.fill,
                    }}
                  >
                    <T size={12.5} soft>
                      More…
                    </T>
                  </Tap>
                )}

                {item.type === 'settle' && (
                  <>
                    {item.actions.map((action) => (
                      <Tap
                        key={action.id}
                        label={action.label}
                        hitSlop={{ top: 4, bottom: 4 }}
                        onPress={() => onAction(item, action)}
                        style={{
                          minHeight: 38,
                          justifyContent: 'center',
                          paddingHorizontal: 16,
                          borderRadius: 999,
                          backgroundColor: c.button,
                        }}
                      >
                        <T size={12.5} medium color={c.onButton}>
                          {action.label}
                        </T>
                      </Tap>
                    ))}
                    <Tap
                      label="Partial payment"
                      hitSlop={{ top: 4, bottom: 4 }}
                      onPress={() => onOpenLoans(item.loan.id)}
                      style={{
                        minHeight: 38,
                        justifyContent: 'center',
                        paddingHorizontal: 14,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: c.edge,
                        backgroundColor: c.panel,
                      }}
                    >
                      <T size={12.5}>Partial</T>
                    </Tap>
                    <Tap
                      label="Not this loan"
                      hitSlop={{ top: 4, bottom: 4 }}
                      onPress={dismissAnimated}
                      style={{
                        minHeight: 38,
                        justifyContent: 'center',
                        paddingHorizontal: 14,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: c.edge,
                        backgroundColor: c.fill,
                      }}
                    >
                      <T size={12.5} soft>
                        Not this
                      </T>
                    </Tap>
                  </>
                )}

                {item.type === 'addPing' && (
                  <>
                    <Tap
                      label="Add amount"
                      hitSlop={{ top: 4, bottom: 4 }}
                      onPress={() => onMore(item)}
                      style={{
                        minHeight: 38,
                        justifyContent: 'center',
                        paddingHorizontal: 16,
                        borderRadius: 999,
                        backgroundColor: c.button,
                      }}
                    >
                      <T size={12.5} medium color={c.onButton}>
                        Add amount
                      </T>
                    </Tap>
                    <Tap
                      label="Dismiss"
                      hitSlop={{ top: 4, bottom: 4 }}
                      onPress={dismissAnimated}
                      style={{
                        minHeight: 38,
                        justifyContent: 'center',
                        paddingHorizontal: 14,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: c.edge,
                        backgroundColor: c.panel,
                      }}
                    >
                      <T size={12.5} soft>
                        Dismiss
                      </T>
                    </Tap>
                  </>
                )}

                {item.type === 'due' && (
                  <>
                    <Tap
                      label="Open loan"
                      hitSlop={{ top: 4, bottom: 4 }}
                      onPress={() => onOpenLoans(item.loan.id)}
                      style={{
                        minHeight: 38,
                        justifyContent: 'center',
                        paddingHorizontal: 16,
                        borderRadius: 999,
                        backgroundColor: c.button,
                      }}
                    >
                      <T size={12.5} medium color={c.onButton}>
                        View
                      </T>
                    </Tap>
                    <Tap
                      label="Snooze until tomorrow"
                      hitSlop={{ top: 4, bottom: 4 }}
                      onPress={dismissAnimated}
                      style={{
                        minHeight: 38,
                        justifyContent: 'center',
                        paddingHorizontal: 14,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: c.edge,
                        backgroundColor: c.panel,
                      }}
                    >
                      <T size={12.5} soft>
                        Tomorrow
                      </T>
                    </Tap>
                  </>
                )}
              </ScrollView>
            </View>
          ) : null}
        </Glass>
      </Animated.View>
    </View>
  );
}
