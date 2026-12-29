import { useColorScheme } from 'react-native';
import type { Wallet } from './parser';

export type Shares = Record<Wallet, number>;

// One rule: pink, orange and violet only ever mean bKash, Nagad and Rocket.
const light = {
  dark: false,
  base: '#EBEEF4',
  ink: '#0E1320',
  soft: '#555E71',
  faint: 'rgba(14,19,32,0.28)',
  panel: 'rgba(255,255,255,0.56)',
  tile: 'rgba(255,255,255,0.74)',
  edge: 'rgba(255,255,255,0.90)',
  hair: 'rgba(14,19,32,0.08)',
  fill: 'rgba(14,19,32,0.08)',
  empty: 'rgba(14,19,32,0.10)',
  bubble: 'rgba(255,255,255,0.62)',
  bar: 'rgba(250,251,254,0.68)',
  sheet: 'rgba(248,250,254,0.68)',
  solid: 'rgba(247,249,253,0.96)',
  dim: 'rgba(14,19,32,0.22)',
  button: '#0E1320',
  onButton: '#FFFFFF',
  glow: 0.62,
  bkash: '#E8317F',
  nagad: '#E57200',
  rocket: '#7A5AF8',
  bank: '#5E6B80',
  cash: '#7C8598',
};

const dark: typeof light = {
  dark: true,
  base: '#090B11',
  ink: '#F3F5F9',
  soft: '#A6AEBE',
  faint: 'rgba(255,255,255,0.30)',
  panel: 'rgba(255,255,255,0.075)',
  tile: 'rgba(255,255,255,0.13)',
  edge: 'rgba(255,255,255,0.14)',
  hair: 'rgba(255,255,255,0.08)',
  fill: 'rgba(255,255,255,0.13)',
  empty: 'rgba(255,255,255,0.13)',
  bubble: 'rgba(255,255,255,0.08)',
  bar: 'rgba(22,25,35,0.66)',
  sheet: 'rgba(22,25,36,0.68)',
  solid: 'rgba(26,29,40,0.97)',
  dim: 'rgba(0,0,0,0.44)',
  button: '#F3F5F9',
  onButton: '#0E1320',
  glow: 0.46,
  bkash: '#FF5FA2',
  nagad: '#FFA24D',
  rocket: '#9B82FF',
  bank: '#B0BACB',
  cash: '#98A1B3',
};

export const useColors = () => (useColorScheme() === 'dark' ? dark : light);
export const WALLETS: Wallet[] = ['bkash', 'nagad', 'rocket', 'bank', 'cash'];
export const WALLET_NAMES: Record<Wallet, string> = {
  bkash: 'bKash',
  nagad: 'Nagad',
  rocket: 'Rocket',
  bank: 'Bank',
  cash: 'Cash',
};
