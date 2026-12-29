import { useEffect, useRef } from 'react';
import { Animated, Easing, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PromptItem, QuickAction } from '../context';
import { clock, dayTitle, money, readable } from '../format';
import { Icon } from '../icons';
import { iconTone, useColors } from '../theme';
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
  const visible = Boolean(item || undoText);
  const currentKey = undoText ? `undo:${undoText}` : item?.key ?? '';

  useEffect(() => {
    if (!visible) return;
    appear.setValue(0);
    Animated.timing(appear, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [currentKey, visible, appear]);

  if (!visible) return null;

  const tabBarBottom = Math.max(tablet ? 20 : 13, bottom + 4);
  const toastBottom = tabBarBottom + 62 + 10;

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: Math.max(13, left + 8),
        right: Math.max(13, right + 8),
        bottom: toastBottom,
        alignItems: 'center',
      }}
    >
      <Animated.View
        renderToHardwareTextureAndroid
        style={{
          width: '100%',
          maxWidth: tablet ? dockMax : undefined,
          opacity: appear,
          transform: [
            {
              translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }),
            },
          ],
        }}
      >
        <Glass radius={22}>
          {undoText ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                paddingHorizontal: 14,
                paddingVertical: 11,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                <Icon name="check" size={16} color={c.positive} />
                <T size={13.5} medium lines={1}>
                  {undoText}
                </T>
              </View>
              <Tap
                label="Undo"
                onPress={onUndo}
                style={{
                  minHeight: 30,
                  justifyContent: 'center',
                  paddingHorizontal: 12,
                  borderRadius: 99,
                  backgroundColor: c.button,
                }}
              >
                <T size={12.5} medium color={c.onButton}>
                  Undo
                </T>
              </Tap>
            </View>
          ) : item ? (
            <View style={{ paddingHorizontal: 12, paddingVertical: 10, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {item.type === 'classify' ? (
                  <WalletMark wallet={item.entry.wallet} size={10} />
                ) : (
                  <Tile size={26} tone={iconTone(item.type === 'due' ? 'tocheck' : 'loan', c.dark)}>
                    <Icon
                      name={item.type === 'due' ? 'tocheck' : 'loan'}
                      size={14}
                      color={item.type === 'due' ? c.warning : iconTone('loan', c.dark).fg}
                    />
                  </Tile>
                )}

                <View style={{ flex: 1, minWidth: 0 }}>
                  {item.type === 'classify' && (
                    <>
                      <T size={13.5} medium lines={1}>
                        {`${readable(item.entry.name)} · ${money(item.entry.amount)}`}
                      </T>
                      <T size={12} soft lines={1}>
                        {`${item.subtitle} · ${dayTitle(item.entry.time)}, ${clock(item.entry.time)}`}
                      </T>
                    </>
                  )}
                  {item.type === 'settle' && (
                    <T size={13} medium lines={2}>
                      {`${readable(item.entry.name)} ${item.entry.direction === 'in' ? 'sent' : 'paid'} ${money(item.entry.amount)} — Mark ${money(item.remaining)} ${item.loan.kind === 'lent' ? 'Pabo returned' : 'Dibo repaid'}?`}
                    </T>
                  )}
                  {item.type === 'due' && (
                    <>
                      <T size={13.5} medium lines={1}>
                        {`${item.loan.kind === 'lent' ? 'Pabo due' : 'Dibo due'} · ${readable(item.loan.personName)}`}
                      </T>
                      <T size={12} color={c.warning} lines={1}>
                        {`${money(item.remaining)}${item.overdueDays > 0 ? ` · ${item.overdueDays}d late` : ' · Due today'}`}
                      </T>
                    </>
                  )}
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                  {queueCount > 1 && (
                    <View
                      style={{
                        borderRadius: 99,
                        backgroundColor: c.fill,
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                      }}
                    >
                      <T size={11} soft>
                        {`1/${queueCount}`}
                      </T>
                    </View>
                  )}
                  <Tap
                    label="Dismiss"
                    onPress={() => onDismiss(item)}
                    style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="close" size={15} color={c.soft} />
                  </Tap>
                </View>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {item.type === 'classify' &&
                  item.actions.map((action) => (
                    <Tap
                      key={action.id}
                      label={action.label}
                      onPress={() => onAction(item, action)}
                      style={{
                        minHeight: 32,
                        justifyContent: 'center',
                        paddingHorizontal: 11,
                        borderRadius: 99,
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
                    onPress={() => onMore(item)}
                    style={{
                      minHeight: 32,
                      justifyContent: 'center',
                      paddingHorizontal: 11,
                      borderRadius: 99,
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
                        onPress={() => onAction(item, action)}
                        style={{
                          minHeight: 32,
                          justifyContent: 'center',
                          paddingHorizontal: 12,
                          borderRadius: 99,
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
                      onPress={() => onOpenLoans(item.loan.id)}
                      style={{
                        minHeight: 32,
                        justifyContent: 'center',
                        paddingHorizontal: 11,
                        borderRadius: 99,
                        borderWidth: 1,
                        borderColor: c.edge,
                        backgroundColor: c.panel,
                      }}
                    >
                      <T size={12.5}>Partial</T>
                    </Tap>
                    <Tap
                      label="Not this loan"
                      onPress={() => onDismiss(item)}
                      style={{
                        minHeight: 32,
                        justifyContent: 'center',
                        paddingHorizontal: 11,
                        borderRadius: 99,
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

                {item.type === 'due' && (
                  <>
                    <Tap
                      label="Open loan"
                      onPress={() => onOpenLoans(item.loan.id)}
                      style={{
                        minHeight: 32,
                        justifyContent: 'center',
                        paddingHorizontal: 12,
                        borderRadius: 99,
                        backgroundColor: c.button,
                      }}
                    >
                      <T size={12.5} medium color={c.onButton}>
                        View
                      </T>
                    </Tap>
                    <Tap
                      label="Snooze until tomorrow"
                      onPress={() => onDismiss(item)}
                      style={{
                        minHeight: 32,
                        justifyContent: 'center',
                        paddingHorizontal: 11,
                        borderRadius: 99,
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
