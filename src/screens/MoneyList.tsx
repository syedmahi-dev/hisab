import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { barsFor, Chart } from '../chart';
import { money, monthKey, times } from '../format';
import { byCategory, byDay, byName, EntryList, firstMonth, totals } from '../lists';
import type { Direction, Kind } from '../parser';
import { animateLayout, Chips, Money, MonthBar, Panel, Pill, T, useLayout } from '../ui';
import type { ScreenProps } from '../useHisab';
import { EmptyMonth } from './Start';

type Filter = 'all' | Kind;
type GroupMode = 'category' | 'name' | 'day';

const FILTERS: Record<Direction, readonly (readonly [Filter, string])[]> = {
  in: [
    ['all', 'All'],
    ['received', 'Received'],
    ['cashin', 'Cash in'],
    ['other', 'Other'],
  ],
  out: [
    ['all', 'All'],
    ['sent', 'Sent'],
    ['payment', 'Payments'],
    ['cashout', 'Cash out'],
  ],
};

const GROUPS: Record<Direction, readonly (readonly [GroupMode, string])[]> = {
  in: [
    ['name', 'People & sources'],
    ['day', 'By day'],
  ],
  out: [
    ['category', 'Categories'],
    ['name', 'Stores & people'],
    ['day', 'By day'],
  ],
};

export function MoneyList({
  direction,
  hisab,
  month,
  setMonth,
  open,
  focusCategory,
  onClearFocus,
}: ScreenProps & { direction: Direction; focusCategory?: string | null; onClearFocus?: () => void }) {
  const { tablet } = useLayout();
  const [filter, setFilter] = useState<Filter>('all');
  const [group, setGroup] = useState<GroupMode>(direction === 'out' ? 'category' : 'name');
  const [openKey, setOpenKey] = useState<string | null>(null);

  useEffect(() => {
    if (direction !== 'out' || focusCategory === undefined) return;
    if (focusCategory === null) {
      setFilter('all');
      setGroup('category');
      setOpenKey(null);
      onClearFocus?.();
    } else if (focusCategory) {
      setFilter('all');
      setGroup('category');
      setOpenKey(`c${focusCategory}`);
      onClearFocus?.();
    }
  }, [direction, focusCategory, onClearFocus]);

  const mine = useMemo(() => hisab.entries.filter((e) => e.direction === direction), [hisab.entries, direction]);
  const shown = useMemo(
    () => mine.filter((e) => (month === null || monthKey(e.time) === month) && (filter === 'all' || e.kind === filter)),
    [mine, month, filter],
  );
  const months = useMemo(() => [...new Set(mine.map((e) => monthKey(e.time)))], [mine]);
  const bars = useMemo(() => barsFor(shown, month), [shown, month]);
  const t = useMemo(() => totals(shown), [shown]);
  const items = useMemo(
    () =>
      group === 'category'
        ? byCategory(shown, hisab.customCategories, hisab.classifier)
        : group === 'name'
          ? byName(shown, hisab.customCategories, hisab.classifier)
          : byDay(shown),
    [group, shown, hisab.customCategories, hisab.classifier],
  );
  const everything = direction === 'in' ? 'Money in' : 'Money out';

  const onFilter = (next: Filter) => {
    animateLayout();
    setFilter(next);
    if (direction === 'out' && (next === 'payment' || next === 'sent') && group === 'category') {
      setGroup('name');
    }
  };

  const onGroup = (next: GroupMode) => {
    animateLayout();
    setGroup(next);
  };

  const header = (
    <View style={{ gap: 8, paddingBottom: group !== 'day' ? 8 : 0 }}>
      <View style={{ paddingLeft: 4 }}>
        <MonthBar
          month={month}
          first={firstMonth(hisab.entries)}
          last={monthKey(Date.now())}
          onChange={setMonth}
          onOpen={() => open({ sheet: 'months' })}
        />
      </View>
      <View style={{ gap: 5, paddingHorizontal: 4, paddingBottom: 6 }}>
        <T size={14} soft>
          {filter === 'all' ? everything : (FILTERS[direction].find(([id]) => id === filter)?.[1] ?? everything)}
        </T>
        <Money paisa={t[direction]} size={48} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pill>{times(t.count)}</Pill>
          {t.fees > 0 && <Pill>{`${money(t.fees)} fees`}</Pill>}
        </View>
      </View>
      <Panel style={{ padding: 14 }}>
        <Chart bars={bars} show={direction} height={tablet ? 80 : 54} />
      </Panel>
      <Chips options={FILTERS[direction]} value={filter} onChange={onFilter} />
      <Chips options={GROUPS[direction]} value={group} onChange={onGroup} />
      {items.length === 0 && filter === 'all' && <EmptyMonth month={month} months={months} onGo={setMonth} />}
      {items.length === 0 && filter !== 'all' && (
        <Panel style={{ padding: 16, marginTop: 8 }}>
          <T soft>Nothing here for this time.</T>
        </Panel>
      )}
    </View>
  );

  return (
    <EntryList
      header={header}
      items={items}
      customCategories={hisab.customCategories}
      classifier={hisab.classifier}
      initialOpenKey={openKey}
      onEntry={(e) => open({ sheet: 'entry', id: e.id })}
    />
  );
}
