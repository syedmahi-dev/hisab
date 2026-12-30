import { useMemo } from 'react';
import { View } from 'react-native';
import { money, monthKey, monthName, times } from '../format';
import { firstMonth, totals } from '../lists';
import type { Entry } from '../parser';
import { useColors } from '../theme';
import { Money, Sheet, T, Tap } from '../ui';

type Props = { entries: Entry[]; month: number | null; onPick: (month: number | null) => void; onClose: () => void };

export function Months({ entries, month, onPick, onClose }: Props) {
  const c = useColors();
  const rows = useMemo(() => {
    const groups = new Map<number, Entry[]>();
    for (const e of entries) {
      const key = monthKey(e.time);
      const group = groups.get(key);
      if (group) group.push(e);
      else groups.set(key, [e]);
    }
    const all = { key: null as number | null, name: 'All time', small: `Since ${monthName(firstMonth(entries))}`, t: totals(entries) };
    return [
      all,
      ...[...groups].map(([key, list]) => {
        const t = totals(list);
        return { key: key as number | null, name: monthName(key), small: times(t.count), t };
      }),
    ];
  }, [entries]);

  return (
    <Sheet onClose={onClose}>
      <T size={19} medium>
        Choose a month
      </T>
      <View style={{ gap: 5 }}>
        {rows.map((row) => (
          <Tap
            key={String(row.key)}
            label={`${row.name}, in ${money(row.t.in)}, out ${money(row.t.out)}`}
            selected={row.key === month}
            onPress={() => onPick(row.key)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              minHeight: 52,
              paddingHorizontal: 14,
              paddingVertical: 6,
              borderRadius: 16,
              borderWidth: 1.5,
              borderColor: row.key === month ? c.ink : 'transparent',
              backgroundColor: c.fill,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <T medium>{row.name}</T>
              <T size={12.5} soft>
                {row.small}
              </T>
            </View>
            <View style={{ alignItems: 'flex-end', flexShrink: 0, maxWidth: '50%', gap: 1 }}>
              <Money
                paisa={row.t.in}
                size={13.5}
                sign={row.t.in > 0 ? '+ ' : ''}
                color={row.t.in > 0 ? c.positive : undefined}
                fit
              />
              <Money
                paisa={row.t.out}
                size={13.5}
                sign={row.t.out > 0 ? '- ' : ''}
                color={row.t.out > 0 ? c.negative : undefined}
                fit
              />
            </View>
          </Tap>
        ))}
      </View>
    </Sheet>
  );
}
