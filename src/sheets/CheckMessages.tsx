import { View } from 'react-native';
import { clock, dayTitle } from '../format';
import type { ToCheck } from '../parser';
import { useColors, WALLET_NAMES } from '../theme';
import { Button, Panel, Sheet, T, WalletMark } from '../ui';

const CHOICES = [
  ['sent', 'Sent'],
  ['payment', 'Payment'],
  ['cashout', 'Cash out'],
  ['received', 'Received'],
  ['skip', 'Hide it'],
] as const;

type Props = { messages: ToCheck[]; onChoose: (id: number, choice: string) => void; onClose: () => void };

export function CheckMessages({ messages, onChoose, onClose }: Props) {
  const c = useColors();
  return (
    <Sheet onClose={onClose}>
      <T size={19} medium>
        Messages to check
      </T>
      <T size={14} soft>
        {messages.length ? 'Hisab could not understand these. Choose what each one was.' : 'All done. Everything is counted.'}
      </T>
      {messages.map((m) => (
        <Panel key={m.id} style={{ gap: 10, padding: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <WalletMark wallet={m.wallet} />
            <T size={13} soft>
              {`${WALLET_NAMES[m.wallet]}, ${dayTitle(m.time)}, ${clock(m.time)}`}
            </T>
          </View>
          <View style={{ padding: 12, borderRadius: 18, borderTopLeftRadius: 7, backgroundColor: c.bubble }}>
            <T size={13.5}>{m.body}</T>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {CHOICES.map(([id, name]) => (
              <Button key={id} small quiet onPress={() => onChoose(m.id, id)}>
                {name}
              </Button>
            ))}
          </View>
        </Panel>
      ))}
      {messages.length === 0 && <Button onPress={onClose}>Close</Button>}
    </Sheet>
  );
}
