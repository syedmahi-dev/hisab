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
import { QuickClassifyToast } from './src/components/QuickClassifyToast';
import type { PromptItem, QuickAction } from './src/context';
import * as db from './src/db';
import { monthKey } from './src/format';
import { type Lang, LangProvider, useT } from './src/i18n';
import { Icon } from './src/icons';
import { Home } from './src/screens/Home';
import { MoneyList } from './src/screens/MoneyList';
import { Blocked, Reading, Welcome } from './src/screens/Start';
import { AddEntry } from './src/sheets/AddEntry';
import { CheckMessages } from './src/sheets/CheckMessages';
import { Classify } from './src/sheets/Classify';
import { Contact } from './src/sheets/Contact';
import { EntryDetails } from './src/sheets/EntryDetails';
import { Loans } from './src/sheets/Loans';
import { Months } from './src/sheets/Months';
import { PinLock } from './src/sheets/PinLock';
import { type ThemeMode, ThemeProvider, useColors } from './src/theme';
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
  const hisab = useHisab();
  const target = useRef<ComponentRef<typeof View>>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [month, setMonth] = useState<number | null>(() => monthKey(Date.now()));
  const [sheet, setSheet] = useState<Open | null>(null);
  const [locked, setLocked] = useState(() => Boolean(db.getSetting('pin_hash')));
  const [pinFlow, setPinFlow] = useState<'setup' | 'change' | 'disable' | null>(null);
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
    if (item.type === 'due') return;
    const token = hisab.applyQuickClassify(item.entry, action);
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
    phase === 'ready' && !sheet && !pinFlow && !(locked && hisab.pinEnabled) && tab === 'home'
      ? (visibleQueue[0] ?? null)
      : null;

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
      if (pinFlow !== null) return false;
      if (sheet) setSheet(null);
      else if (phase === 'ready' && tab !== 'home') setTab('home');
      else return false;
      return true;
    });
    return () => sub.remove();
  }, [locked, hisab.pinEnabled, pinFlow, sheet, phase, tab]);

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
        {phase === 'ready' && (
          <QuickClassifyToast
            item={activePrompt}
            queueCount={visibleQueue.length}
            undoText={undoState?.text ?? null}
            onAction={handleQuickAction}
            onMore={(item) => {
              if (item.type !== 'due') setSheet({ sheet: 'classify', id: item.entry.id });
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
            onOpenLoans={() => setSheet({ sheet: 'loans' })}
            onClassify={() => setSheet({ sheet: 'classify', id: entry.id })}
            onToggleExcluded={(excluded) => hisab.setExcluded(entry.id, excluded)}
            onEdit={() => setSheet({ sheet: 'add', edit: entry })}
            onDelete={() => {
              if (entry.manual) hisab.remove(entry.manual.id);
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
              setSheet({ sheet: 'entry', id: classifyEntry.id });
            }}
            onClose={() => setSheet({ sheet: 'entry', id: classifyEntry.id })}
          />
        )}
        {sheet?.sheet === 'add' && (
          <AddEntry
            edit={sheet.edit?.manual}
            initialCategory={sheet.edit?.category}
            customCategories={hisab.customCategories}
            entries={entries}
            onSave={(saved, category) => {
              hisab.save(saved, category);
              if (month !== null) setMonth(monthKey(saved.time));
              close();
            }}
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
        {sheet?.sheet === 'check' && <CheckMessages messages={hisab.toCheck} onChoose={hisab.choose} onClose={close} />}
        {sheet?.sheet === 'loans' && (
          <Loans
            openLoans={hisab.loanSummary.openLoans}
            settledLoans={hisab.loanSummary.settledLoans}
            focusId={sheet.focusId}
            onAdd={hisab.saveLoan}
            onSettle={(id, addAmount) => hisab.settleLoan(id, addAmount)}
            onUpdateDue={(loan, dueAt) => hisab.saveLoan({ ...loan, dueAt })}
            onReopen={hisab.reopenLoan}
            onDelete={hisab.deleteLoan}
            onClose={close}
          />
        )}
        {sheet?.sheet === 'contact' && (
          <Contact hisab={hisab} month={month} onRequestPinFlow={setPinFlow} onClose={close} />
        )}
        {pinFlow !== null && (
          <PinLock
            key={pinFlow}
            mode={pinFlow}
            verifyPin={hisab.verifyPin}
            getLockoutUntil={hisab.getPinLockoutUntil}
            recordAttempt={hisab.recordPinResult}
            onSuccess={(pin) => {
              if (pinFlow === 'disable') hisab.clearPin();
              else hisab.setPin(pin);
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
            <Icon name="lock" size={20} color={c.soft} />
          </View>
        )}
        {locked && hisab.pinEnabled && (
          <PinLock
            mode="unlock"
            verifyPin={hisab.verifyPin}
            getLockoutUntil={hisab.getPinLockoutUntil}
            recordAttempt={hisab.recordPinResult}
            biometric={hisab.biometricEnabled}
            onBiometric={() => hisab.authenticateBiometric(str.fingerprintPrompt, str.usePin)}
            onSuccess={() => setLocked(false)}
          />
        )}
      </View>
    </BlurTarget.Provider>
  );
}
