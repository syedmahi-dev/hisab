import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Platform, ScrollView, TextInput, View } from 'react-native';
import type { StatusNotice } from '../components/StatusIsland';
import { clock, dayTitle, plain } from '../format';
import { type CustomCategory, Icon, OUT_CATEGORIES } from '../icons';
import { amountFrom, type AccountBalance, type Direction, type Entry, guessWallet, type Kind, KIND_NAMES, type Manual, readSms, type Wallet } from '../parser';
import { useColors, WALLET_NAMES } from '../theme';
import { Button, Chips, Fact, Panel, Sheet, T, Tap, Toggle } from '../ui';
import type { AddPrefill } from '../useHisab';

const KINDS: Record<Direction, readonly (readonly [Kind, string])[]> = {
  out: [
    ['payment', 'Payment'],
    ['sent', 'Sent'],
    ['cashout', 'Cash out'],
  ],
  in: [
    ['received', 'Received'],
    ['cashin', 'Cash in'],
    ['other', 'Other'],
  ],
};
const PLACES: readonly (readonly [Wallet, string])[] = [
  ['cash', WALLET_NAMES.cash],
  ['bkash', WALLET_NAMES.bkash],
  ['nagad', WALLET_NAMES.nagad],
  ['rocket', WALLET_NAMES.rocket],
  ['bank', WALLET_NAMES.bank],
];

// Android asks for the day first and then the time. A future time is not allowed.
function askTime(value: number, onPick: (time: number) => void) {
  DateTimePickerAndroid.open({
    value: new Date(value),
    mode: 'date',
    maximumDate: new Date(),
    onChange: (event, day) => {
      if (event.type !== 'set' || !day) return;
      DateTimePickerAndroid.open({
        value: day,
        mode: 'time',
        onChange: (event2, full) => onPick(Math.min(Date.now(), (event2.type === 'set' && full ? full : day).getTime())),
      });
    },
  });
}

type Props = {
  edit?: Manual | null;
  prefill?: AddPrefill | null;
  initialCategory?: string | null;
  customCategories: CustomCategory[];
  entries: Entry[];
  accounts?: AccountBalance[];
  accountLabels?: Record<string, string>;
  defaultAccounts?: Record<string, string>;
  onSave: (entry: Manual, category?: string | null) => void;
  onNotify?: (notice: Omit<StatusNotice, 'id'>) => void;
  onClose: () => void;
};

