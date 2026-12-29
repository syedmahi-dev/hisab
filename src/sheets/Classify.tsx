import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import type { StatusNotice } from '../components/StatusIsland';
import { readable } from '../format';
import {
  type CustomCategory,
  Icon,
  type IconName,
  IN_CATEGORIES,
  OUT_CATEGORIES,
  PICKER_ICONS,
} from '../icons';
import { directionForKind, type Entry, type Kind, KIND_NAMES, type Rule } from '../parser';
import { useColors } from '../theme';
import { animateLayout, Button, Panel, Sheet, T, Tap, Toggle } from '../ui';

const TYPE_OPTIONS: readonly (readonly ['auto' | Kind, string])[] = [
  ['auto', 'Auto'],
  ['payment', KIND_NAMES.payment],
  ['sent', KIND_NAMES.sent],
  ['cashout', KIND_NAMES.cashout],
  ['received', KIND_NAMES.received],
  ['cashin', KIND_NAMES.cashin],
  ['other', 'Other'],
];

type Props = {
  entry: Entry;
  rule?: Rule;
  customCategories: CustomCategory[];
  onAddCategory: (name: string, icon: IconName) => CustomCategory;
  onRenameCategory: (id: string, name: string, icon: IconName) => void;
  onRemoveCategory: (id: string) => void;
  onSave: (opts: {
    category: string | null;
    label: string | null;
    note: string | null;
    kind: Kind | null;
    remember: boolean;
  }) => void;
  onNotify?: (notice: Omit<StatusNotice, 'id'>) => void;
  onClose: () => void;
};

export function Classify({ entry, rule, customCategories, onAddCategory, onRenameCategory, onRemoveCategory, onSave, onNotify, onClose }: Props) {
  const c = useColors();
  const original = readable(entry.rawName);
  const [label, setLabel] = useState(entry.name !== entry.rawName ? entry.name : (rule?.label ?? ''));
  const [note, setNote] = useState(entry.note || rule?.note || '');
  const [selectedKind, setSelectedKind] = useState<'auto' | Kind>(
    entry.kind !== entry.rawKind && !entry.mlKind ? entry.kind : (rule?.kind ?? 'auto'),
  );
  const [category, setCategory] = useState<string>(entry.category ?? 'auto');
  const [remember, setRemember] = useState(
    Boolean(rule) || /\d/.test(entry.rawName) || entry.rawName.trim().length > 0,
  );
  const [adding, setAdding] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState<IconName>('shop');
  const [error, setError] = useState('');

  const effectiveKind: Kind = selectedKind === 'auto' ? entry.rawKind : selectedKind;
  const effectiveDirection = directionForKind(effectiveKind);
  const builtIn = effectiveDirection === 'out' ? OUT_CATEGORIES : IN_CATEGORIES;
  const options = [...builtIn, ...customCategories];
  const isCustomSelected = customCategories.some((cat) => cat.id === category);
  const showsTransition = selectedKind !== 'auto' && selectedKind !== entry.rawKind;

  function handleAddCategory() {
    const clean = newName.trim();
    if (!clean) {
      setError('Enter a category name.');
      return;
    }
    setError('');
    if (editingCatId) {
      onRenameCategory(editingCatId, clean, newIcon);
      setEditingCatId(null);
      onNotify?.({ kind: 'success', title: 'Category renamed', subtitle: clean });
    } else {
      const created = onAddCategory(clean, newIcon);
      setCategory(created.id);
      onNotify?.({ kind: 'success', title: 'Category added', subtitle: clean });
    }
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
          <Toggle
            label={`Remember for all entries to ${original}`}
            value={remember}
            onChange={setRemember}
            accent={c.button}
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 4 }}>
          <Tap
            label="Rename selected custom category"
            onPress={() => {
              const target = customCategories.find((cat) => cat.id === category);
              if (!target) return;
              animateLayout();
              setEditingCatId(target.id);
              setNewName(target.name);
              setNewIcon(target.icon);
              setAdding(true);
              setError('');
            }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}
          >
            <Icon name="edit" size={15} color={c.ink} />
            <T size={13}>Rename category</T>
          </Tap>
          <Tap
            label="Remove selected custom category"
            onPress={() => {
              const target = customCategories.find((cat) => cat.id === category);
              onRemoveCategory(category);
              setCategory('auto');
              onNotify?.({ kind: 'info', title: 'Category deleted', subtitle: target?.name });
            }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}
          >
            <Icon name="trash" size={15} color={c.negative} />
            <T size={13} color={c.negative}>
              Delete
            </T>
          </Tap>
        </View>
      )}

      {adding && (
        <Panel style={{ gap: 10, padding: 14, borderRadius: 20 }}>
          <T size={14} medium>
            {editingCatId ? 'Rename category' : 'New category'}
          </T>
          <TextInput
            accessibilityLabel={editingCatId ? 'Rename category name' : 'New category name'}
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
          {error !== '' && <T size={13.5} color={c.negative}>{error}</T>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button
                small
                quiet
                onPress={() => {
                  animateLayout();
                  setAdding(false);
                  setEditingCatId(null);
                  setNewName('');
                  setError('');
                }}
              >
                Cancel
              </Button>
            </View>
            <View style={{ flex: 1 }}>
              <Button small onPress={handleAddCategory}>
                {editingCatId ? 'Save name' : 'Add category'}
              </Button>
            </View>
          </View>
        </Panel>
      )}

      {/* Single horizontal row for transaction type transition (From -> To) */}
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <T size={14} soft>
            Transaction type
          </T>
          {showsTransition && (
            <T size={12.5} medium color={c.info}>
              {`${KIND_NAMES[entry.rawKind]} → ${KIND_NAMES[selectedKind]}`}
            </T>
          )}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
          {TYPE_OPTIONS.map(([id, name]) => {
            const on = id === selectedKind;
            return (
              <Tap
                key={id}
                label={`Type ${name}`}
                selected={on}
                onPress={() => {
                  const nextDir = directionForKind(id === 'auto' ? entry.rawKind : id);
                  if (nextDir !== effectiveDirection && !customCategories.some((cat) => cat.id === category)) {
                    setCategory('auto');
                  }
                  setSelectedKind(id);
                }}
                style={{
                  minHeight: 36,
                  justifyContent: 'center',
                  paddingHorizontal: 13,
                  borderRadius: 99,
                  borderWidth: 1,
                  borderColor: on ? c.button : c.edge,
                  backgroundColor: on ? c.button : c.panel,
                }}
              >
                <T size={13} medium={on} color={on ? c.onButton : c.ink}>
                  {name}
                </T>
              </Tap>
            );
          })}
        </ScrollView>
      </View>

      <Button
        onPress={() =>
          onSave({
            category: category === 'auto' ? null : category,
            label: label.trim() || null,
            note: note.trim() || null,
            kind: selectedKind === 'auto' ? null : selectedKind,
            remember,
          })
        }
      >
        Save
      </Button>
    </Sheet>
  );
}
