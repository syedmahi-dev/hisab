import { View } from 'react-native';
import { useT } from '../i18n';
import { Icon, type IconName } from '../icons';
import { useColors } from '../theme';
import { Button, Panel, Sheet, T, Tile } from '../ui';

type Props = {
  onAgree: () => void;
  onClose: () => void;
};

function Item({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
      <Tile size={34}>
        <Icon name={icon} size={16} color={c.ink} />
      </Tile>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <T size={13.5} medium>
          {title}
        </T>
        <T size={12.5} soft>
          {text}
        </T>
      </View>
    </View>
  );
}

export function ReceiptConsent({ onAgree, onClose }: Props) {
  const c = useColors();
  const str = useT();
  return (
    <Sheet onClose={onClose}>
      <View style={{ gap: 6, paddingHorizontal: 4 }}>
        <Tile size={44} tone={{ fg: c.positive, bg: c.positiveSoft }}>
          <Icon name="shield" size={22} color={c.positive} />
        </Tile>
        <T size={20} medium>
          {str.consentTitle}
        </T>
        <T size={13.5} soft>
          {str.consentSub}
        </T>
      </View>

      <Panel style={{ gap: 12, padding: 14, borderRadius: 24 }}>
        <Item icon="eye" title={str.consentOnlyFinanceTitle} text={str.consentOnlyFinanceDesc} />
        <View style={{ height: 1, backgroundColor: c.hair }} />
        <Item icon="lock" title={str.consentSkipsPinTitle} text={str.consentSkipsPinDesc} />
        <View style={{ height: 1, backgroundColor: c.hair }} />
        <Item icon="shield" title={str.consentOfflineTitle} text={str.consentOfflineDesc} />
      </Panel>

      <T size={12} soft>
        {str.consentTurnOffNote}
      </T>

      <View style={{ gap: 8, paddingTop: 2 }}>
        <Button onPress={onAgree}>{str.consentAgree}</Button>
        <Button quiet onPress={onClose}>
          {str.consentNotNow}
        </Button>
      </View>
    </Sheet>
  );
}
