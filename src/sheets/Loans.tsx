import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, TextInput, View } from 'react-native';
import type { Loan, LoanKind } from '../context';
import { money, readable, shortDay } from '../format';
import { Icon } from '../icons';
import { amountFrom } from '../parser';
import { useColors } from '../theme';
import { animateLayout, Button, Money, Panel, Sheet, T, Tap } from '../ui';

const DAY = 86400000;

function pickDueDate(current: number | null, onPick: (time: number | null) => void) {
  if (Platform.OS !== 'android') return;
  DateTimePickerAndroid.open({
    value: new Date(current ?? Date.now() + 7 * DAY),
    mode: 'date',
    onChange: (event, day) => {
      if (event.type === 'set' && day) onPick(day.getTime());
    },
  });
}

type Props = {
  openLoans: Loan[];
  settledLoans: Loan[];
  focusId?: number;
  onAdd: (input: { personName: string; kind: LoanKind; amount: number; dueAt: number | null; note: string }) => void;
  onSettle: (id: number, addAmount: number) => void;
  onUpdateDue: (loan: Loan, dueAt: number | null) => void;
  onReopen: (id: number) => void;
  onDelete: (id: number) => void;
  onClose: () => void;
};

export function Loans({ openLoans, settledLoans, focusId, onAdd, onSettle, onUpdateDue, onReopen, onDelete, onClose }: Props) {
  const c = useColors();
  const initialFocus = openLoans.find((l) => l.id === focusId);
  const [tab, setTab] = useState<LoanKind>(initialFocus?.kind ?? 'lent');
  const [expanded, setExpanded] = useState<number | null>(focusId ?? null);
  const [partialText, setPartialText] = useState('');
  const [adding, setAdding] = useState(false);
  const [personName, setPersonName] = useState('');
  const [amountText, setAmountText] = useState('');
  const [addKind, setAddKind] = useState<LoanKind>('lent');
  const [dueAt, setDueAt] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [showSettled, setShowSettled] = useState(false);
  const [error, setError] = useState('');

  const filtered = openLoans.filter((l) => l.kind === tab);
  const now = Date.now();

  const submitAdd = () => {
    const paisa = amountFrom(amountText);
    if (!personName.trim()) {
      setError('Enter a person name.');
      return;
    }
    if (!paisa) {
      setError('Enter a valid amount.');
      return;
    }
    onAdd({ personName, kind: addKind, amount: paisa, dueAt, note });
    setTab(addKind);
    setPersonName('');
    setAmountText('');
    setDueAt(null);
    setNote('');
    setError('');
    setAdding(false);
  };

  return (
    <Sheet onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <T size={19} medium>
          Pabo & Dibo
        </T>
        <Button
          small
          quiet
          icon={adding ? 'close' : 'plus'}
          onPress={() => {
            animateLayout();
            setAdding((prev) => !prev);
            setError('');
          }}
        >
          {adding ? 'Close' : 'Add'}
        </Button>
      </View>

      {adding && (
        <Panel style={{ gap: 10, padding: 14, borderRadius: 20 }}>
          <View style={{ flexDirection: 'row', padding: 3, borderRadius: 12, backgroundColor: c.fill, gap: 3 }}>
            {([
              ['lent', 'Pabo (Lent)'],
              ['borrowed', 'Dibo (Borrowed)'],
            ] as const).map(([k, label]) => {
              const on = addKind === k;
              return (
                <Tap
                  key={k}
                  label={label}
                  selected={on}
                  onPress={() => setAddKind(k)}
                  style={{
                    flex: 1,
                    minHeight: 34,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 10,
                    backgroundColor: on ? c.panel : 'transparent',
                  }}
                >
                  <T size={12.5} medium={on} color={on ? c.ink : c.soft}>
                    {label}
                  </T>
                </Tap>
              );
            })}
          </View>
          <TextInput
            accessibilityLabel="Person name"
            placeholder="Person name or phone"
            placeholderTextColor={c.soft}
            selectionColor={c.ink}
            value={personName}
            onChangeText={(v) => {
              setPersonName(v);
              setError('');
            }}
            style={{
              minHeight: 42,
              paddingHorizontal: 12,
              borderRadius: 12,
              backgroundColor: c.fill,
              color: c.ink,
              fontFamily: 'Geist_400Regular',
              fontSize: 15,
            }}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              accessibilityLabel="Amount in taka"
              keyboardType="decimal-pad"
              placeholder="Amount (৳)"
              placeholderTextColor={c.soft}
              selectionColor={c.ink}
              value={amountText}
              onChangeText={(v) => {
                setAmountText(v);
                setError('');
              }}
              style={{
                flex: 1,
                minHeight: 42,
                paddingHorizontal: 12,
                borderRadius: 12,
                backgroundColor: c.fill,
                color: c.ink,
                fontFamily: 'Geist_400Regular',
                fontSize: 15,
              }}
            />
            {Platform.OS === 'android' && (
              <Tap
                label="Pick due date"
                onPress={() => pickDueDate(dueAt, setDueAt)}
                style={{
                  minHeight: 42,
                  paddingHorizontal: 12,
                  borderRadius: 12,
                  backgroundColor: c.fill,
                  justifyContent: 'center',
                }}
              >
                <T size={13} soft={!dueAt}>
                  {dueAt ? shortDay(dueAt) : 'Due date'}
                </T>
              </Tap>
            )}
          </View>
          <TextInput
            accessibilityLabel="Optional note"
            placeholder="Note (optional)"
            placeholderTextColor={c.soft}
            selectionColor={c.ink}
            value={note}
            onChangeText={setNote}
            style={{
              minHeight: 42,
              paddingHorizontal: 12,
              borderRadius: 12,
              backgroundColor: c.fill,
              color: c.ink,
              fontFamily: 'Geist_400Regular',
              fontSize: 14,
            }}
          />
          {error !== '' && (
            <T size={13} color={c.negative}>
              {error}
            </T>
          )}
          <Button small onPress={submitAdd}>
            Save
          </Button>
        </Panel>
      )}

      {/* Segmented Pabo / Dibo toggle */}
      <View style={{ flexDirection: 'row', padding: 4, borderRadius: 16, backgroundColor: c.fill, gap: 4 }}>
        {([
          ['lent', `Pabo (${openLoans.filter((l) => l.kind === 'lent').length})`],
          ['borrowed', `Dibo (${openLoans.filter((l) => l.kind === 'borrowed').length})`],
        ] as const).map(([k, label]) => {
          const on = tab === k;
          return (
            <Tap
              key={k}
              label={label}
              selected={on}
              onPress={() => {
                animateLayout();
                setTab(k);
                setExpanded(null);
              }}
              style={{
                flex: 1,
                minHeight: 38,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 12,
                borderWidth: on ? 1 : 0,
                borderColor: c.edge,
                backgroundColor: on ? c.panel : 'transparent',
              }}
            >
              <T size={13} medium={on} color={on ? c.ink : c.soft}>
                {label}
              </T>
            </Tap>
          );
        })}
      </View>

      {filtered.length === 0 ? (
        <Panel style={{ padding: 16, borderRadius: 20 }}>
          <T size={14} soft>
            {tab === 'lent' ? 'No pending Pabo right now.' : 'No pending Dibo right now.'}
          </T>
        </Panel>
      ) : (
        <Panel style={{ paddingHorizontal: 12, borderRadius: 20 }}>
          {filtered.map((loan, idx) => {
            const remaining = Math.max(0, loan.amount - loan.settledAmount);
            const isOpen = expanded === loan.id;
            const overdue = loan.dueAt !== null && loan.dueAt <= now;
            const overdueDays = overdue ? Math.max(0, Math.floor((now - (loan.dueAt ?? now)) / DAY)) : 0;
            return (
              <View
                key={loan.id}
                style={{
                  borderTopWidth: idx === 0 ? 0 : 1,
                  borderTopColor: c.hair,
                  paddingVertical: 10,
                  gap: 8,
                }}
              >
                <Tap
                  label={`${loan.personName}, ${money(remaining)}`}
                  onPress={() => {
                    animateLayout();
                    setPartialText('');
                    setExpanded(isOpen ? null : loan.id);
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <T size={14.5} medium lines={1}>
                      {readable(loan.personName)}
                    </T>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                      <T size={12} soft>
                        {shortDay(loan.createdAt)}
                      </T>
                      {loan.note !== '' && (
                        <T size={12} soft lines={1}>
                          {`· ${loan.note}`}
                        </T>
                      )}
                      {loan.dueAt !== null && (
                        <T size={12} medium={overdue} color={overdue ? c.warning : c.soft}>
                          {overdue ? (overdueDays > 0 ? `· ${overdueDays}d late` : '· Due today') : `· Due ${shortDay(loan.dueAt)}`}
                        </T>
                      )}
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
                    <Money
                      paisa={remaining}
                      size={16}
                      color={loan.kind === 'lent' ? c.positive : c.negative}
                      fit
                    />
                    {loan.settledAmount > 0 && (
                      <T size={11.5} soft>
                        {`of ${money(loan.amount)}`}
                      </T>
                    )}
                  </View>
                </Tap>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Button small onPress={() => onSettle(loan.id, remaining)}>
                    {loan.kind === 'lent' ? 'Mark returned' : 'Mark paid'}
                  </Button>
                  <Button
                    small
                    quiet
                    onPress={() => {
                      animateLayout();
                      setPartialText('');
                      setExpanded(isOpen ? null : loan.id);
                    }}
                  >
                    {isOpen ? 'Less' : 'More'}
                  </Button>
                </View>

                {isOpen && (
                  <View style={{ gap: 8, paddingTop: 4 }}>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                      <TextInput
                        accessibilityLabel="Partial payment amount"
                        keyboardType="decimal-pad"
                        placeholder="Partial (৳)"
                        placeholderTextColor={c.soft}
                        selectionColor={c.ink}
                        value={partialText}
                        onChangeText={setPartialText}
                        style={{
                          flex: 1,
                          minHeight: 38,
                          paddingHorizontal: 10,
                          borderRadius: 10,
                          backgroundColor: c.fill,
                          color: c.ink,
                          fontFamily: 'Geist_400Regular',
                          fontSize: 14,
                        }}
                      />
                      <Button
                        small
                        quiet
                        onPress={() => {
                          const paisa = amountFrom(partialText);
                          if (!paisa) return;
                          onSettle(loan.id, paisa);
                          setPartialText('');
                        }}
                      >
                        Record
                      </Button>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      {Platform.OS === 'android' ? (
                        <Tap
                          label="Change due date"
                          onPress={() => pickDueDate(loan.dueAt, (picked) => onUpdateDue(loan, picked))}
                          style={{ paddingVertical: 6 }}
                        >
                          <T size={13} color={c.info}>
                            {loan.dueAt ? `Change due (${shortDay(loan.dueAt)})` : 'Set due reminder'}
                          </T>
                        </Tap>
                      ) : (
                        <View />
                      )}
                      <Tap
                        label="Delete record"
                        onPress={() => onDelete(loan.id)}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6 }}
                      >
                        <Icon name="trash" size={15} color={c.negative} />
                        <T size={13} color={c.negative}>
                          Delete
                        </T>
                      </Tap>
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </Panel>
      )}

      {settledLoans.length > 0 && (
        <Panel style={{ borderRadius: 20, overflow: 'hidden' }}>
          <Tap
            label="Toggle settled records"
            onPress={() => {
              animateLayout();
              setShowSettled((prev) => !prev);
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 14,
              minHeight: 46,
            }}
          >
            <T size={14} medium soft>
              {`Settled (${settledLoans.length})`}
            </T>
            <Icon name="down" size={16} color={c.soft} />
          </Tap>
          {showSettled && (
            <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 8, borderTopWidth: 1, borderTopColor: c.hair, paddingTop: 10 }}>
              {settledLoans.map((loan) => (
                <View key={loan.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size={13.5} soft lines={1}>
                      {`${readable(loan.personName)} · ${money(loan.amount)}`}
                    </T>
                    <T size={11.5} soft>
                      {loan.kind === 'lent' ? 'Pabo returned' : 'Dibo repaid'}
                    </T>
                  </View>
                  <Button small quiet onPress={() => onReopen(loan.id)}>
                    Undo
                  </Button>
                </View>
              ))}
            </View>
          )}
        </Panel>
      )}
    </Sheet>
  );
}
