import { memo, type ReactElement, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, FlatList, Platform, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clock, dayKey, dayTitle, money, monthKey, plain, readable, shortDay, times } from './format';
import type { Classifier } from './classifier';
import { type CustomCategory, Icon, iconFor, type IconName, resolveCategory } from './icons';
import type { Entry } from './parser';
import { iconTone, type Shares, useColors, WALLET_NAMES, WALLETS } from './theme';
import { Money, T, Tap, Tile, useLayout, WalletMark } from './ui';

// Returned money and cash that was already counted as a cash out are not in any total.
export const counts = (e: Entry) => e.counted && e.returnedAt === null;
export const noShares = (): Shares => ({ bkash: 0, nagad: 0, rocket: 0, bank: 0, cash: 0 });
export const firstMonth = (entries: Entry[]) => monthKey(entries.length ? entries[entries.length - 1].time : Date.now());

export function matchesQuery(e: Entry, raw: string): boolean {
  const q = raw.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    e.name,
    e.rawName,
    e.note,
    e.trxId,
    e.sms,
    e.bankName ?? '',
    plain(e.amount),
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(q);
}

export function totals(entries: Entry[]) {
  const t = { in: 0, out: 0, fees: 0, count: 0, shares: noShares() };
  for (const e of entries) {
    if (!counts(e)) continue;
    t[e.direction] += e.amount;
    t.fees += e.fee;
    t.count += 1;
    t.shares[e.wallet] += e.amount;
  }
  return t;
}

export type Item =
  | { type: 'day'; key: string; time: number; in: number; out: number }
  | { type: 'entry'; key: string; entry: Entry; first: boolean; last: boolean }
  | {
      type: 'group';
      key: string;
      title: string;
      icon?: IconName;
      entries: Entry[];
      total: number;
      percent: number;
      shares: Shares;
      part: number;
      meta?: string;
      showEntryName?: boolean;
      first: boolean;
      last: boolean;
    };

// Entries under their day.
export function byDay(entries: Entry[]): Item[] {
  const items: Item[] = [];
  let i = 0;
  while (i < entries.length) {
    const day = dayKey(entries[i].time);
    let end = i;
    while (end < entries.length && dayKey(entries[end].time) === day) end += 1;
    const list = entries.slice(i, end);
    const t = totals(list);
    items.push({ type: 'day', key: `d${day}`, time: list[0].time, in: t.in, out: t.out });
    list.forEach((entry, n) => {
      items.push({ type: 'entry', key: entry.id, entry, first: n === 0, last: n === list.length - 1 });
    });
    i = end;
  }
  return items;
}

// One row for each phone number or service, biggest total first.
export function byName(entries: Entry[], custom: CustomCategory[] = [], classifier?: Classifier): Item[] {
  const groups = new Map<string, Entry[]>();
  for (const e of entries) {
    const key = e.name.toLowerCase();
    const group = groups.get(key);
    if (group) group.push(e);
    else groups.set(key, [e]);
  }
  const grand = totals(entries);
  const grandTotal = grand.in + grand.out;
  const list = [...groups]
    .map(([key, all]) => ({ key, all, t: totals(all) }))
    .sort((a, b) => b.t.in + b.t.out - (a.t.in + a.t.out));
  const most = list.length ? Math.max(1, list[0].t.in + list[0].t.out) : 1;
  return list.map(
    ({ key, all, t }, n): Item => {
      const total = t.in + t.out;
      const percent = grandTotal > 0 ? Math.round((total / grandTotal) * 100) : 0;
      const firstNote = all.find((e) => e.note.trim() !== '')?.note.trim() ?? '';
      const context = firstNote || (all[0].direction === 'out' ? resolveCategory(all[0], custom, classifier).name : '');
      const meta = context
        ? percent > 0
          ? `${context} · ${percent}%`
          : `${context} · ${times(all.length)}`
        : percent > 0
          ? `${percent}% · ${times(all.length)}`
          : times(all.length);
      return {
        type: 'group',
        key: `g${key}`,
        title: titleOf(all[0]),
        entries: all,
        total,
        percent,
        meta,
        shares: t.shares,
        part: total / most,
        showEntryName: false,
        first: n === 0,
        last: n === list.length - 1,
      };
    },
  );
}

