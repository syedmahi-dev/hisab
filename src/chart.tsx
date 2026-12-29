import { useEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, PanResponder, useWindowDimensions, View } from 'react-native';
import { dayOfMonth, daysInMonth, money, monthKey, monthName, monthShort } from './format';
import { counts, firstMonth, noShares } from './lists';
import type { Direction, Entry } from './parser';
import { type Shares, useColors, WALLETS } from './theme';
import { T } from './ui';

export type Bar = { label: string; tick: string; in: Shares; out: Shares };

// One bar for each day of a month. For all time, one bar for each of the last 36 months.
export function barsFor(entries: Entry[], month: number | null): Bar[] {
  const now = monthKey(Date.now());
  const from = Math.max(firstMonth(entries), now - 35);
  const length = month === null ? Math.max(1, now - from + 1) : daysInMonth(month);
  const bars = Array.from({ length }, (_, i): Bar => {
    if (month !== null) {
      return { label: `${i + 1} ${monthName(month)}`, tick: i % 7 === 0 ? String(i + 1) : '', in: noShares(), out: noShares() };
    }
    const end = i === 0 || i === length - 1;
    return { label: monthName(from + i), tick: end ? monthShort(from + i) : '', in: noShares(), out: noShares() };
  });
  for (const e of entries) {
    const bar = bars[month === null ? monthKey(e.time) - from : dayOfMonth(e.time) - 1];
    if (bar && counts(e)) bar[e.direction][e.wallet] += e.amount;
  }
  return bars;
}

const sum = (s: Shares) => s.bkash + s.nagad + s.rocket + s.bank + s.cash;

function Stack({ parts, max, room, up }: { parts: Shares; max: number; room: number; up: boolean }) {
  const c = useColors();
  const total = sum(parts);
  if (!total) return null;
  return (
    <View
      style={{
        height: Math.max(4, (room * total) / max),
        borderRadius: 3,
        overflow: 'hidden',
        flexDirection: up ? 'column-reverse' : 'column',
      }}
    >
      {WALLETS.filter((w) => parts[w] > 0).map((w) => (
        <View key={w} style={{ flex: parts[w], backgroundColor: c[w] }} />
      ))}
    </View>
  );
}

// Bars go up for money in and down for money out. Slide a finger across to read one day.
export function Chart({ bars, show, height }: { bars: Bar[]; show: 'both' | Direction; height: number }) {
  const c = useColors();
  const { width: screenWidth } = useWindowDimensions();
  const [picked, setPicked] = useState<number | null>(null);
  const width = useRef(1);
  const length = useRef(bars.length);
  useEffect(() => {
    length.current = bars.length;
    setPicked(null);
  }, [bars]);

  const pick = (e: GestureResponderEvent) => {
    const place = Math.floor((e.nativeEvent.locationX / width.current) * length.current);
    setPicked(Math.min(length.current - 1, Math.max(0, place)));
  };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, move) => Math.abs(move.dx) > Math.abs(move.dy),
      onPanResponderGrant: pick,
      onPanResponderMove: pick,
      onPanResponderRelease: () => setPicked(null),
      onPanResponderTerminate: () => setPicked(null),
    }),
  ).current;

  const up = show !== 'out' || undefined;
  const down = show === 'both';
  const top = (bar: Bar) => (show === 'out' ? bar.out : bar.in);
  const max = Math.max(1, ...bars.map((b) => Math.max(sum(top(b)), down ? sum(b.out) : 0)));
  const room = down ? (height - 2) / 2 : height - 2;
  const bar = picked === null ? null : bars[picked];
  const gap = screenWidth < 380 && bars.length > 24 ? 2 : bars.length > 20 ? 3 : 6;
  const text = bar
    ? [
        show !== 'out' && sum(bar.in) ? `in ${money(sum(bar.in))}` : '',
        show !== 'in' && sum(bar.out) ? `out ${money(sum(bar.out))}` : '',
      ]
        .filter(Boolean)
        .join(', ') || 'nothing'
    : '';
  const allTimeTicks = bars.filter((b) => b.tick).length <= 2;

  return (
    <View accessible accessibilityLabel={`Chart with ${bars.length} bars`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 6 }}>
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <T size={12.5} soft lines={1}>
            {bar ? bar.label : 'Slide across to read each bar'}
          </T>
        </View>
        <View style={{ flexShrink: 0 }}>
          <T size={12.5} lines={1} right>
            {text}
          </T>
        </View>
      </View>
      <View
        {...pan.panHandlers}
        onLayout={(e) => {
          width.current = Math.max(1, e.nativeEvent.layout.width);
        }}
        style={{ height }}
      >
        <View pointerEvents="none" style={{ flex: 1, flexDirection: 'row', gap }}>
          {bars.map((b, i) => (
            <View key={b.label} style={{ flex: 1, opacity: picked === null || picked === i ? 1 : 0.3 }}>
              <View style={{ height: room, justifyContent: 'flex-end' }}>
                <Stack parts={top(b)} max={max} room={room} up={up ?? true} />
              </View>
              <View style={{ height: 2, borderRadius: 1, backgroundColor: c.empty }} />
              {down && (
                <View style={{ height: room }}>
                  <Stack parts={b.out} max={max} room={room} up={false} />
                </View>
              )}
            </View>
          ))}
        </View>
      </View>
      {allTimeTicks ? (
        <View style={{ flexDirection: 'row', justifyContent: bars.length > 1 ? 'space-between' : 'center', marginTop: 5 }}>
          {bars
            .filter((b) => b.tick)
            .map((b) => (
              <T key={b.label} size={11.5} soft>
                {b.tick}
              </T>
            ))}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap, marginTop: 5, minHeight: 16 }}>
          {bars.map((b) => (
            <View key={b.label} style={{ flex: 1, alignItems: 'center', overflow: 'visible' }}>
              {b.tick !== '' && (
                <View style={{ position: 'absolute', width: 28, alignItems: 'center' }}>
                  <T size={11.5} soft center lines={1}>
                    {b.tick}
                  </T>
                </View>
              )}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
