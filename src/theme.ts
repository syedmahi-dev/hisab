import { createContext, createElement, type ReactNode, useContext } from 'react';
import { useColorScheme } from 'react-native';
import type { Wallet } from './parser';

export type Shares = Record<Wallet, number>;
export type ThemeMode = 'system' | 'light' | 'dark';

// Clean light surfaces with neutral hairline borders and semantic state tokens.
const light = {
  dark: false,
  base: '#F4F5F7',
  ink: '#0B0D12',
  soft: '#636978',
  faint: 'rgba(11,13,18,0.24)',
  panel: '#FFFFFF',
  tile: '#EDEEF2',
  edge: 'rgba(11,13,18,0.08)',
  hair: 'rgba(11,13,18,0.07)',
  fill: 'rgba(11,13,18,0.06)',
  empty: 'rgba(11,13,18,0.09)',
  bubble: '#EDEEF2',
  bar: 'rgba(255,255,255,0.78)',
  sheet: 'rgba(255,255,255,0.82)',
  solid: '#FFFFFF',
  dim: 'rgba(11,13,18,0.26)',
  button: '#0B0D12',
  onButton: '#FFFFFF',
  positive: '#16A34A',
  positiveSoft: 'rgba(22,163,74,0.12)',
  negative: '#DC2626',
  negativeSoft: 'rgba(220,38,38,0.12)',
  warning: '#D97706',
  warningSoft: 'rgba(217,119,6,0.13)',
  info: '#2563EB',
  infoSoft: 'rgba(37,99,235,0.12)',
  bkash: '#E8317F',
  nagad: '#E57200',
  rocket: '#7A5AF8',
  bank: '#5E6B80',
  cash: '#7C8598',
};

// Pitch-black OLED dark mode with frosted glass reserved for floating chrome.
const dark: typeof light = {
  dark: true,
  base: '#000000',
  ink: '#F5F5F7',
  soft: '#8E8E93',
  faint: 'rgba(255,255,255,0.26)',
  panel: '#0E0E10',
  tile: '#17171B',
  edge: 'rgba(255,255,255,0.09)',
  hair: 'rgba(255,255,255,0.08)',
  fill: 'rgba(255,255,255,0.08)',
  empty: 'rgba(255,255,255,0.11)',
  bubble: '#17171B',
  bar: 'rgba(14,14,16,0.74)',
  sheet: 'rgba(14,14,16,0.78)',
  solid: '#111114',
  dim: 'rgba(0,0,0,0.58)',
  button: '#F5F5F7',
  onButton: '#000000',
  positive: '#30D158',
  positiveSoft: 'rgba(48,209,88,0.14)',
  negative: '#FF453A',
  negativeSoft: 'rgba(255,69,58,0.14)',
  warning: '#FF9F0A',
  warningSoft: 'rgba(255,159,10,0.14)',
  info: '#0A84FF',
  infoSoft: 'rgba(10,132,255,0.14)',
  bkash: '#FF5FA2',
  nagad: '#FFA24D',
  rocket: '#9B82FF',
  bank: '#98A2B3',
  cash: '#8E8E93',
};

type ThemeCtx = { mode: ThemeMode; setMode: (mode: ThemeMode) => void };
const ThemeContext = createContext<ThemeCtx>({ mode: 'system', setMode: () => {} });

export function ThemeProvider({ mode, setMode, children }: { mode: ThemeMode; setMode: (mode: ThemeMode) => void; children: ReactNode }) {
  return createElement(ThemeContext.Provider, { value: { mode, setMode } }, children);
}

export const useThemeMode = () => useContext(ThemeContext);

export function useColors() {
  const { mode } = useContext(ThemeContext);
  const system = useColorScheme();
  const isDark = mode === 'dark' || (mode === 'system' && system === 'dark');
  return isDark ? dark : light;
}

export const WALLETS: Wallet[] = ['bkash', 'nagad', 'rocket', 'bank', 'cash'];
export const WALLET_NAMES: Record<Wallet, string> = {
  bkash: 'bKash',
  nagad: 'Nagad',
  rocket: 'Rocket',
  bank: 'Bank',
  cash: 'Cash',
};

