import { memo, useEffect, useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { barsFor, Chart } from '../chart';
import { money, monthKey, times } from '../format';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { byCategory, byDay, byName, EntryList, firstMonth, matchesQuery, totals } from '../lists';
import type { Direction, Kind } from '../parser';
import { useColors } from '../theme';
import { animateLayout, Money, MonthBar, Panel, Pill, T, Tap, useLayout } from '../ui';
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

export const MoneyList = memo(function MoneyList({
  direction,
  hisab,
  month,
  setMonth,
  open,
  focusCategory,
  onClearFocus,
}: ScreenProps & { direction: Direction; focusCategory?: string | null; onClearFocus?: () => void }) {
  const c = useColors();
  const str = useT();
  const { tablet } = useLayout();
  const [filter, setFilter] = useState<Filter>('all');
  const [group, setGroup] = useState<GroupMode>(direction === 'out' ? 'category' : 'name');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');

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
    () =>
      mine.filter(
        (e) =>
          (month === null || monthKey(e.time) === month) &&
          (filter === 'all' || e.kind === filter) &&
          (!query.trim() || matchesQuery(e, query)),
      ),
    [mine, month, filter, query],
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
  const everything = direction === 'in' ? str.moneyIn : str.moneyOut;

  const onFilter = (next: Filter) => {
    animateLayout();
    setFilter(next);
  };

  const onGroup = (next: GroupMode) => {
    animateLayout();
    setGroup(next);
  };

  const toggleSearch = () => {
    animateLayout();
    if (searching) setQuery('');
    setSearching((prev) => !prev);
  };

  const header = (
    <View style={{ gap: 8, paddingBottom: group !== 'day' ? 8 : 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <MonthBar
            month={month}
            first={firstMonth(hisab.entries)}
            last={monthKey(Date.now())}
            onChange={setMonth}
            onOpen={() => open({ sheet: 'months' })}
          />
        </View>
        <Tap label={searching ? 'Close search' : 'Search entries'} onPress={toggleSearch}>
          <Panel
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              borderColor: searching ? c.ink : c.edge,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={searching ? 'close' : 'search'} size={17} color={c.ink} />
          </Panel>
        </Tap>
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
      <View style={{ gap: 5, paddingHorizontal: 4, paddingBottom: 6 }}>
        <T size={14} soft>
          {filter === 'all' ? everything : (FILTERS[direction].find(([id]) => id === filter)?.[1] ?? everything)}
        </T>
        <Money
          paisa={t[direction]}
          size={48}
          sign={t[direction] > 0 ? (direction === 'in' ? '+ ' : '- ') : ''}
          color={t[direction] > 0 ? (direction === 'in' ? c.positive : c.negative) : undefined}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pill>{times(t.count)}</Pill>
          {t.fees > 0 && <Pill>{`${money(t.fees)} fees`}</Pill>}
        </View>
      </View>
      <Panel style={{ padding: 14 }}>
        <Chart bars={bars} show={direction} height={tablet ? 80 : 54} />
      </Panel>
      {/* Clean segmented group control */}
      <View
        style={{
          flexDirection: 'row',
          padding: 4,
          borderRadius: 16,
          backgroundColor: c.fill,
          gap: 4,
        }}
      >
        {GROUPS[direction].map(([id, name]) => {
          const on = id === group;
          return (
            <Tap
              key={id}
              label={name}
              selected={on}
              onPress={() => onGroup(id)}
              style={{
                flex: 1,
                minHeight: 38,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 8,
                borderRadius: 12,
                borderWidth: on ? 1 : 0,
                borderColor: c.edge,
                backgroundColor: on ? c.panel : 'transparent',
              }}
            >
              <T size={13} medium={on} color={on ? c.ink : c.soft} lines={1}>
                {name}
              </T>
            </Tap>
          );
        })}
      </View>
      {/* Single horizontal scrollable filter strip */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
        {FILTERS[direction].map(([id, name]) => {
          const on = id === filter;
          const activeColor = direction === 'in' ? c.positive : c.negative;
          return (
            <Tap
              key={id}
              label={name}
              selected={on}
              onPress={() => onFilter(id)}
              style={{
                minHeight: 34,
                justifyContent: 'center',
                paddingHorizontal: 14,
                borderRadius: 99,
                borderWidth: 1,
                borderColor: on ? (id === 'all' ? c.button : activeColor) : c.edge,
                backgroundColor: on ? (id === 'all' ? c.button : direction === 'in' ? c.positiveSoft : c.negativeSoft) : c.panel,
              }}
            >
              <T size={13} medium={on} color={on ? (id === 'all' ? c.onButton : activeColor) : c.soft}>
                {name}
              </T>
            </Tap>
          );
        })}
      </ScrollView>
      {items.length === 0 && query.trim() !== '' && (
        <Panel style={{ padding: 16, marginTop: 8 }}>
          <T soft>{str.noMatch(query.trim())}</T>
        </Panel>
      )}
      {items.length === 0 && query.trim() === '' && filter === 'all' && <EmptyMonth month={month} months={months} onGo={setMonth} />}
      {items.length === 0 && query.trim() === '' && filter !== 'all' && (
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
      refreshing={hisab.refreshing}
      onRefresh={hisab.pullRefresh}
      onEntry={(e) => open({ sheet: 'entry', id: e.id })}
    />
  );
});
