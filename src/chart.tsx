import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, PanResponder, useWindowDimensions, Vibration, View } from 'react-native';
import { dayOfMonth, daysInMonth, money, monthKey, monthName, monthShort } from './format';
import { counts, firstMonth, noShares } from './lists';
import type { Direction, Entry } from './parser';
import { type Shares, useColors } from './theme';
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

function DirectionalBar({ total, max, room, color }: { total: number; max: number; room: number; color: string }) {
  if (!total) return null;
  return (
    <View
      style={{
        height: Math.max(4, (room * total) / max),
        borderRadius: 3,
        backgroundColor: color,
      }}
    />
  );
}

// Green bars go up for money in; red bars go down for money out.
// Tap any bar to pin its value, or scrub horizontally with subtle haptic feedback.
export function Chart({ bars, show, height }: { bars: Bar[]; show: 'both' | Direction; height: number }) {
  const c = useColors();
  const { width: screenWidth } = useWindowDimensions();
  const [picked, setPicked] = useState<number | null>(null);
  const containerRef = useRef<ComponentRef<typeof View>>(null);
  const pageLeft = useRef(0);
  const width = useRef(1);
  const length = useRef(bars.length);
  const lastIdx = useRef<number | null>(null);
  const moved = useRef(false);

  useEffect(() => {
    length.current = bars.length;
    setPicked(null);
    lastIdx.current = null;
  }, [bars]);

  const measure = () => {
    containerRef.current?.measureInWindow((x, _y, w) => {
      if (w > 0) {
        pageLeft.current = x;
        width.current = w;
      }
    });
  };

  const indexFromPageX = (pageX: number) => {
    const rel = Math.max(0, Math.min(width.current - 1, pageX - pageLeft.current));
    const idx = Math.floor((rel / Math.max(1, width.current)) * length.current);
    return Math.min(length.current - 1, Math.max(0, idx));
  };

  const selectAt = (e: GestureResponderEvent, tickHaptic: boolean) => {
    const idx = indexFromPageX(e.nativeEvent.pageX);
    if (idx !== lastIdx.current) {
      lastIdx.current = idx;
      setPicked(idx);
      if (tickHaptic) {
        try {
          Vibration.vibrate(6);
        } catch {}
      }
    }
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, move) => Math.abs(move.dx) > 6 && Math.abs(move.dx) > Math.abs(move.dy) * 1.2,
      onPanResponderGrant: (e) => {
        moved.current = false;
        measure();
        const rel = e.nativeEvent.locationX;
        const idx = Math.min(length.current - 1, Math.max(0, Math.floor((rel / Math.max(1, width.current)) * length.current)));
        if (lastIdx.current === idx && !moved.current) {
          // Will toggle off cleanly on release if user simply tapped the same bar.
          lastIdx.current = -1;
          setPicked(idx);
        } else {
          lastIdx.current = idx;
          setPicked(idx);
          try {
            Vibration.vibrate(6);
          } catch {}
        }
      },
      onPanResponderMove: (e, move) => {
        if (Math.abs(move.dx) > 5) moved.current = true;
        selectAt(e, true);
      },
      onPanResponderRelease: () => {
        if (!moved.current && lastIdx.current === -1) {
          lastIdx.current = null;
          setPicked(null);
        }
      },
      onPanResponderTerminate: () => {
        moved.current = false;
      },
    }),
  ).current;

  const down = show === 'both';
  const topVal = (b: Bar) => (show === 'out' ? sum(b.out) : sum(b.in));
  const max = Math.max(1, ...bars.map((b) => Math.max(topVal(b), down ? sum(b.out) : 0)));
  const room = down ? (height - 2) / 2 : height - 2;
  const bar = picked === null ? null : bars[picked];
  const gap = screenWidth < 380 && bars.length > 24 ? 2 : bars.length > 20 ? 3 : 5;
  const allTimeTicks = bars.filter((b) => b.tick).length <= 2;

  return (
    <View accessible accessibilityLabel={`Chart with ${bars.length} bars`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 8, minHeight: 18 }}>
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <T size={12.5} soft={!bar} medium={Boolean(bar)} lines={1}>
            {bar ? bar.label : 'Tap or slide across bars'}
          </T>
        </View>
        {bar ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {show !== 'out' && sum(bar.in) > 0 && (
              <T size={12.5} medium color={c.positive} lines={1}>
                {`+${money(sum(bar.in))}`}
              </T>
            )}
            {show !== 'in' && sum(bar.out) > 0 && (
              <T size={12.5} medium color={c.negative} lines={1}>
                {`-${money(sum(bar.out))}`}
              </T>
            )}
            {(show === 'out' ? sum(bar.out) === 0 : show === 'in' ? sum(bar.in) === 0 : sum(bar.in) === 0 && sum(bar.out) === 0) && (
              <T size={12.5} soft lines={1}>
                No activity
              </T>
            )}
          </View>
        ) : null}
      </View>
      <View
        ref={containerRef}
        {...pan.panHandlers}
        onLayout={(e) => {
          width.current = Math.max(1, e.nativeEvent.layout.width);
          measure();
        }}
        style={{ height, paddingVertical: 2 }}
      >
        <View pointerEvents="none" style={{ flex: 1, flexDirection: 'row', gap }}>
          {bars.map((b, i) => {
            const active = picked === i;
            return (
              <View
                key={b.label}
                style={{
                  flex: 1,
                  borderRadius: 5,
                  backgroundColor: active ? c.fill : 'transparent',
                  opacity: picked === null || active ? 1 : 0.35,
                }}
              >
                <View style={{ height: room, justifyContent: 'flex-end' }}>
                  <DirectionalBar
                    total={topVal(b)}
                    max={max}
                    room={room}
                    color={show === 'out' ? c.negative : c.positive}
                  />
                </View>
                <View style={{ height: 2, borderRadius: 1, backgroundColor: c.empty }} />
                {down && (
                  <View style={{ height: room }}>
                    <DirectionalBar total={sum(b.out)} max={max} room={room} color={c.negative} />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </View>
      {allTimeTicks ? (
        <View style={{ flexDirection: 'row', justifyContent: bars.length > 1 ? 'space-between' : 'center', marginTop: 6 }}>
          {bars
            .filter((b) => b.tick)
            .map((b) => (
              <T key={b.label} size={11.5} soft>
                {b.tick}
              </T>
            ))}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap, marginTop: 6, minHeight: 16 }}>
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
