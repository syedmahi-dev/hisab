import { useMemo, useRef, useState } from 'react';
import { Animated, Easing, TextInput, View } from 'react-native';
import { barsFor, Chart } from '../chart';
import { clock, dayTitle, money, monthKey } from '../format';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { byCategory, byDay, EntryList, firstMonth, matchesQuery, totals } from '../lists';
import type { Wallet } from '../parser';
import { iconTone, useColors, useThemeMode, WALLET_NAMES, WALLETS } from '../theme';
import { animateLayout, Banner, Logo, Money, MonthBar, Panel, T, Tap, Tile, useLayout, WalletMark } from '../ui';
import type { ScreenProps } from '../useHisab';
import { EmptyMonth, NoMessages } from './Start';

type WalletCard = { id: string; wallet: Wallet; bankKey?: string; label: string; amount: number; time: number };
type FilterSelection = { id: string; wallet: Wallet; bankKey?: string } | null;

export function Home({ hisab, month, setMonth, open, onOpenCategory }: ScreenProps) {
  const c = useColors();
  const str = useT();
  const { setMode } = useThemeMode();
  const { tablet } = useLayout();
  const {
    entries,
    balances,
    bankBalances,
    toCheck,
    canRead,
    allowed,
    notifAllowed,
    notifBannerDismissed,
    refreshing,
    pullRefresh,
    customCategories,
    classifier,
  } = hisab;
  const [hidden, setHidden] = useState(false);
  const [walletFilter, setWalletFilter] = useState<FilterSelection>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const themeSpin = useRef(new Animated.Value(0)).current;
  const maskFade = useRef(new Animated.Value(1)).current;

  const shown = useMemo(
    () =>
      entries.filter((e) => {
        if (month !== null && monthKey(e.time) !== month) return false;
        if (walletFilter) {
          if (e.wallet !== walletFilter.wallet) return false;
          if (walletFilter.bankKey && (e.bankName ?? '').toLowerCase() !== walletFilter.bankKey) return false;
        }
        if (query.trim() && !matchesQuery(e, query)) return false;
        return true;
      }),
    [entries, month, walletFilter, query],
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

  // Expand "bank" into per-bank cards whenever individual bank balances exist.
  const walletCards: WalletCard[] = WALLETS.flatMap<WalletCard>((wallet) => {
    if (wallet === 'bank' && bankBalances.length > 0) {
      return bankBalances.map((b) => ({
        id: `bank:${b.key}`,
        wallet: 'bank' as const,
        bankKey: b.key,
        label: b.name,
        amount: b.amount,
        time: b.time,
      }));
    }
    const balance = balances[wallet];
    return balance ? [{ id: wallet, wallet, label: WALLET_NAMES[wallet], amount: balance.amount, time: balance.time }] : [];
  });
  const total = walletCards.reduce((all, w) => all + w.amount, 0);
  const latest = Math.max(0, ...walletCards.map((w) => w.time));
  const day = dayTitle(latest);
  const nothing = entries.length === 0 && walletCards.length === 0 && toCheck.length === 0;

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

  const toggleWallet = (card: WalletCard) => {
    animateLayout();
    setWalletFilter((prev) => (prev?.id === card.id ? null : { id: card.id, wallet: card.wallet, bankKey: card.bankKey }));
  };

  const toggleSearch = () => {
    animateLayout();
    if (searching) setQuery('');
    setSearching((prev) => !prev);
  };

  const header = (
    <View style={{ gap: 10 }}>
      {/* Top bar: brand on left, search + 1-tap theme toggle + developer icon on right */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Logo size={26} />
          <T size={18} medium>
            Hisab
          </T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Tap label={searching ? 'Close search' : 'Search entries'} onPress={toggleSearch}>
            <Panel
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                borderColor: searching ? c.ink : c.edge,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name={searching ? 'close' : 'search'} size={18} color={c.ink} />
            </Panel>
          </Tap>
          <Tap label={c.dark ? 'Switch to light mode' : 'Switch to dark mode'} onPress={toggleTheme}>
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

      {searching && (
        <Panel
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 14,
            minHeight: 46,
            borderRadius: 18,
          }}
        >
          <Icon name="search" size={17} color={c.soft} />
          <TextInput
            autoFocus
            accessibilityLabel="Search entries"
            placeholder={str.searchPlaceholder}
            placeholderTextColor={c.soft}
            selectionColor={c.ink}
            value={query}
            onChangeText={setQuery}
            maxFontSizeMultiplier={1.4}
            style={{
              flex: 1,
              minHeight: 44,
              padding: 0,
              color: c.ink,
              fontFamily: 'Geist_400Regular',
              fontSize: 15,
            }}
          />
          {query !== '' && (
            <Tap label="Clear search" onPress={() => setQuery('')} style={{ padding: 6 }}>
              <Icon name="close" size={16} color={c.soft} />
            </Tap>
          )}
        </Panel>
      )}

      {/* HEAT POINT 1: Hero balance (tap to hide/show) + quiet timestamp */}
      <Tap
        label={hidden ? 'Show total balance' : 'Hide total balance'}
        onPress={toggleHidden}
        style={{ gap: 2, paddingHorizontal: 4, paddingTop: 4, paddingBottom: 4 }}
      >
        <T size={13.5} soft>
          {str.totalMoney}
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
          {latest ? str.updatedAt(day === 'Today' ? clock(latest) : day) : str.noBalance}
        </T>
      </Tap>

      {/* HEAT POINT 2: Tappable wallet & per-bank balance strip */}
      {walletCards.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: !tablet && walletCards.length >= 4 ? 'wrap' : 'nowrap', gap: 8 }}>
          {walletCards.map((w) => {
            const active = walletFilter?.id === w.id;
            return (
              <Tap
                key={w.id}
                label={`${w.label} balance. ${active ? 'Clear filter' : 'Filter by wallet'}`}
                selected={active}
                onPress={() => toggleWallet(w)}
                style={{
                  flex: !tablet && walletCards.length >= 4 ? undefined : 1,
                  flexBasis: !tablet && walletCards.length >= 4 ? '46%' : undefined,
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
                    {w.label}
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
        <Banner tone="warning" icon="smsoff" title={str.smsOff} text={str.smsOffDesc} action={str.turnOn} onPress={hisab.allow} />
      )}
      {canRead && !notifAllowed && !notifBannerDismissed && (
        <Banner
          tone="info"
          icon="chat"
          title={str.catchApps}
          text={str.catchAppsDesc}
          action={str.enable}
          onPress={hisab.openNotifSettings}
          onDismiss={hisab.dismissNotifBanner}
        />
      )}
      {toCheck.length > 0 && (
        <Banner
          tone="warning"
          icon="tocheck"
          title={toCheck.length === 1 ? str.checkOne : str.checkMany(toCheck.length)}
          text={str.checkDesc}
          action={str.check}
          onPress={() => open({ sheet: 'check' })}
        />
      )}

      {/* HEAT POINT 3: Monthly cashflow card (In · Out · Net + optional Budget + chart) */}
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
                {str.inLabel}
              </T>
              <Money paisa={t.in} size={16} color={t.in > 0 ? c.positive : undefined} fit />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <T size={12} soft lines={1}>
                {str.outLabel}
              </T>
              <Money paisa={t.out} size={16} fit />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2, alignItems: 'flex-end' }}>
              <T size={12} soft lines={1}>
                {str.netLabel}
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
          {hisab.monthlyBudget > 0 && month !== null && (() => {
            const pct = Math.round((t.out / hisab.monthlyBudget) * 100);
            const barColor = pct >= 100 ? c.negative : pct >= 80 ? c.warning : c.positive;
            return (
              <View style={{ gap: 5 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <T size={12} soft>
                    {str.budget}
                  </T>
                  <T size={12} color={barColor}>
                    {`${money(t.out)} / ${money(hisab.monthlyBudget)} (${pct}%)`}
                  </T>
                </View>
                <View style={{ height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: c.empty }}>
                  <View
                    style={{
                      height: 5,
                      borderRadius: 3,
                      width: `${Math.min(100, Math.max(2, pct))}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </View>
              </View>
            );
          })()}
          <Chart bars={bars} show="both" height={tablet ? 112 : 88} />
        </Panel>
      )}

      {/* HEAT POINT 4: Top 3 spending categories with flat semantic icon colors */}
      {topCategories.length > 0 && (
        <Panel style={{ padding: 12, paddingTop: 10, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 2 }}>
            <T size={15} medium>
              {str.topSpending}
            </T>
            {onOpenCategory && (
              <Tap
                label="See all spending categories"
                onPress={() => onOpenCategory()}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32, paddingHorizontal: 4 }}
              >
                <T size={13} soft>
                  {str.seeAll}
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
      {items.length === 0 && query.trim() !== '' && (
        <Panel style={{ padding: 16 }}>
          <T soft>{str.noMatch(query.trim())}</T>
        </Panel>
      )}
      {items.length === 0 && query.trim() === '' && !nothing && <EmptyMonth month={month} months={months} onGo={setMonth} />}
    </View>
  );

  return (
    <EntryList
      header={header}
      items={items}
      customCategories={customCategories}
      classifier={classifier}
      refreshing={refreshing}
      onRefresh={pullRefresh}
      onEntry={(e) => open({ sheet: 'entry', id: e.id })}
    />
  );
}