// One row for each spending category, biggest total first.
// Manual cash entries marked "from a cash out" are shown under their real category and
// subtracted from the "Cash out" bucket so the total spending stays exact.
export function byCategory(entries: Entry[], custom: CustomCategory[] = [], classifier?: Classifier): Item[] {
  const groups = new Map<
    string,
    { cat: ReturnType<typeof resolveCategory>; all: Entry[]; total: number; shares: Shares }
  >();
  let allocatedCash = 0;

  for (const e of entries) {
    const isAllocatedCash = !e.counted && e.returnedAt === null && e.wallet === 'cash' && e.direction === 'out';
    const isCounted = counts(e);
    const cat = resolveCategory(e, custom, classifier);
    let group = groups.get(cat.id);
    if (!group) {
      group = { cat, all: [], total: 0, shares: noShares() };
      groups.set(cat.id, group);
    }
    group.all.push(e);
    if (isCounted || isAllocatedCash) {
      group.total += e.amount;
      group.shares[e.wallet] += e.amount;
      if (isAllocatedCash) allocatedCash += e.amount;
    }
  }

  const rows = [...groups.values()]
    .map((g) => {
      if (g.cat.id === 'cashout' && allocatedCash > 0) {
        const rawTotal = g.total;
        const effectiveTotal = Math.max(0, rawTotal - allocatedCash);
        const ratio = rawTotal > 0 ? effectiveTotal / rawTotal : 0;
        const shares = noShares();
        for (const w of WALLETS) shares[w] = g.shares[w] * ratio;
        return {
          ...g,
          total: effectiveTotal,
          shares,
          untrackedCash: effectiveTotal > 0,
          hideWhenEmpty: effectiveTotal === 0,
        };
      }
      return { ...g, untrackedCash: false, hideWhenEmpty: false };
    })
    .filter((g) => !g.hideWhenEmpty)
    .sort((a, b) => b.total - a.total);

  const grandTotal = rows.reduce((sum, g) => sum + g.total, 0);
  const most = rows.length ? Math.max(1, rows[0].total) : 1;

  return rows.map(
    (g, n): Item => {
      const percent = grandTotal > 0 ? Math.round((g.total / grandTotal) * 100) : 0;
      const meta = g.untrackedCash
        ? `${percent}% · untracked`
        : percent === 0 && g.total === 0
          ? times(g.all.length)
          : `${percent}% · ${times(g.all.length)}`;
      return {
        type: 'group',
        key: `c${g.cat.id}`,
        title: g.cat.name,
        icon: g.cat.icon,
        entries: g.all,
        total: g.total,
        percent,
        shares: g.shares,
        part: g.total / most,
        meta,
        showEntryName: true,
        first: n === 0,
        last: n === rows.length - 1,
      };
    },
  );
}

export function titleOf(e: Entry) {
  const name = readable(e.name);
  return (e.kind === 'cashout' || e.kind === 'cashin') && /\d/.test(name) ? `Agent ${name}` : name;
}

export function EntryTile({
  entry,
  size = 40,
  custom = [],
  classifier,
}: {
  entry: Entry;
  size?: number;
  custom?: CustomCategory[];
  classifier?: Classifier;
}) {
  const c = useColors();
  const isNumber = (entry.kind === 'sent' || entry.kind === 'received') && !entry.category && /\d\d$/.test(entry.name);
  const iconName = iconFor(entry, custom, classifier);
  const tone = iconTone(iconName, c.dark);
  return (
    <Tile tone={isNumber ? undefined : tone} size={size}>
      {isNumber ? (
        <T size={Math.round(size * 0.35)} medium>
          {entry.name.slice(-2)}
        </T>
      ) : (
        <Icon name={iconName} size={Math.round(size * 0.54)} color={tone.fg} />
      )}
    </Tile>
  );
}

