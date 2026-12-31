import { memo, startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, TextInput, View } from 'react-native';
import { barsFor, Chart } from '../chart';
import { clock, dayTitle, money, monthKey, shortDay } from '../format';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { byCategory, byDay, EntryList, firstMonth, matchesQuery, totals } from '../lists';
import { defaultAccountScope, type Wallet } from '../parser';
import { iconTone, useColors, useThemeMode, WALLET_NAMES } from '../theme';
import { animateLayout, Banner, Logo, Money, MonthBar, Panel, Reveal, T, Tap, Tile, useLayout, WalletBadge } from '../ui';
import type { ScreenProps } from '../useHisab';
import { EmptyMonth, NoMessages } from './Start';

const HOME_PAGE = 15;
const HOME_STEP = 25;

type WalletCard = {
  id: string;
  key: string;
  wallet: Wallet;
  label: string;
  defaultLabel: string;
  isCard?: boolean;
  isDefaultApp: boolean;
  hiddenFromTotal: boolean;
  amount: number;
  time: number;
  estimated: boolean;
  deltaCount: number;
  deltaAmount: number;
};
type FilterSelection = { id: string; key: string; wallet: Wallet } | null;

function freshnessWhen(time: number): string {
  const title = dayTitle(time);
  return title === 'Today' ? clock(time) : title === 'Yesterday' ? 'Yesterday' : shortDay(time);
}

