import { AnekBangla_500Medium } from '@expo-google-fonts/anek-bangla/500Medium';
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { BlurTargetView } from 'expo-blur';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, BackHandler, Easing, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LockGlyph } from './src/components/LockGlyph';
import { QuickClassifyToast } from './src/components/QuickClassifyToast';
import { StatusIsland, type StatusNotice } from './src/components/StatusIsland';
import type { PromptItem, QuickAction } from './src/context';
import * as db from './src/db';
import { monthKey, money, readable, shortDay } from './src/format';
import { type Lang, LangProvider, useT } from './src/i18n';
import { defaultAccountScope, KIND_NAMES } from './src/parser';
import { Home } from './src/screens/Home';
import { MoneyList } from './src/screens/MoneyList';
import { Blocked, Reading, Welcome } from './src/screens/Start';
import { AddEntry } from './src/sheets/AddEntry';
import { CheckMessages } from './src/sheets/CheckMessages';
import { Classify } from './src/sheets/Classify';
import { Contact } from './src/sheets/Contact';
import { ReceiptConsent } from './src/sheets/ReceiptConsent';
import { RenameAccount } from './src/sheets/RenameAccount';
import { EntryDetails } from './src/sheets/EntryDetails';
import { FingerprintSetup } from './src/sheets/FingerprintSetup';
import { Loans } from './src/sheets/Loans';
import { Months } from './src/sheets/Months';
import { PinLock } from './src/sheets/PinLock';
import { type ThemeMode, ThemeProvider, useColors, WALLET_NAMES } from './src/theme';
import { BlurTarget, Logo, type Tab, TabBar, TopScrim } from './src/ui';
import { type Open, type UndoToken, useHisab } from './src/useHisab';

SplashScreen.preventAutoHideAsync();