const EntryRow = memo(function EntryRow({
  entry,
  inGroup,
  showName,
  custom,
  classifier,
  loanTag,
  onPress,
}: {
  entry: Entry;
  inGroup?: boolean;
  showName?: boolean;
  custom?: CustomCategory[];
  classifier?: Classifier;
  loanTag?: string;
  onPress: () => void;
}) {
  const c = useColors();
  const back = entry.returnedAt !== null;
  const when = inGroup ? `${shortDay(entry.time)}, ${clock(entry.time)}` : clock(entry.time);
  const context = entry.note || (!inGroup && entry.direction === 'out' ? resolveCategory(entry, custom, classifier).name : '');
  const small = back
    ? `Came back on ${shortDay(entry.returnedAt ?? 0)}`
    : `${context ? `${context} · ` : ''}${WALLET_NAMES[entry.wallet]}, ${when}`;
  const isAllocatedCash = !entry.excluded && !entry.counted && entry.returnedAt === null && entry.wallet === 'cash' && entry.direction === 'out';
  const right = loanTag
    ? loanTag
    : entry.excluded
      ? 'Excluded'
      : isAllocatedCash
        ? 'From cash out'
        : !counts(entry)
          ? 'Not counted'
          : entry.fee
            ? `fee ${money(entry.fee)}`
            : entry.manual
              ? 'By hand'
              : '';
  return (
    <Tap
      label={`${titleOf(entry)}, ${entry.direction === 'in' ? 'received' : 'paid'} ${money(entry.amount)}, ${small}`}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: inGroup ? (showName ? 54 : 48) : 58,
        paddingVertical: 8,
        paddingLeft: inGroup ? 14 : 7,
        paddingRight: inGroup ? (showName ? 14 : 36) : 11,
        marginBottom: inGroup ? 4 : 0,
        borderRadius: inGroup ? 16 : 20,
        backgroundColor: inGroup ? c.fill : 'transparent',
      }}
    >
      {!inGroup && <EntryTile entry={entry} custom={custom} classifier={classifier} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        {(!inGroup || showName) && (
          <T medium lines={2}>
            {titleOf(entry)}
          </T>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {back ? <Icon name="cameback" size={14} color={c.info} /> : <WalletMark wallet={entry.wallet} />}
          <T size={12.5} soft lines={1}>
            {small}
          </T>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', flexShrink: 0, maxWidth: '46%' }}>
        <Money
          paisa={entry.amount}
          sign={entry.direction === 'in' ? '+ ' : '- '}
          color={back || entry.excluded ? undefined : entry.direction === 'in' ? c.positive : c.negative}
          strike={back}
          fit
        />
        {right !== '' && (
          <T size={12.5} soft lines={1}>
            {right}
          </T>
        )}
      </View>
    </Tap>
  );
});

const GroupRow = memo(function GroupRow({
  item,
  open,
  custom,
  classifier,
  onPress,
}: {
  item: Extract<Item, { type: 'group' }>;
  open: boolean;
  custom?: CustomCategory[];
  classifier?: Classifier;
  onPress: () => void;
}) {
  const c = useColors();
  const entry = item.entries[0];
  const spin = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(spin, { toValue: open ? 1 : 0, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [open, spin]);
  const tone = item.icon ? iconTone(item.icon, c.dark) : undefined;
  const barColor = tone ? tone.fg : entry.direction === 'in' ? c.positive : c.negative;
  const amountColor = item.icon ? undefined : entry.direction === 'in' ? c.positive : c.negative;
  const meta =
    item.meta ??
    (item.percent === 0 && item.total === 0
      ? times(item.entries.length)
      : `${item.percent}% · ${times(item.entries.length)}`);
  return (
    <Tap
      label={`${item.title}, ${money(item.total)}, ${meta}. ${open ? 'Close' : 'Open'}`}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, padding: 8, paddingLeft: 7 }}
    >
      {item.icon && tone ? (
        <Tile tone={tone}>
          <Icon name={item.icon} size={21} color={tone.fg} />
        </Tile>
      ) : (
        <EntryTile entry={entry} custom={custom} classifier={classifier} />
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <T medium lines={2}>
          {item.title}
        </T>
        <View style={{ height: 5, width: `${Math.max(8, Math.round(item.part * 100))}%`, borderRadius: 3, backgroundColor: barColor }} />
      </View>
      <View style={{ alignItems: 'flex-end', flexShrink: 0, maxWidth: '44%' }}>
        <Money paisa={item.total} color={amountColor} fit />
        <T size={12.5} soft lines={1}>
          {meta}
        </T>
      </View>
      <Animated.View style={{ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
        <Icon name="down" size={16} color={c.soft} />
      </Animated.View>
    </Tap>
  );
});

// Rows are separate list items, so long lists stay fast. Together they look like one glass panel.
const Slice = memo(function Slice({ first, last, children }: { first: boolean; last: boolean; children: ReactNode }) {
  const c = useColors();
  return (
    <View
      style={{
        backgroundColor: c.panel,
        borderColor: c.edge,
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderTopWidth: first ? 1 : 0,
        borderBottomWidth: last ? 1 : 0,
        borderTopLeftRadius: first ? 24 : 0,
        borderTopRightRadius: first ? 24 : 0,
        borderBottomLeftRadius: last ? 24 : 0,
        borderBottomRightRadius: last ? 24 : 0,
        paddingHorizontal: 4,
        paddingTop: first ? 4 : 0,
        paddingBottom: last ? 4 : 0,
      }}
    >
      {children}
    </View>
  );
});

type EntryListProps = {
  header: ReactElement;
  footer?: ReactElement | null;
  items: Item[];
  customCategories?: CustomCategory[];
  classifier?: Classifier;
  loanTags?: Record<string, string>;
  extraBottomPad?: number;
  initialOpenKey?: string | null;
  refreshing?: boolean;
  onRefresh?: () => void;
  onEntry: (entry: Entry) => void;
};

export function EntryList({
  header,
  footer,
  items,
  customCategories,
  classifier,
  loanTags,
  extraBottomPad = 0,
  initialOpenKey,
  refreshing,
  onRefresh,
  onEntry,
}: EntryListProps) {
  const c = useColors();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { tablet, contentMax } = useLayout();
  const [open, setOpen] = useState<string | null>(initialOpenKey ?? null);
  useEffect(() => {
    if (initialOpenKey) setOpen(initialOpenKey);
  }, [initialOpenKey]);
  const wrap = useMemo(
    () => ({ width: '100%' as const, maxWidth: tablet ? contentMax : undefined, alignSelf: 'center' as const }),
    [tablet, contentMax],
  );
  const listHeader = useMemo(() => <View style={wrap}>{header}</View>, [wrap, header]);
  const listFooter = useMemo(() => (footer ? <View style={wrap}>{footer}</View> : undefined), [wrap, footer]);
  return (
    <FlatList
      data={items}
      extraData={open}
      keyExtractor={(item) => item.key}
      ListHeaderComponent={listHeader}
      ListFooterComponent={listFooter}
      initialNumToRender={12}
      maxToRenderPerBatch={10}
      windowSize={7}
      updateCellsBatchingPeriod={40}
      removeClippedSubviews={Platform.OS === 'android'}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={Boolean(refreshing)}
            onRefresh={onRefresh}
            tintColor={c.soft}
            colors={[c.ink]}
            progressBackgroundColor={c.panel}
          />
        ) : undefined
      }
      contentContainerStyle={{
        paddingLeft: Math.max(tablet ? 24 : 14, left + 10),
        paddingRight: Math.max(tablet ? 24 : 14, right + 10),
        paddingTop: top + (tablet ? 14 : 6),
        paddingBottom: bottom + 114 + extraBottomPad,
      }}
      renderItem={({ item }) => {
        if (item.type === 'day') {
          const sums = [item.in ? `in ${money(item.in)}` : '', item.out ? `out ${money(item.out)}` : ''];
          return (
            <View
              style={[wrap, { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingHorizontal: 8, paddingTop: 14, paddingBottom: 6 }]}
            >
              <T size={13} soft>
                {dayTitle(item.time)}
              </T>
              <T size={13} soft right>
                {sums.filter(Boolean).join(', ')}
              </T>
            </View>
          );
        }
        if (item.type === 'entry') {
          return (
            <View style={wrap}>
              <Slice first={item.first} last={item.last}>
                <EntryRow
                  entry={item.entry}
                  custom={customCategories}
                  classifier={classifier}
                  loanTag={loanTags?.[item.entry.id]}
                  onPress={() => onEntry(item.entry)}
                />
              </Slice>
            </View>
          );
        }
        const isOpen = open === item.key;
        return (
          <View style={wrap}>
            <Slice first={item.first} last={item.last}>
              <GroupRow
                item={item}
                open={isOpen}
                custom={customCategories}
                classifier={classifier}
                onPress={() => setOpen(isOpen ? null : item.key)}
              />
              {isOpen &&
                item.entries.map((e) => (
                  <EntryRow
                    key={e.id}
                    inGroup
                    showName={item.showEntryName}
                    custom={customCategories}
                    classifier={classifier}
                    loanTag={loanTags?.[e.id]}
                    entry={e}
                    onPress={() => onEntry(e)}
                  />
                ))}
            </Slice>
          </View>
        );
      }}
    />
  );
}
