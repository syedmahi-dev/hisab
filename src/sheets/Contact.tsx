import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Share, TextInput, View } from 'react-native';
import { developer } from '../developer';
import { monthKey, plain } from '../format';
import { type Lang, useLang, useT } from '../i18n';
import { Icon, type IconName } from '../icons';
import { amountFrom } from '../parser';
import { type ThemeMode, useColors, useThemeMode } from '../theme';
import { animateLayout, Button, Chips, Panel, Sheet, T, Tap, Tile } from '../ui';
import type { Hisab } from '../useHisab';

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

const LANGS: readonly (readonly [Lang, string])[] = [
  ['en', 'English'],
  ['bn', 'বাংলা'],
];

type Props = {
  hisab: Hisab;
  month: number | null;
  onRequestPinFlow: (flow: 'setup' | 'change' | 'disable') => void;
  onClose: () => void;
};

export function Contact({ hisab, month, onRequestPinFlow, onClose }: Props) {
  const c = useColors();
  const str = useT();
  const { mode, setMode } = useThemeMode();
  const { lang, setLang } = useLang();
  const [budgetText, setBudgetText] = useState(hisab.monthlyBudget > 0 ? plain(hisab.monthlyBudget) : '');
  const [status, setStatus] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [editingCat, setEditingCat] = useState<{ id: string; name: string; icon: IconName } | null>(null);

  const rows = ROWS.filter((row) => row.text !== '');
  const ruleList = Object.values(hisab.rules);

  const handleSaveBudget = () => {
    const clean = budgetText.trim();
    if (!clean) {
      hisab.setMonthlyBudget(0);
      setStatus({ text: 'Monthly budget cleared.', tone: 'ok' });
      return;
    }
    const paisa = amountFrom(clean);
    if (paisa === null) {
      setStatus({ text: 'Enter a valid budget amount.', tone: 'err' });
      return;
    }
    hisab.setMonthlyBudget(paisa);
    setStatus({ text: 'Monthly budget saved.', tone: 'ok' });
  };

  const handleShareCsv = async () => {
    const scoped =
      month === null ? hisab.entries : hisab.entries.filter((e) => monthKey(e.time) === month);
    const csv = hisab.exportCsv(scoped);
    await Share.share({ message: csv, title: 'Hisab Ledger CSV' });
  };

  const handleCopyBackup = async () => {
    await Clipboard.setStringAsync(hisab.exportBackupJson());
    setStatus({ text: 'Backup JSON copied to clipboard.', tone: 'ok' });
  };

  const handleShareBackup = async () => {
    await Share.share({ message: hisab.exportBackupJson(), title: 'Hisab Backup JSON' });
  };

  const handleRestoreBackup = async () => {
    const raw = (await Clipboard.getStringAsync()).trim();
    const res = hisab.restoreBackupFromJson(raw);
    setStatus({ text: res.message, tone: res.ok ? 'ok' : 'err' });
  };

  return (
    <Sheet onClose={onClose}>
      {/* Settings Header */}
      <View style={{ gap: 2, paddingHorizontal: 4 }}>
        <T size={20} medium>
          {str.settings}
        </T>
        <T size={12.5} soft>
          {str.storedLocally(developer.version)}
        </T>
      </View>

      {/* Appearance & Language */}
      <View style={{ gap: 6, paddingHorizontal: 4 }}>
        <T size={13} soft>
          {str.appearance}
        </T>
        <Chips options={THEMES} value={mode} onChange={setMode} />
      </View>

      <View style={{ gap: 6, paddingHorizontal: 4 }}>
        <T size={13} soft>
          {str.language}
        </T>
        <Chips options={LANGS} value={lang} onChange={setLang} />
      </View>

      {/* Optional Monthly Budget */}
      <Panel style={{ gap: 8, padding: 12, borderRadius: 20 }}>
        <View style={{ gap: 1 }}>
          <T size={14} medium>
            {str.monthlyBudget}
          </T>
          <T size={12} soft>
            {str.monthlyBudgetHint}
          </T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TextInput
            accessibilityLabel="Monthly budget in taka"
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={c.soft}
            selectionColor={c.ink}
            value={budgetText}
            onChangeText={setBudgetText}
            maxFontSizeMultiplier={1.4}
            style={{
              flex: 1,
              minHeight: 40,
              paddingHorizontal: 12,
              borderRadius: 12,
              backgroundColor: c.fill,
              color: c.ink,
              fontFamily: 'Geist_400Regular',
              fontSize: 15,
            }}
          />
          <Button small onPress={handleSaveBudget}>
            {str.save}
          </Button>
          {hisab.monthlyBudget > 0 && (
            <Button
              small
              quiet
              onPress={() => {
                setBudgetText('');
                hisab.setMonthlyBudget(0);
                setStatus({ text: 'Monthly budget cleared.', tone: 'ok' });
              }}
            >
              {str.clear}
            </Button>
          )}
        </View>
      </Panel>

      {/* Local 4-digit PIN & Fingerprint lock */}
      <Panel style={{ gap: 10, padding: 12, borderRadius: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Tile size={38} tone={hisab.pinEnabled ? { fg: c.positive, bg: c.positiveSoft } : undefined}>
            <Icon name="lock" size={18} color={hisab.pinEnabled ? c.positive : c.ink} />
          </Tile>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14} medium>
              {str.appLock}
            </T>
            <T size={12} soft>
              {hisab.biometricEnabled ? str.pinBioOnStatus : hisab.pinEnabled ? str.pinOnStatus : str.pinOffStatus}
            </T>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Button small quiet onPress={() => onRequestPinFlow(hisab.pinEnabled ? 'change' : 'setup')}>
              {hisab.pinEnabled ? str.changePin : str.setPin}
            </Button>
            {hisab.pinEnabled && (
              <Button small quiet onPress={() => onRequestPinFlow('disable')}>
                {str.turnOff}
              </Button>
            )}
          </View>
        </View>
        {hisab.pinEnabled && hisab.biometricAvailable && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: c.hair,
            }}
          >
            <Icon name="fingerprint" size={18} color={hisab.biometricEnabled ? c.positive : c.soft} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={13.5} medium>
                {str.fingerprintUnlock}
              </T>
              <T size={11.5} soft>
                {str.fingerprintSub}
              </T>
            </View>
            <Button
              small
              quiet={!hisab.biometricEnabled}
              onPress={() => hisab.setBiometricEnabled(!hisab.biometricEnabled)}
            >
              {hisab.biometricEnabled ? 'On' : 'Off'}
            </Button>
          </View>
        )}
      </Panel>

      {/* Offline Backup & CSV Export */}
      <Panel style={{ gap: 8, padding: 12, borderRadius: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="download" size={16} color={c.soft} />
          <T size={14} medium>
            {str.backupExport}
          </T>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Button small quiet onPress={handleShareCsv}>
            {str.shareCsv}
          </Button>
          <Button small quiet onPress={handleCopyBackup}>
            {str.copyBackup}
          </Button>
          <Button small quiet onPress={handleShareBackup}>
            {str.shareBackup}
          </Button>
          <Button small quiet onPress={handleRestoreBackup}>
            {str.restoreBackup}
          </Button>
        </View>
      </Panel>

      {/* Saved Rules & Custom Categories Manager */}
      <Panel style={{ borderRadius: 20, overflow: 'hidden' }}>
        <Tap
          label={`${str.savedRules} and ${str.customCategories}`}
          onPress={() => {
            animateLayout();
            setShowRules((prev) => !prev);
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 14,
            minHeight: 48,
          }}
        >
          <T size={14} medium>
            {`${str.savedRules} (${ruleList.length}) · ${str.customCategories} (${hisab.customCategories.length})`}
          </T>
          <Icon name="down" size={16} color={c.soft} />
        </Tap>
        {showRules && (
          <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 8, borderTopWidth: 1, borderTopColor: c.hair, paddingTop: 10 }}>
            {ruleList.length === 0 ? (
              <T size={13} soft>
                {str.noRules}
              </T>
            ) : (
              ruleList.map((r) => (
                <View key={r.match} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size={13.5} medium lines={1}>
                      {r.label || r.match}
                    </T>
                    <T size={12} soft lines={1}>
                      {[r.match, r.kind ? `→ ${r.kind}` : null, r.category, r.note].filter(Boolean).join(' · ')}
                    </T>
                  </View>
                  <Tap
                    label={`Delete rule ${r.match}`}
                    onPress={() => hisab.deleteRule(r.match)}
                    style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="trash" size={16} color={c.soft} />
                  </Tap>
                </View>
              ))
            )}
            {hisab.customCategories.length > 0 && (
              <View style={{ gap: 6, borderTopWidth: 1, borderTopColor: c.hair, paddingTop: 8 }}>
                {hisab.customCategories.map((cat) =>
                  editingCat?.id === cat.id ? (
                    <View key={cat.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <TextInput
                        autoFocus
                        accessibilityLabel={`Rename ${cat.name}`}
                        value={editingCat.name}
                        onChangeText={(name) => setEditingCat({ ...editingCat, name })}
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
                        onPress={() => {
                          hisab.renameCategory(cat.id, editingCat.name, cat.icon);
                          setEditingCat(null);
                          setStatus({ text: 'Category renamed.', tone: 'ok' });
                        }}
                      >
                        {str.save}
                      </Button>
                    </View>
                  ) : (
                    <View key={cat.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Icon name={cat.icon} size={16} color={c.ink} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <T size={13.5} lines={1}>
                          {cat.name}
                        </T>
                      </View>
                      <Tap
                        label={`Rename category ${cat.name}`}
                        onPress={() => setEditingCat({ id: cat.id, name: cat.name, icon: cat.icon })}
                        style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Icon name="edit" size={15} color={c.soft} />
                      </Tap>
                      <Tap
                        label={`Delete category ${cat.name}`}
                        onPress={() => hisab.removeCategory(cat.id)}
                        style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Icon name="trash" size={16} color={c.soft} />
                      </Tap>
                    </View>
                  ),
                )}
              </View>
            )}
          </View>
        )}
      </Panel>

      {status && (
        <View style={{ paddingHorizontal: 4 }}>
          <T size={13.5} color={status.tone === 'ok' ? c.positive : c.negative}>
            {status.text}
          </T>
        </View>
      )}

      {/* About & developer */}
      <View style={{ gap: 8, paddingTop: 4 }}>
        <View style={{ paddingHorizontal: 4 }}>
          <T size={13} soft>
            {str.aboutDeveloper}
          </T>
        </View>
        <Panel style={{ gap: 2, padding: 14, borderRadius: 20 }}>
          <T size={14.5} medium>
            {str.builtBy(developer.name)}
          </T>
          <T size={12.5} soft>
            {`${developer.about} · 100% offline`}
          </T>
        </Panel>
        {rows.length > 0 && (
          <Panel style={{ padding: 4 }}>
            {rows.map((row) => (
              <Tap
                key={row.title}
                label={`${row.title}, ${row.text}`}
                onPress={() => {
                  Linking.openURL(row.link).catch(() =>
                    setStatus({ text: `No app on this phone can open ${row.title}.`, tone: 'err' }),
                  );
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, padding: 7, paddingRight: 12 }}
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
      </View>
    </Sheet>
  );
}