// Muted, real-world semantic icon tones (flat soft fill + crisp icon, zero gradients).
const ICON_TONES: Record<string, { light: string; dark: string; bgLight: string; bgDark: string }> = {
  food: { light: '#B45309', dark: '#FBBF24', bgLight: 'rgba(217,119,6,0.12)', bgDark: 'rgba(251,191,36,0.14)' },
  basket: { light: '#15803D', dark: '#4ADE80', bgLight: 'rgba(22,163,74,0.12)', bgDark: 'rgba(74,222,128,0.14)' },
  home: { light: '#4338CA', dark: '#818CF8', bgLight: 'rgba(79,70,229,0.11)', bgDark: 'rgba(129,140,248,0.15)' },
  power: { light: '#C2410C', dark: '#FB923C', bgLight: 'rgba(234,88,12,0.12)', bgDark: 'rgba(251,146,60,0.14)' },
  gas: { light: '#C2410C', dark: '#FB923C', bgLight: 'rgba(234,88,12,0.12)', bgDark: 'rgba(251,146,60,0.14)' },
  water: { light: '#0369A1', dark: '#38BDF8', bgLight: 'rgba(2,132,199,0.12)', bgDark: 'rgba(56,189,248,0.14)' },
  globe: { light: '#0F766E', dark: '#2DD4BF', bgLight: 'rgba(13,148,136,0.12)', bgDark: 'rgba(45,212,191,0.14)' },
  phone: { light: '#1D4ED8', dark: '#60A5FA', bgLight: 'rgba(37,99,235,0.11)', bgDark: 'rgba(96,165,250,0.14)' },
  wifi: { light: '#1D4ED8', dark: '#60A5FA', bgLight: 'rgba(37,99,235,0.11)', bgDark: 'rgba(96,165,250,0.14)' },
  ride: { light: '#0E7490', dark: '#22D3EE', bgLight: 'rgba(8,145,178,0.12)', bgDark: 'rgba(34,211,238,0.14)' },
  parcel: { light: '#BE123C', dark: '#FB7185', bgLight: 'rgba(225,29,72,0.11)', bgDark: 'rgba(251,113,133,0.14)' },
  shop: { light: '#BE123C', dark: '#FB7185', bgLight: 'rgba(225,29,72,0.11)', bgDark: 'rgba(251,113,133,0.14)' },
  health: { light: '#B91C1C', dark: '#F87171', bgLight: 'rgba(220,38,38,0.11)', bgDark: 'rgba(248,113,113,0.14)' },
  school: { light: '#6D28D9', dark: '#A78BFA', bgLight: 'rgba(124,58,237,0.11)', bgDark: 'rgba(167,139,250,0.15)' },
  play: { light: '#BE185D', dark: '#F472B6', bgLight: 'rgba(219,39,119,0.11)', bgDark: 'rgba(244,114,182,0.14)' },
  user: { light: '#475569', dark: '#94A3B8', bgLight: 'rgba(71,85,105,0.11)', bgDark: 'rgba(148,163,184,0.14)' },
  loan: { light: '#A16207', dark: '#EAB308', bgLight: 'rgba(202,138,4,0.12)', bgDark: 'rgba(234,179,8,0.14)' },
  note: { light: '#047857', dark: '#34D399', bgLight: 'rgba(5,150,105,0.12)', bgDark: 'rgba(52,211,153,0.14)' },
  in: { light: '#16A34A', dark: '#30D158', bgLight: 'rgba(22,163,74,0.12)', bgDark: 'rgba(48,209,88,0.14)' },
  out: { light: '#475569', dark: '#A1A1AA', bgLight: 'rgba(71,85,105,0.10)', bgDark: 'rgba(161,161,170,0.13)' },
  tocheck: { light: '#D97706', dark: '#FF9F0A', bgLight: 'rgba(217,119,6,0.13)', bgDark: 'rgba(255,159,10,0.14)' },
  smsoff: { light: '#D97706', dark: '#FF9F0A', bgLight: 'rgba(217,119,6,0.13)', bgDark: 'rgba(255,159,10,0.14)' },
  cameback: { light: '#2563EB', dark: '#0A84FF', bgLight: 'rgba(37,99,235,0.12)', bgDark: 'rgba(10,132,255,0.14)' },
};

export function iconTone(icon: string, isDark: boolean): { fg: string; bg: string } {
  const entry = ICON_TONES[icon];
  if (entry) return { fg: isDark ? entry.dark : entry.light, bg: isDark ? entry.bgDark : entry.bgLight };
  return {
    fg: isDark ? dark.ink : light.ink,
    bg: isDark ? dark.tile : light.tile,
  };
}