export function AddEntry({ edit, prefill, initialCategory, customCategories, entries, accounts = [], accountLabels = {}, defaultAccounts = {}, onSave, onNotify, onClose }: Props) {
  const c = useColors();
  const [direction, setDirection] = useState<Direction>(edit?.direction ?? prefill?.direction ?? 'out');
  const [kind, setKind] = useState<Kind>(edit?.kind ?? prefill?.kind ?? 'payment');
  const [amount, setAmount] = useState(edit ? plain(edit.amount) : '');
  const [name, setName] = useState(edit?.name ?? '');
  const [wallet, setWallet] = useState<Wallet>(edit?.wallet ?? prefill?.wallet ?? 'cash');
  const [accountKey, setAccountKey] = useState<string>(() => {
    if (edit?.accountKey) return edit.accountKey;
    const initW = edit?.wallet ?? prefill?.wallet ?? 'cash';
    if (initW === 'cash') return '';
    return defaultAccounts[initW] ?? '';
  });
  const [fee, setFee] = useState(edit?.fee ? plain(edit.fee) : '');
  const [note, setNote] = useState(edit?.note ?? '');
  const [time, setTime] = useState(edit?.time ?? prefill?.time ?? Date.now());
  const [sms, setSms] = useState(edit?.sms ?? '');
  const hasRecentCashOut = entries.some((e) => e.kind === 'cashout' && Date.now() - e.time < 14 * 86400000);
  const [fromCashOut, setFromCashOut] = useState(edit ? edit.counted === 0 : hasRecentCashOut);
  const [category, setCategory] = useState<string>(initialCategory ?? 'auto');
  const [error, setError] = useState('');

  // A cash out is already money out. Spending that same cash must not be counted again.
  const asksCashOut = wallet === 'cash' && direction === 'out' && kind !== 'cashout';
  const walletAccounts = wallet === 'cash' ? [] : accounts.filter((a) => a.wallet === wallet);
  const effectiveAccountKey =
    wallet === 'cash'
      ? null
      : walletAccounts.some((a) => a.key === accountKey)
        ? accountKey
        : walletAccounts.length === 1
          ? walletAccounts[0].key
          : walletAccounts.some((a) => a.key === defaultAccounts[wallet])
            ? defaultAccounts[wallet]
            : null;

  async function paste() {
    const text = (await Clipboard.getStringAsync()).trim();
    const read = readSms(text, Date.now());
    if (!read.amount || read.result === 'skip' || read.result === 'back') {
      const msg = 'Copy a bKash, Nagad, Rocket or bank receipt first, then tap Paste SMS.';
      setError(msg);
      onNotify?.({ kind: 'error', title: 'No valid receipt found', subtitle: 'Copy a wallet SMS first' });
      return;
    }
    if (read.trxId && entries.some((e) => e.trxId === read.trxId)) {
      const msg = 'This SMS is already in Hisab.';
      setError(msg);
      onNotify?.({ kind: 'warning', title: 'Already in Hisab', subtitle: read.trxId });
      return;
    }
    setError('');
    setDirection(read.direction);
    setKind(read.kind);
    setAmount(plain(read.amount));
    setName(read.name);
    setWallet(guessWallet(text));
    setFee(read.fee ? plain(read.fee) : '');
    setNote(read.note);
    setTime(read.time);
    setSms(text);
    onNotify?.({ kind: 'success', title: 'SMS filled', subtitle: read.name || KIND_NAMES[read.kind] });
  }

  function save() {
    const paisa = amountFrom(amount);
    const feePaisa = fee.trim() ? amountFrom(fee) : 0;
    if (!paisa) {
      setError('Enter an amount, for example 250 or 99.50.');
      return;
    }
    if (feePaisa === null) {
      setError('Enter the fee as a number, or leave it empty.');
      return;
    }
    onSave(
      {
        id: edit?.id ?? 0,
        direction,
        kind,
        name: name.trim() || KIND_NAMES[kind],
        wallet,
        amount: paisa,
        fee: feePaisa,
        time,
        note: note.trim(),
        sms,
        counted: asksCashOut && fromCashOut ? 0 : 1,
        accountKey: effectiveAccountKey,
      },
      direction === 'out' ? (category === 'auto' ? null : category) : undefined,
    );
  }

  const input = {
    placeholderTextColor: c.soft,
    selectionColor: c.soft,
    maxFontSizeMultiplier: 1.4,
    style: { flex: 1, minHeight: 44, padding: 0, textAlign: 'right' as const, color: c.ink, fontFamily: 'Geist_400Regular', fontSize: 15 },
  };

  return (
    <Sheet onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={19} medium>
            {edit ? 'Edit entry' : 'Add entry'}
          </T>
        </View>
        {!edit && (
          <View style={{ flexShrink: 0 }}>
            <Button small quiet icon="paste" onPress={paste}>
              Paste SMS
            </Button>
          </View>
        )}
      </View>

      <Chips
        options={[
          ['out', 'Money out'],
          ['in', 'Money in'],
        ]}
        value={direction}
        onChange={(next: Direction) => {
          setDirection(next);
          setKind(KINDS[next][0][0]);
        }}
      />

      <View style={{ paddingHorizontal: 4 }}>
        <T size={14} soft>
          Amount
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <T size={32} soft>
            ৳
          </T>
          <TextInput
            autoFocus={!edit}
            accessibilityLabel="Amount in taka"
            keyboardType="decimal-pad"
            maxFontSizeMultiplier={1.2}
            placeholder="0"
            placeholderTextColor={c.faint}
            selectionColor={c.soft}
            value={amount}
            onChangeText={(text) => {
              setAmount(text);
              setError('');
            }}
            style={{ flex: 1, minHeight: 58, padding: 0, color: c.ink, fontFamily: 'Geist_500Medium', fontSize: 44, letterSpacing: -2 }}
          />
        </View>
      </View>

      <Chips options={KINDS[direction]} value={kind} onChange={setKind} />
      {direction === 'out' && (
        <View style={{ gap: 6 }}>
          <T size={14} soft>
            Category
          </T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
            <Tap
              label="Auto"
              selected={category === 'auto'}
              onPress={() => setCategory('auto')}
              style={{
                minHeight: 36,
                justifyContent: 'center',
                paddingHorizontal: 12,
                borderRadius: 99,
                borderWidth: 1,
                borderColor: category === 'auto' ? c.button : c.edge,
                backgroundColor: category === 'auto' ? c.button : c.panel,
              }}
            >
              <T size={13} medium={category === 'auto'} color={category === 'auto' ? c.onButton : c.ink}>
                Auto
              </T>
            </Tap>
            {[...OUT_CATEGORIES, ...customCategories].map((cat) => {
              const on = category === cat.id;
              return (
                <Tap
                  key={cat.id}
                  label={cat.name}
                  selected={on}
                  onPress={() => setCategory(cat.id)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    minHeight: 36,
                    paddingHorizontal: 11,
                    borderRadius: 99,
                    borderWidth: 1,
                    borderColor: on ? c.button : c.edge,
                    backgroundColor: on ? c.button : c.panel,
                  }}
                >
                  <Icon name={cat.icon} size={14} color={on ? c.onButton : c.ink} />
                  <T size={13} medium={on} color={on ? c.onButton : c.ink}>
                    {cat.name}
                  </T>
                </Tap>
              );
            })}
          </ScrollView>
        </View>
      )}
      <View style={{ gap: 6 }}>
        <T size={14} soft>
          {direction === 'out' ? 'Paid from' : 'Received in'}
        </T>
        <Chips
          options={PLACES}
          value={wallet}
          onChange={(next: Wallet) => {
            setWallet(next);
            const nextAccts = next === 'cash' ? [] : accounts.filter((a) => a.wallet === next);
            const defKey = next === 'cash' ? '' : (defaultAccounts[next] ?? '');
            setAccountKey(
              nextAccts.length === 1
                ? nextAccts[0].key
                : nextAccts.some((a) => a.key === defKey)
                  ? defKey
                  : '',
            );
          }}
        />
      </View>
      {walletAccounts.length > 0 && (
        <View style={{ gap: 6 }}>
          <T size={14} soft>
            Account
          </T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
            {walletAccounts.map((a) => {
              const on = effectiveAccountKey === a.key;
              const label = accountLabels[a.key] || a.label;
              return (
                <Tap
                  key={a.key}
                  label={label}
                  selected={on}
                  onPress={() => setAccountKey(on && walletAccounts.length > 1 ? '' : a.key)}
                  style={{
                    minHeight: 36,
                    justifyContent: 'center',
                    paddingHorizontal: 12,
                    borderRadius: 99,
                    borderWidth: 1,
                    borderColor: on ? c.button : c.edge,
                    backgroundColor: on ? c.button : c.panel,
                  }}
                >
                  <T size={13} medium={on} color={on ? c.onButton : c.ink}>
                    {label}
                  </T>
                </Tap>
              );
            })}
          </ScrollView>
        </View>
      )}

      <Panel style={{ paddingHorizontal: 14, borderRadius: 20 }}>
        <Fact first grow label="Name or number">
          <TextInput {...input} accessibilityLabel="Name or number" placeholder={KIND_NAMES[kind]} value={name} onChangeText={setName} />
        </Fact>
        <Fact grow label="Date and time">
          {Platform.OS === 'android' ? (
            <Tap label="Change date and time" onPress={() => askTime(time, setTime)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <T medium right>{`${dayTitle(time)}, ${clock(time)}`}</T>
            </Tap>
          ) : (
            <DateTimePicker
              value={new Date(time)}
              mode="datetime"
              maximumDate={new Date()}
              onChange={(_, day) => {
                if (day) setTime(day.getTime());
              }}
            />
          )}
        </Fact>
        <Fact grow label="Fee">
          <TextInput {...input} accessibilityLabel="Fee" keyboardType="decimal-pad" placeholder="None" value={fee} onChangeText={setFee} />
        </Fact>
        <Fact grow label="Note">
          <TextInput {...input} accessibilityLabel="Note" placeholder="None" value={note} onChangeText={setNote} />
        </Fact>
      </Panel>

      {asksCashOut && (
        <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20 }}>
          <View style={{ flex: 1 }}>
            <T size={14}>This cash came from a cash out, so do not count it twice</T>
          </View>
          <Toggle
            label="This cash came from a cash out"
            value={fromCashOut}
            onChange={setFromCashOut}
            accent={c.button}
          />
        </Panel>
      )}

      {error !== '' && (
        <View accessibilityLiveRegion="polite">
          <T size={14} medium color={c.negative}>
            {error}
          </T>
        </View>
      )}
      <Button onPress={save}>{edit ? 'Save changes' : 'Save entry'}</Button>
    </Sheet>
  );
}