export const Home = memo(function Home({ hisab, month, setMonth, open, onOpenCategory }: ScreenProps) {
  const c = useColors();
  const str = useT();
  const { setMode } = useThemeMode();
  const { tablet } = useLayout();
  const {
    entries,
    accounts,
    accountLabels,
    defaultAccounts,
    hiddenAccounts,
    unlinkedEntries,
    toCheck,
    canRead,
    allowed,
    notifAllowed,
    notifConnected,
    accessEnabled,
    accessBannerDismissed,
    notifBannerDismissed,
    refreshing,
    pullRefresh,
    customCategories,
    classifier,
    loanSummary,
    loanTags,
    promptQueue,
  } = hisab;
  const [hidden, setHidden] = useState(false);
  const [walletFilter, setWalletFilter] = useState<FilterSelection>(null);
  const [showAllAccounts, setShowAllAccounts] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(HOME_PAGE);
  const themeSpin = useRef(new Animated.Value(0)).current;
  const maskFade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    setVisibleCount(HOME_PAGE);
  }, [month, walletFilter, query]);

  const shown = useMemo(
    () =>
      entries.filter((e) => {
        if (month !== null && monthKey(e.time) !== month) return false;
        if (walletFilter) {
          if (e.wallet !== walletFilter.wallet) return false;
          if (e.accountKey !== undefined && e.accountKey !== '') {
            if (e.accountKey !== walletFilter.key) return false;
          } else if (walletFilter.key !== walletFilter.wallet) {
            return false;
          }
        }
        if (query.trim() && !matchesQuery(e, query)) return false;
        return true;
      }),
    [entries, month, walletFilter, query],
  );
  const visibleEntries = useMemo(
    () => (query.trim() !== '' ? shown : shown.slice(0, visibleCount)),
    [shown, query, visibleCount],
  );
  const items = useMemo(() => byDay(visibleEntries), [visibleEntries]);
  const remainingCount = query.trim() !== '' ? 0 : Math.max(0, shown.length - visibleEntries.length);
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

  // One card per distinct SIM / bank A/C / card account (custom labels supported).
  const walletCards: WalletCard[] = useMemo(() => {
    const scopeCounts = new Map<string, number>();
    for (const a of accounts) {
      if (a.isCard) continue;
      const sc = defaultAccountScope(a);
      scopeCounts.set(sc, (scopeCounts.get(sc) ?? 0) + 1);
    }
    return accounts.map((a) => {
      const sc = defaultAccountScope(a);
      const isDefaultApp = !a.isCard && (scopeCounts.get(sc) ?? 0) > 1 && defaultAccounts[sc] === a.key;
      return {
        id: a.key,
        key: a.key,
        wallet: a.wallet,
        label: accountLabels[a.key] || a.label,
        defaultLabel: a.label,
        isCard: a.isCard,
        isDefaultApp,
        hiddenFromTotal: hiddenAccounts.includes(a.key),
        amount: a.amount,
        time: a.time,
        estimated: a.estimated,
        deltaCount: a.deltaCount,
        deltaAmount: a.deltaAmount,
      };
    });
  }, [accounts, accountLabels, defaultAccounts, hiddenAccounts]);
  const cashAccounts = useMemo(() => walletCards.filter((w) => !w.isCard && !w.hiddenFromTotal), [walletCards]);
  const total = useMemo(() => cashAccounts.reduce((all, w) => all + w.amount, 0), [cashAccounts]);
  const visibleAccounts = useMemo(
    () => (showAllAccounts || walletCards.length <= 3 ? walletCards : walletCards.slice(0, 3)),
    [showAllAccounts, walletCards],
  );
  const activeCard = walletFilter ? walletCards.find((w) => w.id === walletFilter.id) : undefined;
  const activeLabel = activeCard?.label ?? (walletFilter ? WALLET_NAMES[walletFilter.wallet] : '');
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
    startTransition(() => {
      setWalletFilter((prev) => (prev?.id === card.id ? null : { id: card.id, key: card.key, wallet: card.wallet }));
    });
  };

  const toggleSearch = () => {
    animateLayout();
    if (searching) setQuery('');
    setSearching((prev) => !prev);
  };

  const header = (
    <View style={{ gap: 14 }}>
      {/* Top bar: brand on left, quiet ghost icon actions on right */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Logo size={26} />
          <T size={18} medium>
            Hisab
          </T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Tap
            label={searching ? 'Close search' : 'Search entries'}
            onPress={toggleSearch}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: searching ? c.fill : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={searching ? 'close' : 'search'} size={18} color={c.ink} />
          </Tap>
          <Tap
            label={c.dark ? 'Switch to light mode' : 'Switch to dark mode'}
            onPress={toggleTheme}
            style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }}
          >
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
          </Tap>
          <Tap
            label="Settings"
            onPress={() => open({ sheet: 'contact' })}
            style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="settings" size={19} color={c.ink} />
          </Tap>
        </View>
      </View>

      {searching && (
        <Reveal offset={-8} duration={180}>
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
        </Reveal>
      )}

      {/* HEAT POINT 1: Unified Remaining Balance Liquidity Card */}
      <Panel style={{ padding: 16, borderRadius: 24 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T size={13} soft>
            {str.remainingBalance}
          </T>
          <Tap
            label={hidden ? 'Show total balance' : 'Hide total balance'}
            onPress={toggleHidden}
            style={{ width: 34, height: 34, borderRadius: 17, marginRight: -6, marginVertical: -6, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={hidden ? 'eyeOff' : 'eye'} size={18} color={c.soft} />
          </Tap>
        </View>

        <Tap
          label={hidden ? 'Show total balance' : 'Hide total balance'}
          onPress={toggleHidden}
          style={{ marginTop: 2 }}
        >
          <Animated.View style={{ opacity: maskFade }}>
            {hidden ? (
              <T size={40} medium>
                ৳ •••••
              </T>
            ) : (
              <Money paisa={total} size={40} />
            )}
          </Animated.View>
        </Tap>

        <View style={{ marginTop: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={12.5} soft={!walletFilter} color={walletFilter ? c[walletFilter.wallet] : undefined} lines={1}>
              {walletFilter
                ? str.filteringAccount(activeLabel)
                : cashAccounts.length === 1
                  ? str.leftAcrossOne
                  : cashAccounts.length > 1
                    ? str.leftAcrossMany(cashAccounts.length)
                    : str.noBalance}
            </T>
          </View>
          {activeCard && (
            <Tap
              label={str.renameAccountTitle}
              hitSlop={8}
              onPress={() => open({ sheet: 'account', key: activeCard.key, defaultLabel: activeCard.defaultLabel })}
              style={{ minHeight: 28, justifyContent: 'center', paddingHorizontal: 4 }}
            >
              <T size={12.5} medium color={c[activeCard.wallet]}>
                {str.renameLabel}
              </T>
            </Tap>
          )}
        </View>

        {walletCards.length > 0 && (
          <>
            <View style={{ height: 1, backgroundColor: c.hair, marginTop: 14, marginBottom: 6 }} />
            <View style={{ gap: 2 }}>
              {visibleAccounts.map((w) => {
                const active = walletFilter?.id === w.id;
                const when = freshnessWhen(w.time);
                const deltaStr =
                  w.deltaAmount > 0 ? `+${money(w.deltaAmount)}` : w.deltaAmount < 0 ? `-${money(Math.abs(w.deltaAmount))}` : '';
                const freshness = w.estimated
                  ? deltaStr && !hidden
                    ? str.estDeltaTag(deltaStr)
                    : str.estTag(when)
                  : str.smsTag(when);
                const baseSubText = w.isCard
                  ? `${str.cardTag} · ${freshness}`
                  : w.hiddenFromTotal
                    ? `${str.notInTotalTag} · ${freshness}`
                    : freshness;
                const subText = w.isDefaultApp ? `${str.defaultAppTag} · ${baseSubText}` : baseSubText;
                return (
                  <Tap
                    key={w.id}
                    label={`${w.label} balance. ${active ? 'Clear filter' : 'Filter by wallet'}`}
                    selected={active}
                    onPress={() => toggleWallet(w)}
                    style={{
                      minHeight: 50,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      paddingVertical: 7,
                      paddingHorizontal: 8,
                      marginHorizontal: -8,
                      borderRadius: 14,
                      backgroundColor: active ? c.fill : 'transparent',
                    }}
                  >
                    <WalletBadge wallet={w.wallet} size={28} />
                    <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <T size={14} medium lines={1}>
                          {w.label}
                        </T>
                        {active && (
                          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c[w.wallet] }} />
                        )}
                      </View>
                      <T size={11.5} soft lines={1}>
                        {subText}
                      </T>
                    </View>
                    <View style={{ alignItems: 'flex-end', flexShrink: 0, maxWidth: '42%' }}>
                      {hidden ? (
                        <T size={15.5} medium>
                          ৳•••
                        </T>
                      ) : (
                        <Money paisa={w.amount} size={15.5} fit />
                      )}
                    </View>
                  </Tap>
                );
              })}
            </View>
            {walletCards.length > 3 && (
              <Tap
                label={showAllAccounts ? str.showFewerAccounts : str.showMoreAccounts(walletCards.length - 3)}
                onPress={() => {
                  animateLayout();
                  setShowAllAccounts((prev) => !prev);
                }}
                style={{ minHeight: 36, justifyContent: 'center', paddingTop: 4 }}
              >
                <T size={12.5} soft center>
                  {showAllAccounts ? str.showFewerAccounts : str.showMoreAccounts(walletCards.length - 3)}
                </T>
              </Tap>
            )}
            {unlinkedEntries.length > 0 && (
              <Tap
                label="Assign unlinked account entry"
                onPress={() => open({ sheet: 'entry', id: unlinkedEntries[0].id })}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  minHeight: 36,
                  marginTop: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 12,
                  backgroundColor: c.warningSoft,
                }}
              >
                <Icon name="tocheck" size={14} color={c.warning} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={12} color={c.warning} lines={1}>
                    {unlinkedEntries.length === 1 ? str.unlinkedOne : str.unlinkedMany(unlinkedEntries.length)}
                  </T>
                </View>
                <Icon name="next" size={13} color={c.warning} />
              </Tap>
            )}
          </>
        )}
      </Panel>

      {/* Quiet Pabo / Dibo summary chip (hidden completely when no open loans) */}
      {loanSummary.openCount > 0 && (
        <Tap
          label="Open Pabo and Dibo tracker"
          onPress={() => open({ sheet: 'loans' })}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            minHeight: 48,
            paddingHorizontal: 12,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: c.edge,
            backgroundColor: c.panel,
          }}
        >
          <Tile size={28} tone={iconTone('loan', c.dark)}>
            <Icon name="loan" size={15} color={iconTone('loan', c.dark).fg} />
          </Tile>
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            {loanSummary.paboTotal > 0 && (
              <T size={13.5} medium color={c.positive}>
                {hidden ? 'Pabo ৳•••' : `Pabo ${money(loanSummary.paboTotal)}`}
              </T>
            )}
            {loanSummary.diboTotal > 0 && (
              <T size={13.5} medium color={c.negative}>
                {hidden ? 'Dibo ৳•••' : `Dibo ${money(loanSummary.diboTotal)}`}
              </T>
            )}
          </View>
          {loanSummary.overdueCount > 0 && (
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.warning }} />
          )}
          <Icon name="next" size={15} color={c.soft} />
        </Tap>
      )}

      {/* Single priority banner (Apple minimalism — never stacks multiple banners above the chart) */}
      {(() => {
        const queue: {
          key: string;
          tone: 'warning' | 'info';
          icon: 'smsoff' | 'tocheck' | 'shield' | 'chat';
          title: string;
          text: string;
          action: string;
          onPress: () => void;
          onDismiss?: () => void;
        }[] = [];
        if (canRead && !allowed) {
          queue.push({ key: 'sms', tone: 'warning', icon: 'smsoff', title: str.smsOff, text: str.smsOffDesc, action: str.turnOn, onPress: hisab.allow });
        }
        if (canRead && notifAllowed && !notifConnected) {
          queue.push({ key: 'paused', tone: 'warning', icon: 'tocheck', title: str.alertsPaused, text: str.alertsPausedDesc, action: str.reconnect, onPress: hisab.reconnectNotifications });
        }
        if (toCheck.length > 0) {
          queue.push({
            key: 'check',
            tone: 'warning',
            icon: 'tocheck',
            title: toCheck.length === 1 ? str.checkOne : str.checkMany(toCheck.length),
            text: str.checkDesc,
            action: str.check,
            onPress: () => open({ sheet: 'check' }),
          });
        }
        if (canRead && !accessEnabled && !accessBannerDismissed) {
          queue.push({
            key: 'access',
            tone: 'info',
            icon: 'shield',
            title: str.autoReadReceipts,
            text: str.autoReadReceiptsDesc,
            action: str.enable,
            onPress: () => open({ sheet: 'consent' }),
            onDismiss: hisab.dismissAccessBanner,
          });
        }
        if (canRead && !notifAllowed && !notifBannerDismissed) {
          queue.push({
            key: 'notif',
            tone: 'info',
            icon: 'chat',
            title: str.catchApps,
            text: str.catchAppsDesc,
            action: str.enable,
            onPress: hisab.openNotifSettings,
            onDismiss: hisab.dismissNotifBanner,
          });
        }
        const top = queue[0];
        if (!top) return null;
        return (
          <Banner
            tone={top.tone}
            icon={top.icon}
            title={top.title}
            text={top.text}
            action={top.action}
            badge={queue.length > 1 ? `1/${queue.length}` : undefined}
            onPress={top.onPress}
            onDismiss={top.onDismiss}
          />
        );
      })()}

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
          <View style={{ height: 1, backgroundColor: c.hair, marginTop: -2 }} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <T size={12} soft lines={1}>
                {str.inLabel}
              </T>
              <Money paisa={t.in} size={16} sign={t.in > 0 ? '+' : ''} color={t.in > 0 ? c.positive : undefined} fit />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <T size={12} soft lines={1}>
                {str.outLabel}
              </T>
              <Money paisa={t.out} size={16} sign={t.out > 0 ? '-' : ''} color={t.out > 0 ? c.negative : undefined} fit />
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
                hitSlop={8}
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
                  <View style={{ height: 4, width: `${Math.max(8, Math.round(cat.part * 100))}%`, borderRadius: 2, backgroundColor: tone.fg }} />
                </View>
                <View style={{ alignItems: 'flex-end', flexShrink: 0, maxWidth: '40%' }}>
                  <Money paisa={cat.total} size={14.5} color={c.negative} fit />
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
      {items.length > 0 && (
        <View style={{ paddingHorizontal: 8, paddingTop: 4, marginBottom: -8 }}>
          <T size={15} medium>
            {str.recentTransactions}
          </T>
        </View>
      )}
    </View>
  );

  const footer =
    query.trim() === '' && (remainingCount > 0 || visibleCount > HOME_PAGE) ? (
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, paddingTop: 14 }}>
        {remainingCount > 0 && (
          <Tap
            label={str.showMoreEntries(Math.min(HOME_STEP, remainingCount))}
            onPress={() => setVisibleCount((prev) => prev + HOME_STEP)}
            style={{
              minHeight: 40,
              justifyContent: 'center',
              paddingHorizontal: 18,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: c.edge,
              backgroundColor: c.panel,
            }}
          >
            <T size={13.5} medium>
              {str.showMoreEntries(remainingCount)}
            </T>
          </Tap>
        )}
        {visibleCount > HOME_PAGE && (
          <Tap
            label={str.showFewerEntries}
            onPress={() => setVisibleCount(HOME_PAGE)}
            style={{
              minHeight: 40,
              justifyContent: 'center',
              paddingHorizontal: 16,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: c.edge,
              backgroundColor: c.panel,
            }}
          >
            <T size={13.5} soft>
              {str.showFewerEntries}
            </T>
          </Tap>
        )}
      </View>
    ) : null;

  return (
    <EntryList
      header={header}
      footer={footer}
      items={items}
      customCategories={customCategories}
      classifier={classifier}
      loanTags={loanTags}
      extraBottomPad={hisab.promptPosition === 'bottom' && promptQueue.length > 0 ? 96 : 0}
      refreshing={refreshing}
      onRefresh={pullRefresh}
      onEntry={(e) => open({ sheet: 'entry', id: e.id })}
    />
  );
});
