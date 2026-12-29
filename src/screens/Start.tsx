import { Linking, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { monthName, monthKey } from '../format';
import { Icon } from '../icons';
import { useColors } from '../theme';
import { Button, Logo, Money, Panel, Step, T, Tile, useLayout } from '../ui';

export function Welcome({ canRead, onAllow, onSkip }: { canRead: boolean; onAllow: () => void; onSkip: () => void }) {
  const c = useColors();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { tablet, narrowMax } = useLayout();
  return (
    <ScrollView
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: tablet ? 'center' : 'space-between',
        alignItems: 'center',
        paddingTop: top + 22,
        paddingBottom: bottom + 18,
        paddingLeft: Math.max(20, left + 16),
        paddingRight: Math.max(20, right + 16),
      }}
    >
      <View style={{ width: '100%', maxWidth: tablet ? narrowMax : undefined, flexGrow: tablet ? 0 : 1, justifyContent: tablet ? 'center' : 'space-between', gap: tablet ? 40 : 28 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <Logo size={38} />
          <T size={23} medium>
            Hisab
          </T>
        </View>

        <View>
          <View
            style={{ width: '88%', gap: 3, padding: 14, paddingBottom: 28, borderRadius: 22, borderTopLeftRadius: 7, backgroundColor: c.bubble }}
          >
            <T size={12.5} soft>
              bKash, 5:12 pm
            </T>
            <T size={14.5}>Payment Tk 540.00 to SHWAPNO successful. TrxID DLT5EXAMPLE</T>
          </View>
          <Panel
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, marginTop: -16, marginLeft: 34, backgroundColor: c.solid }}
          >
            <Tile wallet="bkash">
              <Icon name="basket" color={c.ink} />
            </Tile>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T medium>Shwapno</T>
              <T size={12.5} soft>
                Today, 5:12 pm
              </T>
            </View>
            <Money paisa={54000} fit />
          </Panel>
        </View>

        <View style={{ gap: 12 }}>
          <T size={28} medium>
            See where your money goes
          </T>
          <T soft>
            {canRead
              ? 'Hisab turns your bKash, Nagad and Rocket messages into one clear list of money in and money out.'
              : 'Add entries by hand, or paste a wallet SMS. This phone does not let apps read messages.'}
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <Icon name="shield" size={19} color={c.soft} />
            <View style={{ flex: 1 }}>
              <T size={13.5} soft>
                No account and no internet access. Nothing leaves this phone.
              </T>
            </View>
          </View>
          {canRead ? <Button onPress={onAllow}>Allow SMS access</Button> : <Button onPress={onSkip}>Start</Button>}
          {canRead && (
            <Button quiet onPress={onSkip}>
              Use without SMS
            </Button>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

export function Blocked({ onRetry, onSkip }: { onRetry: () => void; onSkip: () => void }) {
  const c = useColors();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { tablet, narrowMax } = useLayout();
  return (
    <ScrollView
      contentContainerStyle={{
        flexGrow: tablet ? 1 : undefined,
        justifyContent: tablet ? 'center' : undefined,
        alignItems: 'center',
        paddingTop: top + 44,
        paddingBottom: bottom + 18,
        paddingLeft: Math.max(18, left + 14),
        paddingRight: Math.max(18, right + 14),
      }}
    >
      <View style={{ width: '100%', maxWidth: tablet ? narrowMax : undefined, gap: 14 }}>
        <Tile size={54}>
          <Icon name="smsoff" size={26} color={c.ink} />
        </Tile>
        <T size={27} medium>
          Android blocked SMS access
        </T>
        <T soft>Do these three steps once, then come back here.</T>
        <Panel>
          <Step n={1} title="Open the app settings" text="Use the button below." />
          <Step n={2} title="Tap the three dots at the top right" text="Choose Allow restricted settings. If it is not there, go to step 3." />
          <Step n={3} title="Open Permissions, then SMS" text="Choose Allow." />
        </Panel>
        <Button onPress={() => Linking.openSettings()}>Open app settings</Button>
        <Button quiet onPress={onRetry}>
          Try again
        </Button>
        <Button quiet onPress={onSkip}>
          Use without SMS
        </Button>
      </View>
    </ScrollView>
  );
}

export function Reading({ done, total, oldest }: { done: number; total: number; oldest: number }) {
  const c = useColors();
  const { top, left, right } = useSafeAreaInsets();
  const { tablet, contentMax } = useLayout();
  const part = total ? Math.round((done / total) * 100) : 0;
  return (
    <View
      style={{
        flex: 1,
        justifyContent: tablet ? 'center' : 'flex-start',
        alignItems: 'center',
        paddingTop: tablet ? top + 16 : top + 56,
        paddingLeft: Math.max(14, left + 10),
        paddingRight: Math.max(14, right + 10),
      }}
    >
      <View style={{ width: '100%', maxWidth: tablet ? Math.min(contentMax, 560) : undefined, gap: 12 }}>
        <View style={{ paddingHorizontal: 4 }}>
          <T size={14} soft>
            Reading your messages
          </T>
          <T size={48} medium>
            {total}
          </T>
          <T size={14} soft>
            {oldest ? `wallet messages found, back to ${monthName(monthKey(oldest))}` : 'Looking for bKash, Nagad and Rocket'}
          </T>
        </View>
        <Panel style={{ padding: 14, gap: 9 }}>
          <View style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: c.empty }}>
            <View style={{ height: 8, borderRadius: 4, width: `${part}%`, backgroundColor: c.ink }} />
          </View>
          <T size={12.5} soft>
            {`${done} of ${total} saved`}
          </T>
        </Panel>
        <Panel style={{ padding: 7 }}>
          {[68, 48, 70, 54, 62].map((width) => (
            <View key={width} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}>
              <Tile />
              <View style={{ flex: 1, gap: 8 }}>
                <View style={{ height: 11, width: `${width}%`, borderRadius: 6, backgroundColor: c.empty }} />
                <View style={{ height: 8, width: `${width - 24}%`, borderRadius: 4, backgroundColor: c.empty }} />
              </View>
            </View>
          ))}
        </Panel>
      </View>
    </View>
  );
}

