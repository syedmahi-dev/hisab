import { AnekBangla_500Medium } from '@expo-google-fonts/anek-bangla/500Medium';
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { BlurTargetView } from 'expo-blur';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Animated, AppState, BackHandler, Easing, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as db from './src/db';
import { monthKey } from './src/format';
import { type Lang, LangProvider } from './src/i18n';
import { Home } from './src/screens/Home';
import { MoneyList } from './src/screens/MoneyList';
import { Blocked, Reading, Welcome } from './src/screens/Start';
import { AddEntry } from './src/sheets/AddEntry';
import { CheckMessages } from './src/sheets/CheckMessages';
import { Classify } from './src/sheets/Classify';
import { Contact } from './src/sheets/Contact';
import { EntryDetails } from './src/sheets/EntryDetails';
import { Months } from './src/sheets/Months';
import { PinLock } from './src/sheets/PinLock';
import { type ThemeMode, ThemeProvider, useColors } from './src/theme';
import { BlurTarget, type Tab, TabBar, TopScrim } from './src/ui';
import { type Open, type ScreenProps, useHisab } from './src/useHisab';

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
  const hisab = useHisab();
  const target = useRef<ComponentRef<typeof View>>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [month, setMonth] = useState<number | null>(() => monthKey(Date.now()));
  const [sheet, setSheet] = useState<Open | null>(null);
  const [locked, setLocked] = useState(() => Boolean(db.getSetting('pin_hash')));
  const bgAt = useRef<number | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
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
  const close = () => setSheet(null);
  const { phase, entries } = hisab;

  const tabFade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    tabFade.setValue(0);
    Animated.timing(tabFade, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [tab, tabFade]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.base).catch(() => {});
  }, [c.base]);

  // The back button closes a sheet first, then goes to Home, then leaves the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheet) setSheet(null);
      else if (phase === 'ready' && tab !== 'home') setTab('home');
      else return false;
      return true;
    });
    return () => sub.remove();
  }, [sheet, phase, tab]);

  const shares = null;
  void shares;

  const props: ScreenProps = {
    hisab,
    month,
    setMonth,
    open: setSheet,
    onOpenCategory: (categoryId) => {
      setFocusCategory(categoryId ?? null);
      setTab('out');
    },
  };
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
            <Animated.View
              key={tab}
              style={{
                flex: 1,
                opacity: tabFade.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }),
                transform: [{ translateY: tabFade.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }],
              }}
            >
              {tab === 'home' ? (
                <Home {...props} />
              ) : (
                <MoneyList
                  direction={tab}
                  {...props}
                  focusCategory={tab === 'out' ? focusCategory : undefined}
                  onClearFocus={() => setFocusCategory(undefined)}
                />
              )}
            </Animated.View>
          )}
        </BlurTargetView>

        {phase === 'ready' && <TopScrim />}
        {phase === 'ready' && <TabBar tab={tab} onTab={setTab} onAdd={() => setSheet({ sheet: 'add' })} />}

        {entry && (
          <EntryDetails
            key={entry.id}
            entry={entry}
            customCategories={hisab.customCategories}
            classifier={hisab.classifier}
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
        {sheet?.sheet === 'contact' && <Contact hisab={hisab} month={month} onClose={close} />}
        {locked && hisab.pinEnabled && (
          <PinLock mode="unlock" verifyPin={hisab.verifyPin} onSuccess={() => setLocked(false)} />
        )}
      </View>
    </BlurTarget.Provider>
  );
}
