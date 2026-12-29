import { useMemo, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { barsFor, Chart } from '../chart';
import { clock, dayTitle, monthKey } from '../format';
import { Icon } from '../icons';
import { byCategory, byDay, EntryList, firstMonth, totals } from '../lists';
import type { Wallet } from '../parser';
import { iconTone, useColors, useThemeMode, WALLET_NAMES, WALLETS } from '../theme';
import { animateLayout, Banner, Logo, Money, MonthBar, Panel, T, Tap, Tile, useLayout, WalletMark } from '../ui';
import type { ScreenProps } from '../useHisab';
import { EmptyMonth, NoMessages } from './Start';

export function Home({ hisab, month, setMonth, open, onOpenCategory }: ScreenProps) {
  const c = useColors();
  const { setMode } = useThemeMode();
  const { tablet } = useLayout();
  const { entries, balances, toCheck, canRead, allowed, notifAllowed, notifBannerDismissed, customCategories, classifier } = hisab;
  const [hidden, setHidden] = useState(false);
  const [walletFilter, setWalletFilter] = useState<Wallet | null>(null);
  const themeSpin = useRef(new Animated.Value(0)).current;
  const maskFade = useRef(new Animated.Value(1)).current;

  const shown = useMemo(
    () =>
      entries.filter(
        (e) =>
          (month === null || monthKey(e.time) === month) &&
          (walletFilter === null || e.wallet === walletFilter),
      ),
    [entries, month, walletFilter],
  );
  const items = useMemo(() => byDay(shown), [shown]);
  const topCategories = useMemo(
    () =>
      byCategory(
        shown.filter((e) => e.direction === 'out'),
        customCategories,
        classifier,
      ).slice(0, 3),
    [shown, customCategories, classifier],
  );
  const bars = useMemo(() => barsFor(shown, month), [shown, month]);
  const t = useMemo(() => totals(shown), [shown]);
  const net = t.in - t.out;
  const months = useMemo(() => [...new Set(entries.map((e) => monthKey(e.time)))], [entries]);

  // Total money is the balance written in the latest SMS from each wallet.
  const wallets = WALLETS.flatMap((wallet) => {
    const balance = balances[wallet];
    return balance ? [{ wallet, ...balance }] : [];
  });
  const total = wallets.reduce((all, w) => all + w.amount, 0);
  const latest = Math.max(0, ...wallets.map((w) => w.time));
  const day = dayTitle(latest);
  const nothing = entries.length === 0 && wallets.length === 0 && toCheck.length === 0;

  const toggleTheme = () => {
    themeSpin.setValue(0);
    Animated.timing(themeSpin, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    setMode(c.dark ? 'light' : 'dark');
  };

  const toggleHidden = () => {
    Animated.sequence([
      Animated.timing(maskFade, { toValue: 0.35, duration: 90, useNativeDriver: true }),
      Animated.timing(maskFade, { toValue: 1, duration: 160, useNativeDriver: true }),
    ]).start();
    setHidden((prev) => !prev);
  };

  const toggleWallet = (wallet: Wallet) => {
    animateLayout();
    setWalletFilter((prev) => (prev === wallet ? null : wallet));
  };

  const header = (
    <View style={{ gap: 10 }}>
      {/* Top bar: brand on left, 1-tap theme toggle + developer icon on right */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Logo size={26} />
          <T size={18} medium>
            Hisab
          </T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Tap
            label={c.dark ? 'Switch to light mode' : 'Switch to dark mode'}
            onPress={toggleTheme}
          >
            <Panel style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' }}>
              <Animated.View
                style={{
                  transform: [
                    { rotate: themeSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) },
                    { scale: themeSpin.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.82, 1] }) },
                  ],
                }}
              >
                <Icon name={c.dark ? 'sun' : 'moon'} size={19} color={c.ink} />
              </Animated.View>
            </Panel>
          </Tap>
          <Tap label="Developer and appearance" onPress={() => open({ sheet: 'contact' })}>
            <Panel style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="user" size={19} color={c.ink} />
            </Panel>
          </Tap>
        </View>
      </View>

      {/* HEAT POINT 1: Hero balance (tap to hide/show) + quiet timestamp */}
      <Tap
        label={hidden ? 'Show total balance' : 'Hide total balance'}
        onPress={toggleHidden}
        style={{ gap: 2, paddingHorizontal: 4, paddingTop: 4, paddingBottom: 4 }}
      >
        <T size={13.5} soft>
          Total money
        </T>
        <Animated.View style={{ opacity: maskFade }}>
          {hidden ? (
            <T size={46} medium>
              ৳ •••••
            </T>
          ) : (
            <Money paisa={total} size={46} />
          )}
        </Animated.View>
        <T size={12.5} soft>
          {latest ? `Updated ${day === 'Today' ? clock(latest) : day}` : 'No balance in SMS yet'}
        </T>
      </Tap>

      {/* HEAT POINT 2: Tappable wallet balance strip */}
      {wallets.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: !tablet && wallets.length >= 4 ? 'wrap' : 'nowrap', gap: 8 }}>
          {wallets.map((w) => {
            const active = walletFilter === w.wallet;
            return (
              <Tap
                key={w.wallet}
                label={`${WALLET_NAMES[w.wallet]} balance. ${active ? 'Clear filter' : 'Filter by wallet'}`}
                selected={active}
                onPress={() => toggleWallet(w.wallet)}
                style={{
                  flex: !tablet && wallets.length >= 4 ? undefined : 1,
                  flexBasis: !tablet && wallets.length >= 4 ? '46%' : undefined,
                  flexGrow: 1,
                  minWidth: 0,
                  gap: 3,
                  padding: 12,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: active ? c.ink : c.edge,
                  backgroundColor: c.panel,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <WalletMark wallet={w.wallet} />
                  <T size={12.5} soft={!active} medium={active} lines={1}>
                    {WALLET_NAMES[w.wallet]}
                  </T>
                </View>
                {hidden ? (
                  <T size={tablet ? 18 : 16} medium>
                    ৳•••
                  </T>
                ) : (
                  <Money paisa={w.amount} size={tablet ? 18 : 16} fit />
                )}
              </Tap>
            );
          })}
        </View>
      )}

      {/* Quiet contextual banners (warning amber / info blue, dismissible notification prompt) */}
      {canRead && !allowed && (
        <Banner tone="warning" icon="smsoff" title="SMS access is off" text="New messages are not added." action="Turn on" onPress={hisab.allow} />
      )}
      {canRead && !notifAllowed && !notifBannerDismissed && (
        <Banner
          tone="info"
          icon="chat"
          title="Catch app payments"
          text="Read bKash, Nagad, Rocket & bank notifications."
          action="Enable"
          onPress={hisab.openNotifSettings}
          onDismiss={hisab.dismissNotifBanner}
        />
      )}
      {toCheck.length > 0 && (
        <Banner
          tone="warning"
          icon="tocheck"
          title={toCheck.length === 1 ? '1 message to check' : `${toCheck.length} messages to check`}
          text="Needs a quick tap to count."
          action="Check"
          onPress={() => open({ sheet: 'check' })}
        />
      )}

      {/* HEAT POINT 3: Monthly cashflow card (In · Out · Net + chart) */}
      {nothing && canRead && allowed ? (
        <NoMessages onRetry={hisab.check} onAdd={() => open({ sheet: 'add' })} />
      ) : (
        <Panel style={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 12, gap: 10 }}>
          <MonthBar
            month={month}
            first={firstMonth(entries)}
            last={monthKey(Date.now())}
            onChange={setMonth}
            onOpen={() => open({ sheet: 'months' })}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <T size={12} soft lines={1}>
                In
              </T>
              <Money paisa={t.in} size={16} color={t.in > 0 ? c.positive : undefined} fit />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <T size={12} soft lines={1}>
                Out
              </T>
              <Money paisa={t.out} size={16} fit />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2, alignItems: 'flex-end' }}>
              <T size={12} soft lines={1}>
                Net
              </T>
              <Money
                paisa={Math.abs(net)}
                sign={net > 0 ? '+' : net < 0 ? '-' : ''}
                color={net > 0 ? c.positive : net < 0 ? c.negative : c.soft}
                size={16}
                fit
              />
            </View>
          </View>
          <Chart bars={bars} show="both" height={tablet ? 112 : 88} />
        </Panel>
      )}

      {/* HEAT POINT 4: Top 3 spending categories with flat semantic icon colors */}
      {topCategories.length > 0 && (
        <Panel style={{ padding: 12, paddingTop: 10, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 2 }}>
            <T size={15} medium>
              Top spending
            </T>
            {onOpenCategory && (
              <Tap
                label="See all spending categories"
                onPress={() => onOpenCategory()}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32, paddingHorizontal: 4 }}
              >
                <T size={13} soft>
                  See all
                </T>
                <Icon name="next" size={14} color={c.soft} />
              </Tap>
            )}
          </View>
          {topCategories.map((cat) => {
            if (cat.type !== 'group') return null;
            const catId = cat.key.startsWith('c') ? cat.key.slice(1) : cat.key;
            const tone = iconTone(cat.icon ?? 'shop', c.dark);
            return (
              <Tap
                key={cat.key}
                label={`${cat.title}, ${cat.percent} percent`}
                onPress={() => onOpenCategory?.(catId)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 4, paddingVertical: 4 }}
              >
                <Tile size={36} tone={tone}>
                  <Icon name={cat.icon ?? 'shop'} size={18} color={tone.fg} />
                </Tile>
                <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                  <T size={14} medium lines={1}>
                    {cat.title}
                  </T>
                  <View style={{ flexDirection: 'row', gap: 2, height: 4, width: `${Math.max(8, Math.round(cat.part * 100))}%` }}>
                    {WALLETS.filter((w) => cat.shares[w] > 0).map((w) => (
                      <View key={w} style={{ flex: cat.shares[w], borderRadius: 2, backgroundColor: c[w] }} />
                    ))}
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end', flexShrink: 0, maxWidth: '40%' }}>
                  <Money paisa={cat.total} size={14.5} fit />
                  <T size={12} soft lines={1}>
                    {`${cat.percent}%`}
                  </T>
                </View>
              </Tap>
            );
          })}
        </Panel>
      )}
      {items.length === 0 && !nothing && <EmptyMonth month={month} months={months} onGo={setMonth} />}
    </View>
  );

  return (
    <EntryList
      header={header}
      items={items}
      customCategories={customCategories}
      classifier={classifier}
      onEntry={(e) => open({ sheet: 'entry', id: e.id })}
    />
  );
}
