import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useT } from '../i18n';
import { useColors } from '../theme';
import { Button, Sheet, T } from '../ui';

type Props = {
  accountKey: string;
  defaultLabel: string;
  currentLabel: string;
  onSave: (label: string) => void;
  onClose: () => void;
};

export function RenameAccount({ defaultLabel, currentLabel, onSave, onClose }: Props) {
  const c = useColors();
  const str = useT();
  const [text, setText] = useState(currentLabel);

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

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            quiet
            onPress={() => {
              onSave('');
              onClose();
            }}
          >
            {str.clear}
          </Button>
        </View>
        <View style={{ flex: 1 }}>
          <Button
            onPress={() => {
              onSave(text.trim());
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
