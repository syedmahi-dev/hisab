import { useMemo } from 'react';
import { View } from 'react-native';
import { barsFor, Chart } from '../chart';
import { clock, dayTitle, monthKey } from '../format';
import { Icon } from '../icons';
import { byCategory, byDay, EntryList, firstMonth, totals } from '../lists';
import { useColors, WALLET_NAMES, WALLETS } from '../theme';
import { Banner, Logo, Money, MonthBar, Panel, Pill, T, Tap, Tile, useLayout, WalletMark } from '../ui';
import type { ScreenProps } from '../useHisab';
import { EmptyMonth, NoMessages } from './Start';

export function Home({ hisab, month, setMonth, open, onOpenCategory }: ScreenProps) {
  const c = useColors();
  const { tablet } = useLayout();
  const { entries, balances, toCheck, canRead, allowed, customCategories, classifier } = hisab;
  const shown = useMemo(() => entries.filter((e) => month === null || monthKey(e.time) === month), [entries, month]);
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

  const header = (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <Logo size={26} />
          <T size={18} medium>
            Hisab
          </T>
        </View>
        <Tap label="Contact developer" onPress={() => open({ sheet: 'contact' })}>
          <Panel style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="user" size={20} color={c.ink} />
          </Panel>
        </Tap>
      </View>

      <View style={{ gap: 5, paddingHorizontal: 4, paddingBottom: 6 }}>
        <T size={14} soft>
          Total money
        </T>
        <Money paisa={total} size={48} />
        <Pill>{latest ? `From your latest SMS, ${day === 'Today' ? clock(latest) : day}` : 'No balance found in your SMS yet'}</Pill>
      </View>

      {wallets.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: !tablet && wallets.length >= 4 ? 'wrap' : 'nowrap', gap: 8 }}>
          {wallets.map((w) => (
            <Panel
              key={w.wallet}
              style={{
                flex: !tablet && wallets.length >= 4 ? undefined : 1,
                flexBasis: !tablet && wallets.length >= 4 ? '46%' : undefined,
                flexGrow: 1,
                minWidth: 0,
                gap: 3,
                padding: 12,
                borderRadius: 22,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <WalletMark wallet={w.wallet} />
                <T size={12.5} soft lines={1}>
                  {WALLET_NAMES[w.wallet]}
                </T>
              </View>
              <Money paisa={w.amount} size={tablet ? 18 : 16} fit />
            </Panel>
          ))}
        </View>
      )}

      {canRead && !allowed && (
        <Banner icon="smsoff" title="SMS access is off" text="New messages are not added." action="Turn on" onPress={hisab.allow} />
      )}
      {canRead && !hisab.notifAllowed && (
        <Banner
          icon="chat"
          title="Catch bKash App payments"
          text="Turn on notification access for in-app QR & Send Money."
          action="Turn on"
          onPress={hisab.openNotifSettings}
        />
      )}
      {toCheck.length > 0 && (
        <Banner
          icon="tocheck"
          title={toCheck.length === 1 ? '1 message to check' : `${toCheck.length} messages to check`}
          text="Not counted yet."
          action="Check"
          onPress={() => open({ sheet: 'check' })}
        />
      )}

      {nothing && canRead && allowed ? (
        <NoMessages onRetry={hisab.check} onAdd={() => open({ sheet: 'add' })} />
      ) : (
        <Panel style={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 12, gap: 8 }}>
          <MonthBar
            month={month}
            first={firstMonth(entries)}
            last={monthKey(Date.now())}
            onChange={setMonth}
            onOpen={() => open({ sheet: 'months' })}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['in', 'out'] as const).map((direction) => (
              <View key={direction} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icon name={direction} size={20} color={c.soft} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={12.5} soft lines={1}>
                    {direction === 'in' ? 'Money in' : 'Money out'}
                  </T>
                  <Money paisa={t[direction]} size={17} fit />
                </View>
              </View>
            ))}
          </View>
          <Chart bars={bars} show="both" height={tablet ? 112 : 88} />
        </Panel>
      )}
      {topCategories.length > 0 && (
        <Panel style={{ padding: 12, paddingTop: 10, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }}>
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
            return (
              <Tap
                key={cat.key}
                label={`${cat.title}, ${cat.percent} percent`}
                onPress={() => onOpenCategory?.(catId)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 4, paddingVertical: 4 }}
              >
                <Tile size={36}>
                  <Icon name={cat.icon ?? 'shop'} size={19} color={c.ink} />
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
