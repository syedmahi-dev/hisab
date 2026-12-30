import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Share, TextInput, View } from 'react-native';
import { LockGlyph } from '../components/LockGlyph';
import type { StatusNotice } from '../components/StatusIsland';
import { developer } from '../developer';
import { money, monthKey, monthShort, plain } from '../format';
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
  onRequestReceiptConsent: () => void;
  onNotify: (notice: Omit<StatusNotice, 'id'>) => void;
  onClose: () => void;
};

function SectionLabel({ children }: { children: string }) {
  return (
    <View style={{ paddingHorizontal: 6, paddingTop: 4 }}>
      <T size={12.5} medium soft>
        {children}
      </T>
    </View>
  );
}

export function Contact({
  hisab,
  month,
  onRequestPinFlow,
  onRequestFingerprintSetup,
  onRequestReceiptConsent,
  onNotify,
  onClose,
}: Props) {
  const c = useColors();
  const str = useT();
  const { mode, setMode } = useThemeMode();
  const { lang, setLang } = useLang();
  const [budgetOpen, setBudgetOpen] = useState(false);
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

  const acc = hisab.accessStatus;
  const formatAgo = (ts: number) => {
    const mins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    return hrs < 24 ? `${hrs}h ago` : `${Math.floor(hrs / 24)}d ago`;
  };
  const accSubtitle = !hisab.accessEnabled
    ? str.receiptReaderOff
    : !acc.connected
      ? str.receiptReaderPaused
      : acc.lastCapturedAt > 0
        ? str.receiptReaderLast(acc.lastApp || 'app', formatAgo(acc.lastCapturedAt))
        : str.receiptReaderWaiting;
  const rows = ROWS.filter((row) => row.text !== '');
  const ruleList = Object.values(hisab.rules);
  const savedTotal = ruleList.length + hisab.customCategories.length;

  const handleSaveBudget = () => {
    const clean = budgetText.trim();
    if (!clean) {
      hisab.setMonthlyBudget(0);
      setBudgetOpen(false);
      onNotify({ kind: 'success', title: 'Budget cleared' });
      return;
    }
    const paisa = amountFrom(clean);
    if (paisa === null) {
      onNotify({ kind: 'error', title: 'Enter a valid amount' });
      return;
    }
    hisab.setMonthlyBudget(paisa);
    setBudgetOpen(false);
    onNotify({ kind: 'success', title: 'Budget saved', subtitle: money(paisa) });
  };

  const scopedEntries =
    month === null ? hisab.entries : hisab.entries.filter((e) => monthKey(e.time) === month);
  const csvScopeLabel = month === null ? str.allTime : monthShort(month);

  const handleShareCsv = async () => {
    const csv = hisab.exportCsv(scopedEntries);
    await Share.share({ message: csv, title: 'Hisab Spreadsheet' });
  };

  const handleCopyBackup = async () => {
    await Clipboard.setStringAsync(hisab.exportBackupJson());
    onNotify({ kind: 'success', title: 'Copy saved', subtitle: 'Ready to paste somewhere safe' });
  };

  const handleShareBackup = async () => {
    await Share.share({ message: hisab.exportBackupJson(), title: 'Hisab Backup' });
  };

  const handleRestoreBackup = async () => {
    const raw = (await Clipboard.getStringAsync()).trim();
    const res = hisab.restoreBackupFromJson(raw);
    onNotify({
      kind: res.ok ? 'success' : 'error',
      title: res.ok ? 'Data restored' : 'Could not restore',
      subtitle: res.message,
    });
  };

  return (
    <Sheet onClose={onClose}>
      {/* Header */}
      <View style={{ gap: 2, paddingHorizontal: 4 }}>
        <T size={22} medium>
          {str.settings}
        </T>
        <T size={12.5} soft>
          {str.storedLocally(developer.version)}
        </T>
      </View>

      {/* Preferences */}
      <View style={{ gap: 8 }}>
        <SectionLabel>{str.sectionPreferences}</SectionLabel>
        <Panel style={{ gap: 14, padding: 14, borderRadius: 24 }}>
          <View style={{ gap: 7 }}>
            <T size={13} soft>
              {str.appearance}
            </T>
            <Segmented options={THEMES} value={mode} onChange={setMode} compact />
          </View>

          <View style={{ gap: 7, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.hair }}>
            <T size={13} soft>
              {str.language}
            </T>
            <Segmented options={LANGS} value={lang} onChange={setLang} compact />
          </View>

          <View style={{ gap: 7, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.hair }}>
            <View style={{ gap: 1 }}>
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
                  title: `${str.promptPosition}: ${next === 'top' ? str.topIsland : str.bottomCard}`,
                });
              }}
              compact
            />
          </View>
        </Panel>
      </View>

      {/* Automatic tracking */}
      <View style={{ gap: 8 }}>
        <SectionLabel>{str.sectionTracking}</SectionLabel>
        <Panel style={{ padding: 14, borderRadius: 24, gap: 12 }}>
          {hisab.canRead && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Tile
                  size={38}
                  tone={
                    hisab.notifAllowed && hisab.notifConnected
                      ? { fg: c.positive, bg: c.positiveSoft }
                      : hisab.notifAllowed
                        ? { fg: c.warning, bg: c.warningSoft }
                        : undefined
                  }
                >
                  <Icon
                    name="chat"
                    size={18}
                    color={
                      hisab.notifAllowed && hisab.notifConnected
                        ? c.positive
                        : hisab.notifAllowed
                          ? c.warning
                          : c.soft
                    }
                  />
                </Tile>
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <T size={14} medium lines={1}>
                    {str.paymentAlerts}
                  </T>
                  <T size={12} soft lines={1}>
                    {hisab.notifAllowed
                      ? hisab.notifConnected
                        ? str.paymentAlertsLive
                        : str.paymentAlertsPaused
                      : str.paymentAlertsOff}
                  </T>
                </View>
                {hisab.notifAllowed && hisab.notifConnected ? (
                  <StatusPill label={str.liveLabel} tone="positive" />
                ) : (
                  <Button
                    small
                    onPress={hisab.notifAllowed ? hisab.reconnectNotifications : hisab.openNotifSettings}
                  >
                    {hisab.notifAllowed ? str.reconnect : str.enable}
                  </Button>
                )}
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingTop: 12,
                  borderTopWidth: 1,
                  borderTopColor: c.hair,
                }}
              >
                <Tile
                  size={38}
                  tone={
                    hisab.accessEnabled && acc.connected
                      ? { fg: c.positive, bg: c.positiveSoft }
                      : hisab.accessEnabled
                        ? { fg: c.warning, bg: c.warningSoft }
                        : undefined
                  }
                >
                  <Icon
                    name="eye"
                    size={18}
                    color={
                      hisab.accessEnabled && acc.connected
                        ? c.positive
                        : hisab.accessEnabled
                          ? c.warning
                          : c.soft
                    }
                  />
                </Tile>
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <T size={14} medium lines={1}>
                    {str.receiptReader}
                  </T>
                  <T size={12} soft lines={2}>
                    {accSubtitle}
                  </T>
                </View>
                <Button
                  small
                  quiet={hisab.accessEnabled && acc.connected}
                  onPress={hisab.accessEnabled ? hisab.openAccessibilitySettings : onRequestReceiptConsent}
                >
                  {hisab.accessEnabled ? (acc.connected ? str.statusOn : str.reconnect) : str.enable}
                </Button>
              </View>
            </>
          )}

          {/* Smart auto-sort toggle */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingTop: 12,
              borderTopWidth: 1,
              borderTopColor: c.hair,
            }}
          >
            <Tile size={38} tone={hisab.mlEnabled ? { fg: c.positive, bg: c.positiveSoft } : undefined}>
              <Icon name="settings" size={18} color={hisab.mlEnabled ? c.positive : c.soft} />
            </Tile>
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <T size={14} medium lines={1}>
                {str.smartSorting}
              </T>
              <T size={12} soft lines={1}>
                {hisab.mlEnabled ? str.smartSortingOn : str.smartSortingOff}
              </T>
            </View>
            <Toggle
              label={str.smartSorting}
              value={hisab.mlEnabled}
              onChange={(next) => {
                hisab.setMlEnabled(next);
                onNotify({
                  kind: 'info',
                  title: next ? str.smartSorting : str.smartSortingOff,
                });
              }}
            />
          </View>

          {/* Monthly budget — calm compact row until tapped */}
          <View
            style={{
              gap: 10,
              paddingTop: hisab.canRead ? 12 : 0,
              borderTopWidth: hisab.canRead ? 1 : 0,
              borderTopColor: c.hair,
            }}
          >
            <Tap
              label={str.monthlyBudget}
              onPress={() => setBudgetOpen((prev) => !prev)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 }}
            >
              <Tile size={38}>
                <Icon name="note" size={18} color={c.ink} />
              </Tile>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <T size={14} medium lines={1}>
                  {str.monthlyBudget}
                </T>
                <T size={12} soft lines={1}>
                  {hisab.monthlyBudget > 0 ? money(hisab.monthlyBudget) : str.monthlyBudgetNone}
                </T>
              </View>
              <Icon name={budgetOpen ? 'down' : 'next'} size={15} color={c.soft} />
            </Tap>

            {budgetOpen && (
              <Reveal offset={-4} duration={180}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TextInput
                    autoFocus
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
                      minHeight: 42,
                      paddingHorizontal: 14,
                      borderRadius: 16,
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
                        setBudgetOpen(false);
                        onNotify({ kind: 'success', title: 'Budget cleared' });
                      }}
                    >
                      {str.clear}
                    </Button>
                  )}
                </View>
              </Reveal>
            )}
          </View>
        </Panel>
      </View>

      {/* Security */}
      <View style={{ gap: 8 }}>
        <SectionLabel>{str.sectionSecurity}</SectionLabel>
        <Panel style={{ gap: 12, padding: 14, borderRadius: 24 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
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
                  gap: 12,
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

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingTop: 12,
              borderTopWidth: 1,
              borderTopColor: c.hair,
            }}
          >
            <Tile size={36} tone={hisab.dbEncrypted ? { fg: c.positive, bg: c.positiveSoft } : undefined}>
              <Icon name="shield" size={18} color={hisab.dbEncrypted ? c.positive : c.soft} />
            </Tile>
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <T size={13.5} medium lines={1}>
                {str.dbEncrypted}
              </T>
              <T size={12} soft lines={1}>
                {hisab.dbEncrypted ? str.dbEncryptedOn : str.dbEncryptedOff}
              </T>
            </View>
            <StatusPill label={hisab.dbEncrypted ? str.safeLabel : str.statusOff} tone={hisab.dbEncrypted ? 'positive' : 'muted'} />
          </View>
        </Panel>
      </View>

      {/* Save a copy */}
      <View style={{ gap: 8 }}>
        <SectionLabel>{str.backupExport}</SectionLabel>
        <Panel style={{ padding: 14, borderRadius: 24, gap: 12 }}>
          <Tap
            label={`${str.exportCsvTitle}, ${str.csvScopeMeta(csvScopeLabel, scopedEntries.length)}`}
            onPress={handleShareCsv}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}
          >
            <Tile size={38}>
              <Icon name="download" size={18} color={c.ink} />
            </Tile>
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <T size={14} medium lines={1}>
                {str.exportCsvTitle}
              </T>
              <T size={12} soft lines={1}>
                {str.csvScopeMeta(csvScopeLabel, scopedEntries.length)}
              </T>
            </View>
            <Icon name="next" size={15} color={c.soft} />
          </Tap>

          <View style={{ gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.hair }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Tile size={38}>
                <Icon name="copy" size={18} color={c.ink} />
              </Tile>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <T size={14} medium lines={1}>
                  {str.fullBackupTitle}
                </T>
                <T size={12} soft lines={2}>
                  {str.fullBackupDesc}
                </T>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button small quiet icon="copy" onPress={handleCopyBackup}>
                  {str.copyBackup}
                </Button>
              </View>
              <View style={{ flex: 1 }}>
                <Button small quiet icon="out" onPress={handleShareBackup}>
                  {str.shareBackup}
                </Button>
              </View>
            </View>
          </View>

          <Tap
            label={`${str.restoreBackupTitle}, ${str.restoreBackupDesc}`}
            onPress={handleRestoreBackup}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              minHeight: 44,
              paddingTop: 12,
              borderTopWidth: 1,
              borderTopColor: c.hair,
            }}
          >
            <Tile size={38}>
              <Icon name="paste" size={18} color={c.ink} />
            </Tile>
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <T size={14} medium lines={1}>
                {str.restoreBackupTitle}
              </T>
              <T size={12} soft lines={2}>
                {str.restoreBackupDesc}
              </T>
            </View>
            <Icon name="next" size={15} color={c.soft} />
          </Tap>
        </Panel>
      </View>

      {/* Saved Rules & Custom Categories */}
      <Panel style={{ borderRadius: 24, overflow: 'hidden' }}>
        <Tap
          label={str.savedRulesTitle}
          onPress={() => setShowRules((prev) => !prev)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            paddingHorizontal: 14,
            minHeight: 52,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14} medium lines={1}>
              {str.savedRulesTitle}
            </T>
          </View>
          {savedTotal > 0 && <StatusPill label={str.savedCount(savedTotal)} tone="muted" />}
          <Animated.View style={{ transform: [{ rotate: rulesSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
            <Icon name="down" size={16} color={c.soft} />
          </Animated.View>
        </Tap>
        {showRules && (
          <Reveal offset={-6} duration={180}>
            <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 8, borderTopWidth: 1, borderTopColor: c.hair, paddingTop: 12 }}>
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
                      hitSlop={8}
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
                            minHeight: 40,
                            paddingHorizontal: 12,
                            borderRadius: 16,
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
                          hitSlop={8}
                          onPress={() => setEditingCat({ id: cat.id, name: cat.name, icon: cat.icon })}
                          style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Icon name="edit" size={15} color={c.soft} />
                        </Tap>
                        <Tap
                          label={`Delete category ${cat.name}`}
                          hitSlop={8}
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
      <View style={{ gap: 8, paddingTop: 2 }}>
        <SectionLabel>{str.aboutDeveloper}</SectionLabel>
        <Panel style={{ gap: 2, padding: 14, borderRadius: 24 }}>
          <T size={14.5} medium>
            {developer.name}
          </T>
          <T size={12.5} soft>
            {str.developerTagline}
          </T>
        </Panel>
        {rows.length > 0 && (
          <Panel style={{ padding: 4, borderRadius: 24 }}>
            {rows.map((row) => (
              <Tap
                key={row.title}
                label={`${row.title}, ${row.text}`}
                onPress={() => {
                  Linking.openURL(row.link).catch(() =>
                    onNotify({ kind: 'error', title: `Cannot open ${row.title}` }),
                  );
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, padding: 8, paddingRight: 12 }}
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
