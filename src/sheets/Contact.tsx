import { useState } from 'react';
import { Linking, View } from 'react-native';
import { developer } from '../developer';
import { Icon, type IconName } from '../icons';
import { type ThemeMode, useColors, useThemeMode } from '../theme';
import { Chips, Panel, Sheet, T, Tap, Tile } from '../ui';

const short = (link: string) => link.replace(/^https?:\/\/(www\.)?/, '');
const ROWS: { icon: IconName; title: string; text: string; link: string }[] = [
  { icon: 'call', title: 'Call', text: developer.phone, link: `tel:${developer.phone.replace(/\s/g, '')}` },
  { icon: 'chat', title: 'WhatsApp', text: developer.whatsapp, link: `https://wa.me/${developer.whatsapp.replace(/\D/g, '')}` },
  { icon: 'mail', title: 'Email', text: developer.email, link: `mailto:${developer.email}?subject=${encodeURIComponent(`Hisab ${developer.version}`)}` },
  { icon: 'user', title: 'Facebook', text: short(developer.facebook), link: developer.facebook },
  { icon: 'globe', title: 'Website', text: short(developer.website), link: developer.website },
];

const THEMES: readonly (readonly [ThemeMode, string])[] = [
  ['system', 'System'],
  ['light', 'Light'],
  ['dark', 'Dark'],
];

export function Contact({ onClose }: { onClose: () => void }) {
  const c = useColors();
  const { mode, setMode } = useThemeMode();
  const [error, setError] = useState('');
  const initials = developer.name
    .split(' ')
    .map((word) => word.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const rows = ROWS.filter((row) => row.text !== '');
  return (
    <Sheet onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 4 }}>
        <Tile size={54}>
          <T size={19} medium>
            {initials}
          </T>
        </Tile>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <T size={19} medium>
              {developer.name}
            </T>
            <View
              style={{
                width: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: c.positiveSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="check" size={12} color={c.positive} />
            </View>
          </View>
          <T size={13.5} soft>
            {`${developer.about} · Works offline`}
          </T>
        </View>
      </View>

      <View style={{ gap: 6, paddingHorizontal: 4 }}>
        <T size={13} soft>
          Appearance
        </T>
        <Chips options={THEMES} value={mode} onChange={setMode} />
      </View>

      {rows.length > 0 && (
        <Panel style={{ padding: 4 }}>
          {rows.map((row) => (
            <Tap
              key={row.title}
              label={`${row.title}, ${row.text}`}
              onPress={() => {
                Linking.openURL(row.link).catch(() => setError(`No app on this phone can open ${row.title}.`));
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, padding: 7, paddingRight: 12 }}
            >
              <Tile>
                <Icon name={row.icon} size={20} color={c.ink} />
              </Tile>
              <View style={{ flex: 1 }}>
                <T medium>{row.title}</T>
                <T size={13} soft lines={1}>
                  {row.text}
                </T>
              </View>
              <Icon name="next" size={16} color={c.soft} />
            </Tap>
          ))}
        </Panel>
      )}
      {error !== '' && (
        <T size={14} color={c.negative}>
          {error}
        </T>
      )}

      <View style={{ paddingHorizontal: 6 }}>
        <T size={12.5} soft>
          {`Hisab ${developer.version}`}
        </T>
      </View>
    </Sheet>
  );
}
