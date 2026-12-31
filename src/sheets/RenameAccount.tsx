import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useT } from '../i18n';
import { useColors } from '../theme';
import { Button, Panel, Sheet, T, Toggle } from '../ui';

type Props = {
  accountKey: string;
  defaultLabel: string;
  currentLabel: string;
  isCard?: boolean;
  includedInTotal: boolean;
  canSetDefault?: boolean;
  isDefaultApp?: boolean;
  onSave: (label: string, includedInTotal: boolean, isDefaultApp: boolean) => void;
  onClose: () => void;
};

export function RenameAccount({
  defaultLabel,
  currentLabel,
  isCard,
  includedInTotal,
  canSetDefault = false,
  isDefaultApp = false,
  onSave,
  onClose,
}: Props) {
  const c = useColors();
  const str = useT();
  const [text, setText] = useState(currentLabel);
  const [included, setIncluded] = useState(includedInTotal);
  const [defaultApp, setDefaultApp] = useState(isDefaultApp);

  return (
    <Sheet onClose={onClose}>
      <View style={{ gap: 4, paddingHorizontal: 4 }}>
        <T size={20} medium>
          {str.renameAccountTitle}
        </T>
        <T size={13} soft>
          {defaultLabel}
        </T>
      </View>

      <TextInput
        autoFocus
        accessibilityLabel={str.renameAccountTitle}
        placeholder={str.renameAccountPlaceholder}
        placeholderTextColor={c.soft}
        selectionColor={c.ink}
        value={text}
        onChangeText={setText}
        maxFontSizeMultiplier={1.4}
        style={{
          minHeight: 48,
          paddingHorizontal: 14,
          borderRadius: 16,
          backgroundColor: c.fill,
          color: c.ink,
          fontFamily: 'Geist_400Regular',
          fontSize: 15,
        }}
      />

      {!isCard && (
        <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14.5}>{str.includeInTotal}</T>
            <T size={12.5} soft>
              {str.includeInTotalDesc}
            </T>
          </View>
          <Toggle label={str.includeInTotal} value={included} onChange={setIncluded} accent={c.button} />
        </Panel>
      )}

      {!isCard && canSetDefault && (
        <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14.5}>{str.defaultAppAccount}</T>
            <T size={12.5} soft>
              {str.defaultAppAccountDesc}
            </T>
          </View>
          <Toggle label={str.defaultAppAccount} value={defaultApp} onChange={setDefaultApp} accent={c.button} />
        </Panel>
      )}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            quiet
            onPress={() => {
              onSave('', included, defaultApp);
              onClose();
            }}
          >
            {str.clear}
          </Button>
        </View>
        <View style={{ flex: 1 }}>
          <Button
            onPress={() => {
              onSave(text.trim(), included, defaultApp);
              onClose();
            }}
          >
            {str.save}
          </Button>
        </View>
      </View>
    </Sheet>
  );
}