// Shown when SMS access is on but the phone has no wallet messages.
export function NoMessages({ onRetry, onAdd }: { onRetry: () => void; onAdd: () => void }) {
  const brand = Platform.OS === 'android' ? `${Platform.constants.Manufacturer} ${Platform.constants.Brand}` : '';
  const xiaomi = /xiaomi|redmi|poco/i.test(brand);
  return (
    <Panel style={{ padding: 8, paddingBottom: 14, gap: 4 }}>
      <View style={{ padding: 10, gap: 4 }}>
        <T size={20} medium>
          No receipts found
        </T>
        <T soft>There are no messages from bKash, Nagad or Rocket on this phone.</T>
      </View>
      <Step n={1} title="Check your SIM" text="Is it the number you use for them?" />
      {xiaomi && <Step n={2} title="Turn on Service SMS" text="Open the app settings, then Other permissions." />}
      <View style={{ gap: 8, paddingHorizontal: 8, paddingTop: 6 }}>
        <Button onPress={onRetry}>Check again</Button>
        {xiaomi && (
          <Button quiet onPress={() => Linking.openSettings()}>
            Open app settings
          </Button>
        )}
        <Button quiet icon="plus" onPress={onAdd}>
          Add by hand
        </Button>
      </View>
    </Panel>
  );
}

// Shown when the chosen month has nothing. It points to the nearest month that has entries.
export function EmptyMonth({ month, months, onGo }: { month: number | null; months: number[]; onGo: (month: number) => void }) {
  const near = month === null ? undefined : [...months].sort((a, b) => Math.abs(a - month) - Math.abs(b - month))[0];
  return (
    <Panel style={{ padding: 16, gap: 10, marginTop: 8 }}>
      <T medium>{month === null ? 'No entries yet' : `No entries in ${monthName(month)}`}</T>
      {near === undefined || near === month ? (
        <T soft>Entries will show here.</T>
      ) : (
        <Button onPress={() => onGo(near)}>{`Go to ${monthName(near)}`}</Button>
      )}
    </Panel>
  );
}
