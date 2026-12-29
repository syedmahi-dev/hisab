import { useState } from 'react';
import { Switch, TextInput, View } from 'react-native';
import { readable } from '../format';
import {
  type CustomCategory,
  Icon,
  type IconName,
  IN_CATEGORIES,
  OUT_CATEGORIES,
  PICKER_ICONS,
} from '../icons';
import type { Entry, Rule } from '../parser';
import { useColors } from '../theme';
import { animateLayout, Button, Panel, Sheet, T, Tap } from '../ui';

type Props = {
  entry: Entry;
  rule?: Rule;
  customCategories: CustomCategory[];
  onAddCategory: (name: string, icon: IconName) => CustomCategory;
  onRemoveCategory: (id: string) => void;
  onSave: (opts: { category: string | null; label: string | null; note: string | null; remember: boolean }) => void;
  onClose: () => void;
};

export function Classify({ entry, rule, customCategories, onAddCategory, onRemoveCategory, onSave, onClose }: Props) {
  const c = useColors();
  const original = readable(entry.rawName);
  const [label, setLabel] = useState(entry.name !== entry.rawName ? entry.name : (rule?.label ?? ''));
  const [note, setNote] = useState(entry.note || rule?.note || '');
  const [category, setCategory] = useState<string>(entry.category ?? 'auto');
  const [remember, setRemember] = useState(
    Boolean(rule) || /\d/.test(entry.rawName) || entry.rawName.trim().length > 0,
  );
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState<IconName>('shop');
  const [error, setError] = useState('');

  const builtIn = entry.direction === 'out' ? OUT_CATEGORIES : IN_CATEGORIES;
  const options = [...builtIn, ...customCategories];
  const isCustomSelected = customCategories.some((cat) => cat.id === category);

  function handleAddCategory() {
    const clean = newName.trim();
    if (!clean) {
      setError('Enter a category name.');
      return;
    }
    setError('');
    const created = onAddCategory(clean, newIcon);
    setCategory(created.id);
    setNewName('');
    setNewIcon('shop');
    setAdding(false);
  }

  return (
    <Sheet onClose={onClose}>
      <View style={{ gap: 2, paddingHorizontal: 4 }}>
        <T size={19} medium>
          Classify entry
        </T>
        {original !== '' && (
          <T size={13.5} soft>
            {`Original: ${original}`}
          </T>
        )}
      </View>

      <Panel style={{ paddingHorizontal: 14, borderRadius: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50 }}>
          <T soft>Name</T>
          <TextInput
            accessibilityLabel="Display name"
            placeholder={original || 'Friendly name'}
            placeholderTextColor={c.soft}
            selectionColor={c.soft}
            maxFontSizeMultiplier={1.4}
            value={label}
            onChangeText={setLabel}
            style={{
              flex: 1,
              minHeight: 44,
              padding: 0,
              textAlign: 'right',
              color: c.ink,
              fontFamily: 'Geist_400Regular',
              fontSize: 15,
            }}
          />
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            minHeight: 50,
            borderTopWidth: 1,
            borderTopColor: c.hair,
          }}
        >
          <T soft>Context</T>
          <TextInput
            accessibilityLabel="Context note"
            placeholder="e.g. VPS provider, Train ticket"
            placeholderTextColor={c.soft}
            selectionColor={c.soft}
            maxFontSizeMultiplier={1.4}
            value={note}
            onChangeText={setNote}
            style={{
              flex: 1,
              minHeight: 44,
              padding: 0,
              textAlign: 'right',
              color: c.ink,
              fontFamily: 'Geist_400Regular',
              fontSize: 15,
            }}
          />
        </View>
      </Panel>

      {entry.rawName.trim() !== '' && (
        <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20 }}>
          <View style={{ flex: 1 }}>
            <T size={14}>{`Remember for all entries to ${original}`}</T>
          </View>
          <Switch
            accessibilityLabel={`Remember for all entries to ${original}`}
            value={remember}
            onValueChange={setRemember}
            trackColor={{ true: c.button, false: c.faint }}
            thumbColor={c.onButton}
          />
        </Panel>
      )}

      <View style={{ gap: 8 }}>
        <T size={14} soft>
          Category
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Tap
            label="Auto"
            selected={category === 'auto'}
            onPress={() => setCategory('auto')}
            style={{
              minHeight: 40,
              justifyContent: 'center',
              paddingHorizontal: 14,
              borderRadius: 99,
              borderWidth: 1,
              borderColor: category === 'auto' ? c.button : c.edge,
              backgroundColor: category === 'auto' ? c.button : c.panel,
            }}
          >
            <T size={13.5} medium={category === 'auto'} color={category === 'auto' ? c.onButton : c.ink}>
              Auto
            </T>
          </Tap>

          {options.map((cat) => {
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
                  gap: 6,
                  minHeight: 40,
                  paddingHorizontal: 12,
                  borderRadius: 99,
                  borderWidth: 1,
                  borderColor: on ? c.button : c.edge,
                  backgroundColor: on ? c.button : c.panel,
                }}
              >
                <Icon name={cat.icon} size={15} color={on ? c.onButton : c.ink} />
                <T size={13.5} medium={on} color={on ? c.onButton : c.ink}>
                  {cat.name}
                </T>
              </Tap>
            );
          })}

          <Tap
            label="New category"
            selected={adding}
            onPress={() => {
              animateLayout();
              setAdding(!adding);
              setError('');
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              minHeight: 40,
              paddingHorizontal: 12,
              borderRadius: 99,
              borderWidth: 1,
              borderColor: c.edge,
              backgroundColor: c.tile,
            }}
          >
            <Icon name="plus" size={15} color={c.ink} />
            <T size={13.5} medium>
              New
            </T>
          </Tap>
        </View>
      </View>

      {isCustomSelected && !adding && (
        <Tap
          label="Remove selected custom category"
          onPress={() => {
            onRemoveCategory(category);
            setCategory('auto');
          }}
          style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6, paddingVertical: 4 }}
        >
          <Icon name="trash" size={15} color={c.soft} />
          <T size={13} soft>
            Delete custom category
          </T>
        </Tap>
      )}

      {adding && (
        <Panel style={{ gap: 10, padding: 14, borderRadius: 20 }}>
          <T size={14} medium>
            New category
          </T>
          <TextInput
            accessibilityLabel="New category name"
            placeholder="e.g. Subscriptions, Travel, Gifts"
            placeholderTextColor={c.soft}
            selectionColor={c.soft}
            maxFontSizeMultiplier={1.4}
            value={newName}
            onChangeText={(text) => {
              setNewName(text);
              setError('');
            }}
            style={{
              minHeight: 44,
              paddingHorizontal: 12,
              borderRadius: 14,
              backgroundColor: c.fill,
              color: c.ink,
              fontFamily: 'Geist_400Regular',
              fontSize: 15,
            }}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {PICKER_ICONS.map((icon) => {
              const on = icon === newIcon;
              return (
                <Tap
                  key={icon}
                  label={icon}
                  selected={on}
                  onPress={() => setNewIcon(icon)}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 13,
                    borderWidth: 1,
                    borderColor: on ? c.button : c.edge,
                    backgroundColor: on ? c.button : c.tile,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name={icon} size={19} color={on ? c.onButton : c.ink} />
                </Tap>
              );
            })}
          </View>
          {error !== '' && <T size={13.5}>{error}</T>}
          <Button small onPress={handleAddCategory}>
            Add category
          </Button>
        </Panel>
      )}

      <Button
        onPress={() =>
          onSave({
            category: category === 'auto' ? null : category,
            label: label.trim() || null,
            note: note.trim() || null,
            remember,
          })
        }
      >
        Save
      </Button>
    </Sheet>
  );
}