function readTheme(): ThemeMode {
  const saved = db.getSetting('theme');
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

function readLang(): Lang {
  return db.getSetting('lang') === 'bn' ? 'bn' : 'en';
}

export default function App() {
  const [ready, error] = useFonts({ Geist_400Regular, Geist_500Medium, AnekBangla_500Medium });
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readTheme);
  const [lang, setLangState] = useState<Lang>(readLang);
  const setThemeMode = (next: ThemeMode) => {
    db.setSetting('theme', next);
    setThemeModeState(next);
  };
  const setLang = (next: Lang) => {
    db.setSetting('lang', next);
    setLangState(next);
  };
  useEffect(() => {
    if (ready || error) SplashScreen.hideAsync();
  }, [ready, error]);
  if (!ready && !error) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider mode={themeMode} setMode={setThemeMode}>
        <LangProvider lang={lang} setLang={setLang}>
          <Main />
        </LangProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Main() {
  const c = useColors();
  const str = useT();
  const [notice, setNotice] = useState<StatusNotice | null>(null);
  const [islandExpanded, setIslandExpanded] = useState(false);
  const noticeSeq = useRef(0);
  const notify = useCallback((next: Omit<StatusNotice, 'id'>) => {
    noticeSeq.current += 1;
    setNotice({ ...next, id: noticeSeq.current });
  }, []);
  const clearNotice = useCallback(() => setNotice(null), []);
  const [sheet, setSheet] = useState<Open | null>(null);
  const hisab = useHisab({
    onNewEntries: (added) => {
      if (added.length === 1) {
        const e = added[0];
        const isIn = e.direction === 'in';
        notify({
          kind: isIn ? 'txIn' : 'txOut',
          title: `${KIND_NAMES[e.kind]} · ${isIn ? '+' : '-'}${money(e.amount)}`,
          subtitle: `${readable(e.name)} · ${WALLET_NAMES[e.wallet]}`,
          duration: 4200,
          action: {
            label: 'View',
            primary: true,
            onPress: () => setSheet({ sheet: 'entry', id: e.id }),
          },
        });
      } else if (added.length > 1) {
        notify({
          kind: 'info',
          title: `${added.length} new transactions`,
          subtitle: 'Updated from SMS & notifications',
          duration: 3400,
        });
      }
    },
    onRefreshDone: (addedCount) => {
      if (addedCount === 0) {
        notify({ kind: 'info', title: 'Up to date', duration: 1650 });
      }
    },
  });
  const target = useRef<ComponentRef<typeof View>>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [month, setMonth] = useState<number | null>(() => monthKey(Date.now()));
  const [locked, setLocked] = useState(() => Boolean(db.getSetting('pin_hash')));
  const [pinFlow, setPinFlow] = useState<'setup' | 'change' | 'disable' | null>(null);
  const [bioSetupOpen, setBioSetupOpen] = useState(false);
  const [appState, setAppState] = useState(AppState.currentState);
  const [undoState, setUndoState] = useState<{ text: string; token: UndoToken } | null>(null);
  const [dismissCount, setDismissCount] = useState(0);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bgAt = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    };
  }, []);

  const handleQuickAction = (item: PromptItem, action: QuickAction) => {
    if (item.type === 'due' || item.type === 'addPing') return;
    const token = hisab.applyQuickClassify(item.entry, action);
    setIslandExpanded(false);
    if (hisab.promptPosition === 'top') {
      notify({
        kind: 'success',
        title: `Saved as ${action.label}`,
        duration: 4200,
        action: {
          label: 'Undo',
          primary: true,
          onPress: () => {
            hisab.undoQuickAction(token);
            notify({ kind: 'info', title: 'Undone', duration: 1650 });
          },
        },
      });
      return;
    }
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndoState({ text: `Saved as ${action.label}`, token });
    undoTimer.current = setTimeout(() => setUndoState(null), 4000);
  };

  const handleQuickUndo = () => {
    if (!undoState) return;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    hisab.undoQuickAction(undoState.token);
    setUndoState(null);
  };

  const handleQuickDismiss = (item: PromptItem) => {
    hisab.dismissPrompt(item.key);
    if (item.type === 'classify') setDismissCount((n) => n + 1);
  };

  const { phase, entries } = hisab;
  const visibleQueue =
    dismissCount >= 2
      ? hisab.promptQueue.filter((q) => q.type !== 'classify')
      : hisab.promptQueue;
  const activePrompt =
    phase === 'ready' && !sheet && !pinFlow && !bioSetupOpen && !(locked && hisab.pinEnabled) && tab === 'home'
      ? (visibleQueue[0] ?? null)
      : null;

  useEffect(() => {
    if (!activePrompt || hisab.promptPosition !== 'top') {
      setIslandExpanded(false);
    }
  }, [activePrompt, hisab.promptPosition]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setAppState(state);
      if (state === 'background' || state === 'inactive') {
        if (bgAt.current === null) bgAt.current = Date.now();
      } else if (state === 'active') {
        if (hisab.pinEnabled && bgAt.current !== null && Date.now() - bgAt.current > 10000) {
          setLocked(true);
        }
        bgAt.current = null;
      }
    });
    return () => sub.remove();
  }, [hisab.pinEnabled]);
  const [focusCategory, setFocusCategory] = useState<string | null | undefined>(undefined);
  const [mountedTabs, setMountedTabs] = useState<Record<Tab, boolean>>({ home: true, in: false, out: false });
  const close = useCallback(() => setSheet(null), []);
  const openSheet = useCallback((next: Open) => setSheet(next), []);
  const onOpenCategory = useCallback((categoryId?: string) => {
    setFocusCategory(categoryId ?? null);
    setTab('out');
  }, []);
  const onClearFocus = useCallback(() => setFocusCategory(undefined), []);

  const homeOp = useRef(new Animated.Value(1)).current;
  const inOp = useRef(new Animated.Value(0)).current;
  const outOp = useRef(new Animated.Value(0)).current;
  const tabOp = useRef<Record<Tab, Animated.Value>>({ home: homeOp, in: inOp, out: outOp }).current;

  useEffect(() => {
    if (phase !== 'ready') return;
    let cancelled = false;
    let frame: number | null = null;
    const timer = setTimeout(() => {
      frame = requestAnimationFrame(() => {
        if (!cancelled) {
          setMountedTabs((prev) => (prev.in && prev.out ? prev : { home: true, in: true, out: true }));
        }
      });
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [phase]);

  useEffect(() => {
    setMountedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
    const anim = Animated.parallel([
      Animated.timing(homeOp, {
        toValue: tab === 'home' ? 1 : 0,
        duration: 130,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(inOp, {
        toValue: tab === 'in' ? 1 : 0,
        duration: 130,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(outOp, {
        toValue: tab === 'out' ? 1 : 0,
        duration: 130,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [tab, homeOp, inOp, outOp]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.base).catch(() => {});
  }, [c.base]);

  // The back button closes a sheet first, then goes to Home, then leaves the app.
  // When locked or in a PIN flow, never mutate tabs or sheets underneath.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (locked && hisab.pinEnabled) return false;
      if (pinFlow !== null || bioSetupOpen) return false;
      if (islandExpanded) setIslandExpanded(false);
      else if (sheet) setSheet(null);
      else if (phase === 'ready' && tab !== 'home') setTab('home');
      else return false;
      return true;
    });
    return () => sub.remove();
  }, [locked, hisab.pinEnabled, pinFlow, bioSetupOpen, islandExpanded, sheet, phase, tab]);

  const entry = sheet?.sheet === 'entry' ? entries.find((e) => e.id === sheet.id) : undefined;
  const classifyEntry = sheet?.sheet === 'classify' ? entries.find((e) => e.id === sheet.id) : undefined;

  return (
    <BlurTarget.Provider value={target}>
      <View style={{ flex: 1, backgroundColor: c.base }}>
        <StatusBar style={c.dark ? 'light' : 'dark'} />
        <BlurTargetView ref={target} style={{ flex: 1, backgroundColor: c.base }}>
          {phase === 'welcome' && <Welcome canRead={hisab.canRead} onAllow={hisab.allow} onSkip={hisab.skip} />}
          {phase === 'blocked' && <Blocked onRetry={hisab.allow} onSkip={hisab.skip} />}
          {phase === 'reading' && <Reading {...hisab.progress} />}
          {phase === 'ready' && (
            <View style={{ flex: 1 }}>
              {mountedTabs.home && (
                <Animated.View
                  pointerEvents={tab === 'home' ? 'auto' : 'none'}
                  accessibilityElementsHidden={tab !== 'home'}
                  importantForAccessibility={tab === 'home' ? 'yes' : 'no-hide-descendants'}
                  style={[StyleSheet.absoluteFill, { opacity: tabOp.home }]}
                >
                  <Home
                    hisab={hisab}
                    month={month}
                    setMonth={setMonth}
                    open={openSheet}
                    onOpenCategory={onOpenCategory}
                  />
                </Animated.View>
              )}
              {mountedTabs.in && (
                <Animated.View
                  pointerEvents={tab === 'in' ? 'auto' : 'none'}
                  accessibilityElementsHidden={tab !== 'in'}
                  importantForAccessibility={tab === 'in' ? 'yes' : 'no-hide-descendants'}
                  style={[StyleSheet.absoluteFill, { opacity: tabOp.in }]}
                >
                  <MoneyList
                    direction="in"
                    hisab={hisab}
                    month={month}
                    setMonth={setMonth}
                    open={openSheet}
                  />
                </Animated.View>
              )}
              {mountedTabs.out && (
                <Animated.View
                  pointerEvents={tab === 'out' ? 'auto' : 'none'}
                  accessibilityElementsHidden={tab !== 'out'}
                  importantForAccessibility={tab === 'out' ? 'yes' : 'no-hide-descendants'}
                  style={[StyleSheet.absoluteFill, { opacity: tabOp.out }]}
                >
                  <MoneyList
                    direction="out"
                    hisab={hisab}
                    month={month}
                    setMonth={setMonth}
                    open={openSheet}
                    focusCategory={focusCategory}
                    onClearFocus={onClearFocus}
                  />
                </Animated.View>
              )}
            </View>
          )}
        </BlurTargetView>

        {phase === 'ready' && <TopScrim />}
        {phase === 'ready' && hisab.promptPosition === 'bottom' && (
          <QuickClassifyToast
            item={activePrompt}
            queueCount={visibleQueue.length}
            undoText={undoState?.text ?? null}
            onAction={handleQuickAction}
            onMore={(item) => {
              if (item.type === 'addPing') {
                setSheet({
                  sheet: 'add',
                  prefill: {
                    wallet: item.ping.wallet,
                    kind: item.ping.kind,
                    direction: item.ping.direction,
                    time: item.ping.time,
                    pingKey: item.key,
                  },
                });
              } else if (item.type !== 'due') {
                setSheet({ sheet: 'classify', id: item.entry.id });
              }
            }}
            onDismiss={handleQuickDismiss}
            onOpenLoans={(loanId) => setSheet({ sheet: 'loans', focusId: loanId })}
            onUndo={handleQuickUndo}
          />
        )}
        {phase === 'ready' && <TabBar tab={tab} onTab={setTab} onAdd={() => setSheet({ sheet: 'add' })} />}

        {entry && (
          <EntryDetails
            key={entry.id}
            entry={entry}
            customCategories={hisab.customCategories}
            classifier={hisab.classifier}
            loanTag={hisab.loanTags[entry.id]}
            accounts={hisab.accounts}
            accountLabels={hisab.accountLabels}
            defaultAccounts={hisab.defaultAccounts}
            onSelectAccount={(accountKey) => hisab.setEntryAccount(entry.id, accountKey)}
            onSetDefaultAccount={hisab.setDefaultAccount}
            onOpenLoans={() => setSheet({ sheet: 'loans' })}
            onClassify={() => setSheet({ sheet: 'classify', id: entry.id })}
            onToggleExcluded={(excluded) => hisab.setExcluded(entry.id, excluded)}
            onNotify={notify}
            onEdit={() => setSheet({ sheet: 'add', edit: entry })}
            onDelete={() => {
              if (entry.manual) hisab.remove(entry.manual.id);
              notify({ kind: 'info', title: 'Entry deleted' });
              close();
            }}
            onClose={close}
          />
        )}
        {classifyEntry && (
          <Classify
            key={`cl_${classifyEntry.id}`}
            entry={classifyEntry}
            rule={hisab.rules[classifyEntry.rawName.toLowerCase()]}
            customCategories={hisab.customCategories}
            onAddCategory={hisab.addCategory}
            onRenameCategory={hisab.renameCategory}
            onRemoveCategory={hisab.removeCategory}
            onSave={(opts) => {
              hisab.classify({ entry: classifyEntry, ...opts });
              notify({ kind: 'success', title: 'Classification saved' });
              setSheet({ sheet: 'entry', id: classifyEntry.id });
            }}
            onNotify={notify}
            onClose={() => setSheet({ sheet: 'entry', id: classifyEntry.id })}
          />
        )}
        {sheet?.sheet === 'add' && (
          <AddEntry
            edit={sheet.edit?.manual}
            prefill={sheet.prefill}
            initialCategory={sheet.edit?.category}
            customCategories={hisab.customCategories}
            entries={entries}
            accounts={hisab.accounts}
            accountLabels={hisab.accountLabels}
            defaultAccounts={hisab.defaultAccounts}
            onSave={(saved, category) => {
              const savedId = hisab.save(saved, category);
              if (sheet.prefill?.pingKey) hisab.dismissPrompt(sheet.prefill.pingKey);
              if (month !== null) setMonth(monthKey(saved.time));
              if (saved.id) {
                notify({ kind: 'success', title: 'Changes saved', subtitle: money(saved.amount) });
              } else {
                const isIn = saved.direction === 'in';
                notify({
                  kind: isIn ? 'txIn' : 'txOut',
                  title: `${isIn ? '+' : '-'}${money(saved.amount)} saved`,
                  subtitle: saved.name,
                  duration: 3800,
                  action: {
                    label: 'View',
                    primary: true,
                    onPress: () => setSheet({ sheet: 'entry', id: `h${savedId}` }),
                  },
                });
              }
              close();
            }}
            onNotify={notify}
            onClose={close}
          />
        )}
        {sheet?.sheet === 'months' && (
          <Months
            entries={entries}
            month={month}
            onPick={(next) => {
              setMonth(next);
              close();
            }}
            onClose={close}
          />
        )}
        {sheet?.sheet === 'check' && (
          <CheckMessages
            messages={hisab.toCheck}
            onChoose={(id, choice) => {
              const wasLast = hisab.toCheck.length <= 1;
              hisab.choose(id, choice);
              const label =
                choice === 'skip'
                  ? 'Message hidden'
                  : `Marked as ${choice === 'cashout' ? 'Cash out' : choice.charAt(0).toUpperCase() + choice.slice(1)}`;
              notify({
                kind: choice === 'skip' && !wasLast ? 'info' : 'success',
                title: wasLast ? 'All caught up' : label,
                subtitle: wasLast ? label : undefined,
              });
            }}
            onClose={close}
          />
        )}
        {sheet?.sheet === 'loans' && (
          <Loans
            openLoans={hisab.loanSummary.openLoans}
            settledLoans={hisab.loanSummary.settledLoans}
            focusId={sheet.focusId}
            onAdd={(input) => {
              hisab.saveLoan(input);
              notify({
                kind: 'success',
                title: input.kind === 'lent' ? 'Added to Pabo' : 'Added to Dibo',
                subtitle: `${readable(input.personName)} · ${money(input.amount)}`,
              });
            }}
            onSettle={(id, addAmount) => {
              const loan = hisab.loanSummary.openLoans.find((l) => l.id === id);
              hisab.settleLoan(id, addAmount);
              if (loan) {
                const remaining = Math.max(0, loan.amount - loan.settledAmount);
                const full = addAmount >= remaining;
                notify({
                  kind: 'success',
                  title: full
                    ? loan.kind === 'lent'
                      ? 'Marked returned'
                      : 'Marked paid back'
                    : `${money(addAmount)} recorded`,
                  subtitle: readable(loan.personName),
                });
              }
            }}
            onUpdateDue={(loan, dueAt) => {
              hisab.saveLoan({ ...loan, dueAt });
              notify({
                kind: 'info',
                title: dueAt ? `Due ${shortDay(dueAt)}` : 'Due date cleared',
                subtitle: readable(loan.personName),
              });
            }}
            onReopen={(id) => {
              hisab.reopenLoan(id);
              notify({ kind: 'info', title: 'Moved back to open' });
            }}
            onDelete={(id) => {
              hisab.deleteLoan(id);
              notify({ kind: 'info', title: 'Record deleted' });
            }}
            onClose={close}
          />
        )}
        {sheet?.sheet === 'contact' && (
          <Contact
            hisab={hisab}
            month={month}
            onRequestPinFlow={setPinFlow}
            onRequestFingerprintSetup={() => setBioSetupOpen(true)}
            onRequestReceiptConsent={() => openSheet({ sheet: 'consent' })}
            onNotify={notify}
            onClose={close}
          />
        )}
        {sheet?.sheet === 'account' && (() => {
          const acct = hisab.accounts.find((a) => a.key === sheet.key);
          const isIncluded = !hisab.hiddenAccounts.includes(sheet.key);
          const scope = acct ? defaultAccountScope(acct) : sheet.key;
          const sameScopeCount = acct
            ? hisab.accounts.filter((a) => !a.isCard && defaultAccountScope(a) === scope).length
            : 0;
          const isDefApp = hisab.defaultAccounts[scope] === sheet.key;
          return (
            <RenameAccount
              accountKey={sheet.key}
              defaultLabel={sheet.defaultLabel}
              currentLabel={hisab.accountLabels[sheet.key] ?? ''}
              isCard={acct?.isCard}
              includedInTotal={isIncluded}
              canSetDefault={Boolean(acct && !acct.isCard && sameScopeCount > 1)}
              isDefaultApp={isDefApp}
              onSave={(label, nextIncluded, nextDefault) => {
                hisab.setAccountLabel(sheet.key, label);
                if (!acct?.isCard && nextIncluded !== isIncluded) {
                  hisab.setAccountIncluded(sheet.key, nextIncluded);
                }
                if (acct && !acct.isCard && sameScopeCount > 1 && nextDefault !== isDefApp) {
                  hisab.setDefaultAccount(scope, nextDefault ? sheet.key : null);
                }
                notify({ kind: 'success', title: label ? `Renamed to ${label}` : 'Account updated' });
              }}
              onClose={close}
            />
          );
        })()}
        {sheet?.sheet === 'consent' && (
          <ReceiptConsent
            onAgree={() => {
              close();
              hisab.openAccessibilitySettings();
            }}
            onClose={close}
          />
        )}
        {bioSetupOpen && (
          <FingerprintSetup
            onVerify={hisab.authenticateBiometric}
            onEnabled={() => {
              hisab.setBiometricEnabled(true);
              setBioSetupOpen(false);
              notify({
                kind: 'fingerprintOn',
                title: str.fingerprintReadyTitle,
                subtitle: str.fingerprintFallbackNote,
              });
            }}
            onCancel={() => setBioSetupOpen(false)}
          />
        )}
        {pinFlow !== null && (
          <PinLock
            key={pinFlow}
            mode={pinFlow}
            verifyPin={hisab.verifyPin}
            getLockoutUntil={hisab.getPinLockoutUntil}
            recordAttempt={hisab.recordPinResult}
            onSuccess={(pin) => {
              if (pinFlow === 'disable') {
                hisab.clearPin();
                notify({ kind: 'unlock', title: str.pinRemovedDone });
              } else {
                hisab.setPin(pin);
                notify({
                  kind: 'lock',
                  title: pinFlow === 'change' ? str.pinUpdatedDone : str.pinEnabledDone,
                });
              }
              setPinFlow(null);
            }}
            onCancel={() => setPinFlow(null)}
          />
        )}
        {hisab.pinEnabled && appState !== 'active' && !locked && (
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: c.base,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 14,
              },
            ]}
          >
            <Logo size={54} />
            <LockGlyph unlocked={false} size={22} color={c.soft} />
          </View>
        )}
        {locked && hisab.pinEnabled && (
          <PinLock
            mode="unlock"
            verifyPin={hisab.verifyPin}
            getLockoutUntil={hisab.getPinLockoutUntil}
            recordAttempt={hisab.recordPinResult}
            biometric={hisab.biometricEnabled}
            onBiometric={async () => (await hisab.authenticateBiometric(str.fingerprintPrompt, str.usePin)) === 'success'}
            onSuccess={() => {
              setLocked(false);
              notify({ kind: 'unlock', title: str.unlockedDone });
            }}
          />
        )}
        <StatusIsland
          notice={notice}
          onDismissNotice={clearNotice}
          prompt={hisab.promptPosition === 'top' ? activePrompt : null}
          queueCount={visibleQueue.length}
          expanded={islandExpanded}
          onExpandedChange={setIslandExpanded}
          onPromptAction={handleQuickAction}
          onPromptMore={(item) => {
            if (item.type === 'addPing') {
              setSheet({
                sheet: 'add',
                prefill: {
                  wallet: item.ping.wallet,
                  kind: item.ping.kind,
                  direction: item.ping.direction,
                  time: item.ping.time,
                  pingKey: item.key,
                },
              });
            } else if (item.type !== 'due') {
              setSheet({ sheet: 'classify', id: item.entry.id });
            }
          }}
          onPromptDismiss={handleQuickDismiss}
          onOpenLoans={(loanId) => setSheet({ sheet: 'loans', focusId: loanId })}
        />
      </View>
    </BlurTarget.Provider>
  );
}
