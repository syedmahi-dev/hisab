import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Share, TextInput, View } from 'react-native';
import { LockGlyph } from '../components/LockGlyph';
import type { StatusNotice } from '../components/StatusIsland';
import { developer } from '../developer';
import { monthKey, plain } from '../format';
import { type Lang, useLang, useT } from '../i18n';
import { Icon, type IconName } from '../icons';
import { amountFrom } from '../parser';
import { type ThemeMode, useColors, useThemeMode } from '../theme';
import { Button, Panel, Reveal, Segmented, Sheet, StatusPill, T, Tap, Tile, Toggle } from '../ui';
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
  onRequestFingerprintSetup: () => void;
  onNotify: (notice: Omit<StatusNotice, 'id'>) => void;
  onClose: () => void;
};

export function Contact({ hisab, month, onRequestPinFlow, onRequestFingerprintSetup, onNotify, onClose }: Props) {
  const c = useColors();
  const str = useT();
  const { mode, setMode } = useThemeMode();
  const { lang, setLang } = useLang();
  const [budgetText, setBudgetText] = useState(hisab.monthlyBudget > 0 ? plain(hisab.monthlyBudget) : '');
  const [showRules, setShowRules] = useState(false);
  const [editingCat, setEditingCat] = useState<{ id: string; name: string; icon: IconName } | null>(null);
  const rulesSpin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(rulesSpin, {
      toValue: showRules ? 1 : 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [showRules, rulesSpin]);

  const rows = ROWS.filter((row) => row.text !== '');
  const ruleList = Object.values(hisab.rules);

  const handleSaveBudget = () => {
    const clean = budgetText.trim();
    if (!clean) {
      hisab.setMonthlyBudget(0);
      onNotify({ kind: 'success', title: 'Monthly budget cleared' });
      return;
    }
    const paisa = amountFrom(clean);
    if (paisa === null) {
      onNotify({ kind: 'error', title: 'Enter a valid amount' });
      return;
    }
    hisab.setMonthlyBudget(paisa);
    onNotify({ kind: 'success', title: 'Monthly budget saved' });
  };

  const handleShareCsv = async () => {
    const scoped =
      month === null ? hisab.entries : hisab.entries.filter((e) => monthKey(e.time) === month);
    const csv = hisab.exportCsv(scoped);
    await Share.share({ message: csv, title: 'Hisab Ledger CSV' });
  };

  const handleCopyBackup = async () => {
    await Clipboard.setStringAsync(hisab.exportBackupJson());
    onNotify({ kind: 'success', title: 'Backup copied', subtitle: 'Saved to clipboard' });
  };

  const handleShareBackup = async () => {
    await Share.share({ message: hisab.exportBackupJson(), title: 'Hisab Backup JSON' });
  };

  const handleRestoreBackup = async () => {
    const raw = (await Clipboard.getStringAsync()).trim();
    const res = hisab.restoreBackupFromJson(raw);
    onNotify({
      kind: res.ok ? 'success' : 'error',
      title: res.ok ? 'Backup restored' : 'Restore failed',
      subtitle: res.message,
    });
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
      <View style={{ gap: 7 }}>
        <View style={{ paddingHorizontal: 4 }}>
          <T size={13} soft>
            {str.appearance}
          </T>
        </View>
        <Segmented options={THEMES} value={mode} onChange={setMode} compact />
      </View>

      <View style={{ gap: 7 }}>
        <View style={{ paddingHorizontal: 4 }}>
          <T size={13} soft>
            {str.language}
          </T>
        </View>
        <Segmented options={LANGS} value={lang} onChange={setLang} compact />
      </View>

      <View style={{ gap: 6 }}>
        <View style={{ paddingHorizontal: 4 }}>
          <T size={13} soft>
            {str.promptPosition}
          </T>
          <T size={11.5} soft>
            {str.promptPositionHint}
          </T>
        </View>
        <Segmented
          options={[
            ['top', str.topIsland],
            ['bottom', str.bottomCard],
          ]}
          value={hisab.promptPosition}
          onChange={(next) => {
            hisab.setPromptPosition(next);
            onNotify({
              kind: 'info',
              title: next === 'top' ? str.topIsland : str.bottomCard,
              subtitle: str.promptPosition,
            });
          }}
          compact
        />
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
                onNotify({ kind: 'success', title: 'Monthly budget cleared' });
              }}
            >
              {str.clear}
            </Button>
          )}
        </View>
      </Panel>

      {/* Local 4-digit PIN & Fingerprint lock — clean stacked layout with zero text wrapping */}
      <Panel style={{ gap: 12, padding: 14, borderRadius: 22 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
          <Tile size={40} tone={hisab.pinEnabled ? { fg: c.positive, bg: c.positiveSoft } : undefined}>
            <LockGlyph unlocked={!hisab.pinEnabled} size={18} color={hisab.pinEnabled ? c.positive : c.ink} />
          </Tile>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <T size={14.5} medium lines={1}>
              {str.appLock}
            </T>
            <T size={12.5} soft lines={1}>
              {hisab.biometricEnabled ? str.pinBioOnStatus : hisab.pinEnabled ? str.pinOnShort : str.pinOffShort}
            </T>
          </View>
          <StatusPill label={hisab.pinEnabled ? str.statusOn : str.statusOff} tone={hisab.pinEnabled ? 'positive' : 'muted'} />
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button small quiet={hisab.pinEnabled} onPress={() => onRequestPinFlow(hisab.pinEnabled ? 'change' : 'setup')}>
              {hisab.pinEnabled ? str.changePin : str.setPin}
            </Button>
          </View>
          {hisab.pinEnabled && (
            <View style={{ flex: 1 }}>
              <Button small quiet onPress={() => onRequestPinFlow('disable')}>
                {str.turnOff}
              </Button>
            </View>
          )}
        </View>

        {hisab.pinEnabled && hisab.biometricAvailable && (
          <Reveal offset={-4} duration={220}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 11,
                paddingTop: 12,
                borderTopWidth: 1,
                borderTopColor: c.hair,
              }}
            >
              <Tile size={36} tone={hisab.biometricEnabled ? { fg: c.positive, bg: c.positiveSoft } : undefined}>
                <Icon name="fingerprint" size={18} color={hisab.biometricEnabled ? c.positive : c.soft} />
              </Tile>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <T size={13.5} medium lines={1}>
                  {str.fingerprintUnlock}
                </T>
                <T size={12} soft lines={1}>
                  {hisab.biometricEnabled ? str.fingerprintSubOn : str.fingerprintSubOff}
                </T>
              </View>
              <Toggle
                label={str.fingerprintUnlock}
                value={hisab.biometricEnabled}
                onChange={(next) => {
                  if (next) {
                    onRequestFingerprintSetup();
                  } else {
                    hisab.setBiometricEnabled(false);
                    onNotify({
                      kind: 'fingerprintOff',
                      title: str.fingerprintOffShort,
                      subtitle: str.fingerprintFallbackNote,
                    });
                  }
                }}
              />
            </View>
          </Reveal>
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
          onPress={() => setShowRules((prev) => !prev)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            paddingHorizontal: 14,
            minHeight: 50,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14} medium lines={1}>
              {str.savedRulesTitle}
            </T>
          </View>
          <StatusPill label={`${ruleList.length} · ${hisab.customCategories.length}`} tone="muted" />
          <Animated.View style={{ transform: [{ rotate: rulesSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
            <Icon name="down" size={16} color={c.soft} />
          </Animated.View>
        </Tap>
        {showRules && (
          <Reveal offset={-6} duration={180}>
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
                    onPress={() => {
                      hisab.deleteRule(r.match);
                      onNotify({ kind: 'info', title: 'Rule removed' });
                    }}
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
                          onNotify({ kind: 'success', title: 'Category renamed' });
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
          </Reveal>
        )}
      </Panel>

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
                    onNotify({ kind: 'error', title: `Cannot open ${row.title}` }),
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
