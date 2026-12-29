import Svg, { Path } from 'react-native-svg';
import type { Classifier } from './classifier';
import type { Entry } from './parser';

// Every icon is one line path in a 24 x 24 square. The first closed shape also gets a light fill.
const PATHS = {
  home: 'M4 10.9L10.6 5A2.1 2.1 0 0 1 13.4 5L20 10.9V17.5A3 3 0 0 1 17 20.5H7A3 3 0 0 1 4 17.5ZM9.5 16.5H14.5',
  in: 'M12 4V15M7 10.3L12 15.3L17 10.3M5 20H19',
  out: 'M12 15.5V4.5M7 9.3L12 4.3L17 9.3M5 20H19',
  plus: 'M12 5V19M5 12H19',
  note: 'M6 6H18A3 3 0 0 1 21 9V15A3 3 0 0 1 18 18H6A3 3 0 0 1 3 15V9A3 3 0 0 1 6 6ZM9.4 12A2.6 2.6 0 1 0 14.6 12A2.6 2.6 0 1 0 9.4 12ZM6.4 12H6.41M17.6 12H17.61',
  phone: 'M9 2.8H15A2.4 2.4 0 0 1 17.4 5.2V18.8A2.4 2.4 0 0 1 15 21.2H9A2.4 2.4 0 0 1 6.6 18.8V5.2A2.4 2.4 0 0 1 9 2.8ZM11 18.2H13M12 7.8V12.8M9.5 10.3H14.5',
  power: 'M13 3L5.6 12.6A0.9 0.9 0 0 0 6.3 14H11L10.2 20.6L18.2 11.2A0.9 0.9 0 0 0 17.5 9.8H12.7Z',
  gas: 'M12 3C12.6 6.6 17.6 8.6 17.6 14.2A5.6 5.6 0 0 1 6.4 14.2C6.4 11.6 7.8 10.2 8.7 8.9C9.2 10.2 9.8 10.9 10.7 11.1C10.2 8.3 10.6 5.2 12 3Z',
  water: 'M12 3.2C14.8 6.6 17.8 9.9 17.8 14A5.8 5.8 0 0 1 6.2 14C6.2 9.9 9.2 6.6 12 3.2ZM9.4 14.4A2.7 2.7 0 0 0 11.8 17',
  wifi: 'M3.4 9.6A12.4 12.4 0 0 1 20.6 9.6M6.5 13A8 8 0 0 1 17.5 13M9.6 16.3A3.7 3.7 0 0 1 14.4 16.3M12 19.4V19.41',
  basket: 'M4.2 10H19.8A1 1 0 0 1 20.8 11.2L19.4 18.1A3 3 0 0 1 16.5 20.5H7.5A3 3 0 0 1 4.6 18.1L3.2 11.2A1 1 0 0 1 4.2 10ZM8 10L10.8 4M16 10L13.2 4M10 13.8V16.8M14 13.8V16.8',
  food: 'M3.6 11.5H20.4A8.4 8.4 0 0 1 14.8 19.4V20.5H9.2V19.4A8.4 8.4 0 0 1 3.6 11.5ZM9 8.2C7.9 6.9 10.1 5.6 9 4M14.5 8.2C13.4 6.9 15.6 5.6 14.5 4',
  ride: 'M6 10.6L7.8 7.2A2.6 2.6 0 0 1 10.1 5.8H13.9A2.6 2.6 0 0 1 16.2 7.2L18 10.6ZM5 16.5H4.2A1.2 1.2 0 0 1 3 15.3V13.2A2.4 2.4 0 0 1 4.9 10.9L6 10.6M18 10.6L19.1 10.9A2.4 2.4 0 0 1 21 13.2V15.3A1.2 1.2 0 0 1 19.8 16.5H19M9 16.5H15M5 16.5A2 2 0 1 0 9 16.5A2 2 0 1 0 5 16.5ZM15 16.5A2 2 0 1 0 19 16.5A2 2 0 1 0 15 16.5Z',
  parcel: 'M12.8 3.6L19.2 7.1A1.6 1.6 0 0 1 20 8.5V15.5A1.6 1.6 0 0 1 19.2 16.9L12.8 20.5A1.6 1.6 0 0 1 11.2 20.5L4.8 16.9A1.6 1.6 0 0 1 4 15.5V8.5A1.6 1.6 0 0 1 4.8 7.1L11.2 3.6A1.6 1.6 0 0 1 12.8 3.6ZM4.5 7.7L12 12L19.5 7.7M12 12V20.6',
  health: 'M11.29 5.99L18.01 12.71A3.75 3.75 0 0 1 12.71 18.01L5.99 11.29A3.75 3.75 0 0 1 11.29 5.99ZM9.35 14.65L14.65 9.35',
  school: 'M12 5L21 9.3L12 13.6L3 9.3ZM6.8 11.4V15.6C8.2 17.2 9.9 18 12 18C14.1 18 15.8 17.2 17.2 15.6V11.4M21 9.3V14',
  play: 'M6 5H18A3 3 0 0 1 21 8V15A3 3 0 0 1 18 18H6A3 3 0 0 1 3 15V8A3 3 0 0 1 6 5ZM10.4 8.9L14.8 11.5L10.4 14.1ZM8.5 21H15.5',
  loan: 'M9.2 12A2.8 2.8 0 1 0 14.8 12A2.8 2.8 0 1 0 9.2 12ZM19.3 9A8 8 0 1 0 20 12M20 4.6V9H15.6',
  shop: 'M5.6 4H18.4L20.6 8.8A2.87 2.87 0 0 1 14.87 8.8A2.87 2.87 0 0 1 9.13 8.8A2.87 2.87 0 0 1 3.4 8.8ZM5 13.5V17.5A3 3 0 0 0 8 20.5H16A3 3 0 0 0 19 17.5V13.5M10 20.5V16.5A2 2 0 0 1 14 16.5V20.5',
  tocheck: 'M7 4H17A4 4 0 0 1 21 8V13A4 4 0 0 1 17 17H12.5L8.3 20.4A0.8 0.8 0 0 1 7 19.8V17A4 4 0 0 1 3 13V8A4 4 0 0 1 7 4ZM10.1 8.5A2 2 0 1 1 12.7 10.4C12.2 10.6 12 10.9 12 11.5M12 13.9V13.91',
  smsoff: 'M7 4H17A4 4 0 0 1 21 8V13A4 4 0 0 1 17 17H12.5L8.3 20.4A0.8 0.8 0 0 1 7 19.8V17A4 4 0 0 1 3 13V8A4 4 0 0 1 7 4ZM4.5 2.8L20 21',
  chat: 'M7 4H17A4 4 0 0 1 21 8V13A4 4 0 0 1 17 17H12.5L8.3 20.4A0.8 0.8 0 0 1 7 19.8V17A4 4 0 0 1 3 13V8A4 4 0 0 1 7 4ZM8 10.5H8.01M12 10.5H12.01M16 10.5H16.01',
  copy: 'M11 8.5H18A2.5 2.5 0 0 1 20.5 11V18A2.5 2.5 0 0 1 18 20.5H11A2.5 2.5 0 0 1 8.5 18V11A2.5 2.5 0 0 1 11 8.5ZM5.8 15.5A2.3 2.3 0 0 1 3.5 13.2V6A2.5 2.5 0 0 1 6 3.5H13.2A2.3 2.3 0 0 1 15.5 5.8',
  paste: 'M9.5 3.5H14.5A1.5 1.5 0 0 1 16 5V5.5A1.5 1.5 0 0 1 14.5 7H9.5A1.5 1.5 0 0 1 8 5.5V5A1.5 1.5 0 0 1 9.5 3.5ZM8 5H7A2.5 2.5 0 0 0 4.5 7.5V18A2.5 2.5 0 0 0 7 20.5H17A2.5 2.5 0 0 0 19.5 18V7.5A2.5 2.5 0 0 0 17 5H16M8.5 11.5H15.5M8.5 15H13',
  shield: 'M12 3.2L18.5 5.6V11C18.5 15.4 15.9 18.9 12 20.8C8.1 18.9 5.5 15.4 5.5 11V5.6ZM9 11.8L11.2 14L15.2 9.8',
  user: 'M12 4A4 4 0 1 1 12 12A4 4 0 1 1 12 4ZM4.8 20C5.6 16.9 8.4 15 12 15C15.6 15 18.4 16.9 19.2 20',
  call: 'M6.5 3.5H9L10.5 8L8.3 9.6A12 12 0 0 0 14.4 15.7L16 13.5L20.5 15V17.5A3 3 0 0 1 17.5 20.5A14 14 0 0 1 3.5 6.5A3 3 0 0 1 6.5 3.5Z',
  mail: 'M6 5H18A3 3 0 0 1 21 8V16A3 3 0 0 1 18 19H6A3 3 0 0 1 3 16V8A3 3 0 0 1 6 5ZM3.8 7.5L10.6 12.6A2.4 2.4 0 0 0 13.4 12.6L20.2 7.5',
  globe: 'M12 3.5A8.5 8.5 0 1 1 12 20.5A8.5 8.5 0 1 1 12 3.5ZM3.8 12H20.2M12 3.5C14.6 6 15.8 8.9 15.8 12C15.8 15.1 14.6 18 12 20.5C9.4 18 8.2 15.1 8.2 12C8.2 8.9 9.4 6 12 3.5',
  edit: 'M15.8 4.4A2 2 0 0 1 18.6 4.4L19.6 5.4A2 2 0 0 1 19.6 8.2L9 18.8L4.5 19.5L5.2 15ZM13.6 6.6L17.4 10.4',
  trash: 'M6.5 7.5H17.5L16.7 18.3A2.4 2.4 0 0 1 14.3 20.5H9.7A2.4 2.4 0 0 1 7.3 18.3ZM4.5 7.5H19.5M9.5 7.5V5.5A1.5 1.5 0 0 1 11 4H13A1.5 1.5 0 0 1 14.5 5.5V7.5',
  cameback: 'M8.5 5L4 9.5L8.5 14M4 9.5H14.8A4.9 4.9 0 0 1 14.8 19.3H9.5',
  previous: 'M14.5 5.5L8 12L14.5 18.5',
  next: 'M9.5 5.5L16 12L9.5 18.5',
  down: 'M6.5 9.5L12 15L17.5 9.5',
  sun: 'M8 12A4 4 0 1 0 16 12A4 4 0 1 0 8 12ZM12 2.5V4.8M12 19.2V21.5M2.5 12H4.8M19.2 12H21.5M5.3 5.3L6.9 6.9M17.1 17.1L18.7 18.7M5.3 18.7L6.9 17.1M17.1 6.9L18.7 5.3',
  moon: 'M19.6 14.8A8 8 0 0 1 9.2 4.4A8.2 8.2 0 1 0 19.6 14.8Z',
  check: 'M5 12.5L9.8 17.3L19 7.5',
  close: 'M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5',
  search: 'M10.5 4.5A6 6 0 1 0 10.5 16.5A6 6 0 1 0 10.5 4.5ZM15 15L20 20',
  lock: 'M7 11V8A5 5 0 0 1 17 8V11M6 11H18A2 2 0 0 1 20 13V19A2 2 0 0 1 18 21H6A2 2 0 0 1 4 19V13A2 2 0 0 1 6 11Z',
  download: 'M12 4V15M7.5 10.5L12 15L16.5 10.5M5 19.5H19',
  eye: 'M2.5 12C4.6 7.8 8 5.8 12 5.8C16 5.8 19.4 7.8 21.5 12C19.4 16.2 16 18.2 12 18.2C8 18.2 4.6 16.2 2.5 12ZM9.2 12A2.8 2.8 0 1 0 14.8 12A2.8 2.8 0 1 0 9.2 12Z',
  eyeOff: 'M2.5 12C4.6 7.8 8 5.8 12 5.8C16 5.8 19.4 7.8 21.5 12C19.4 16.2 16 18.2 12 18.2C8 18.2 4.6 16.2 2.5 12ZM9.8 10.2A2.8 2.8 0 0 0 13.8 14.2M4 4L20 20',
  settings: 'M4 6.5H12.7M17.3 6.5H20M12.7 6.5A2.3 2.3 0 1 0 17.3 6.5A2.3 2.3 0 1 0 12.7 6.5M4 12H6.7M11.3 12H20M6.7 12A2.3 2.3 0 1 0 11.3 12A2.3 2.3 0 1 0 6.7 12M4 17.5H13.7M18.3 17.5H20M13.7 17.5A2.3 2.3 0 1 0 18.3 17.5A2.3 2.3 0 1 0 13.7 17.5',
  fingerprint: 'M12 10.5V15.5M9 12.2A3 3 0 0 1 15 12.2V14.5C15 16.4 14.3 18.2 13 19.5M6.3 11.8A5.7 5.7 0 0 1 17.7 11.8V13.8C17.7 16.2 17 18.3 15.8 20M8.8 16.2C8.5 17.5 8 18.6 7.3 19.6M4.2 10.2A8 8 0 0 1 19.8 10.2',
  fingerprintOff: 'M12 10.5V15.5M9 12.2A3 3 0 0 1 15 12.2V14.5M6.3 11.8A5.7 5.7 0 0 1 17.7 11.8V13.8M4.2 10.2A8 8 0 0 1 19.8 10.2M4 4L20 20',
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color: string }) {
  const path = PATHS[name];
  const shape = path.slice(0, path.indexOf('Z') + 1);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {shape !== '' && <Path d={shape} fill={color} fillOpacity={0.11} />}
      <Path d={path} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export type CategoryId =
  | 'food'
  | 'groceries'
  | 'housing'
  | 'bills'
  | 'tech'
  | 'internet'
  | 'transport'
  | 'shopping'
  | 'health'
  | 'education'
  | 'entertainment'
  | 'people'
  | 'loan'
  | 'cashout'
  | 'shops'
  | 'received'
  | 'cashin'
  | 'income'
  | 'repayment'
  | 'borrowed'
  | 'family_in'
  | 'other';

export type CategoryInfo = { id: string; name: string; icon: IconName };
export type CustomCategory = { id: string; name: string; icon: IconName };

export const PICKER_ICONS: IconName[] = [
  'shop',
  'food',
  'basket',
  'home',
  'power',
  'phone',
  'globe',
  'ride',
  'parcel',
  'health',
  'school',
  'play',
  'loan',
  'user',
  'note',
  'wifi',
  'gas',
  'water',
];

export const OUT_CATEGORIES: CategoryInfo[] = [
  { id: 'food', name: 'Food & dining', icon: 'food' },
  { id: 'groceries', name: 'Groceries', icon: 'basket' },
  { id: 'housing', name: 'Rent & housing', icon: 'home' },
  { id: 'bills', name: 'Utilities & bills', icon: 'power' },
  { id: 'tech', name: 'Hosting & tech', icon: 'globe' },
  { id: 'internet', name: 'Mobile & internet', icon: 'phone' },
  { id: 'transport', name: 'Transport', icon: 'ride' },
  { id: 'shopping', name: 'Shopping', icon: 'parcel' },
  { id: 'health', name: 'Health', icon: 'health' },
  { id: 'education', name: 'Education', icon: 'school' },
  { id: 'entertainment', name: 'Entertainment', icon: 'play' },
  { id: 'people', name: 'Family & friends', icon: 'user' },
  { id: 'loan', name: 'Loan & finance', icon: 'loan' },
  { id: 'cashout', name: 'Cash out', icon: 'note' },
  { id: 'shops', name: 'Shops & services', icon: 'shop' },
];

export const IN_CATEGORIES: CategoryInfo[] = [
  { id: 'received', name: 'Received from people', icon: 'in' },
  { id: 'income', name: 'Salary & freelance', icon: 'in' },
  { id: 'repayment', name: 'Pabo / Reimbursement', icon: 'cameback' },
  { id: 'borrowed', name: 'Borrowed (Dibo)', icon: 'loan' },
  { id: 'family_in', name: 'Family support', icon: 'user' },
  { id: 'cashin', name: 'Cash in', icon: 'note' },
  { id: 'other', name: 'Cashback & other', icon: 'in' },
];

const BUILTIN_BY_ID: Record<string, CategoryInfo> = Object.fromEntries(
  [...OUT_CATEGORIES, ...IN_CATEGORIES].map((cat) => [cat.id, cat]),
);

// The first match wins, so "Pathao Food" gets food and "Pathao" gets ride.
const SERVICES: [RegExp, IconName, CategoryId][] = [
  [/recharge|grameenphone|mygp|robi|airtel|banglalink|teletalk|skitto/i, 'phone', 'internet'],
  [/desco|dpdc|breb|nesco|wzpdcl|bidyut|electric/i, 'power', 'bills'],
  [/titas|\bgas\b/i, 'gas', 'bills'],
  [/wasa|water/i, 'water', 'bills'],
  [/rent|basa|basha|house|flat|apartment|maid|bua|caretaker|service\s?charge/i, 'home', 'housing'],
  [/host|vps|domain|cloud|server|seba|hosting|ssl|github|vercel|cloudflare|openai|software|saas/i, 'globe', 'tech'],
  [/internet|broadband|link3|\bisp\b|amber\s?it|carnival|dot\s?internet/i, 'wifi', 'internet'],
  [/shwapno|swapno|agora|meena|chaldal|unimart|grocery|super\s?shop|bazar/i, 'basket', 'groceries'],
  [/foodpanda|food|restaurant|cafe|coffee|kitchen|lunch|dinner|breakfast|kfc|pizza|burger|bakery|sweet|biriyani|kacchi/i, 'food', 'food'],
  [/train|rail|railway|eticket|e-ticket|ticket|pathao|uber|obhai|shohoz|shohoj|metro|\bbus\b|rickshaw|cng|fuel|petrol|flight|airline|biman|us-bangla|novoair/i, 'ride', 'transport'],
  [/daraz|courier|parcel|online|aarong|bata|apex|rokomari|othoba|pickaboo|steadfast|redx|store|fashion/i, 'parcel', 'shopping'],
  [/pharmacy|hospital|clinic|diagnostic|medicine|arogga|lazz|square|popular|ibn\s?sina|doctor/i, 'health', 'health'],
  [/school|college|university|academy|tuition/i, 'school', 'education'],
  [/chorki|hoichoi|bongo|netflix|toffee/i, 'play', 'entertainment'],
  [/loan|\bemi\b|credit\s?card|\bdps\b|insurance/i, 'loan', 'loan'],
];

function findCategory(id: string, custom: CustomCategory[] = []): CategoryInfo | null {
  return BUILTIN_BY_ID[id] ?? custom.find((cat) => cat.id === id) ?? null;
}

const PHONE_ONLY = /^[\s\d*X-]+$/;
const GENERIC_NAMES = new Set(['payment', 'sent', 'cash out', 'received', 'cash in', 'money received']);

function contextTextOf(entry: Entry): string {
  const parts: string[] = [];
  if (entry.name && !PHONE_ONLY.test(entry.name) && !GENERIC_NAMES.has(entry.name.trim().toLowerCase())) {
    parts.push(entry.name);
  }
  if (
    entry.rawName &&
    entry.rawName !== entry.name &&
    !PHONE_ONLY.test(entry.rawName) &&
    !GENERIC_NAMES.has(entry.rawName.trim().toLowerCase())
  ) {
    parts.push(entry.rawName);
  }
  if (entry.note) parts.push(entry.note);
  return parts.join(' ').trim();
}

const catCache = new WeakMap<object, Map<string, CategoryInfo>>();
const iconCache = new WeakMap<object, Map<string, IconName>>();
const NO_CLASSIFIER = {};

function cacheKeyFor(entry: Entry, custom: CustomCategory[]): string {
  return `${entry.id}|${entry.kind}|${entry.category ?? ''}|${entry.name}|${entry.rawName}|${entry.note}|${custom.length}`;
}

export function resolveCategory(entry: Entry, custom: CustomCategory[] = [], classifier?: Classifier): CategoryInfo {
  const scope = (classifier ?? NO_CLASSIFIER) as object;
  let map = catCache.get(scope);
  if (!map) {
    map = new Map();
    catCache.set(scope, map);
  }
  const key = cacheKeyFor(entry, custom);
  const cached = map.get(key);
  if (cached) return cached;

  let result: CategoryInfo | null = null;
  if (entry.category) {
    result = findCategory(entry.category, custom);
  }
  if (!result) {
    if (entry.kind === 'cashout') result = BUILTIN_BY_ID.cashout;
    else if (entry.kind === 'cashin') result = BUILTIN_BY_ID.cashin;
    else if (entry.kind === 'received') result = BUILTIN_BY_ID.received;
    else if (entry.kind === 'other') result = BUILTIN_BY_ID.other;
  }
  if (!result) {
    const text = contextTextOf(entry);
    if (text) {
      const hit = SERVICES.find(([rule]) => rule.test(text));
      if (hit) result = BUILTIN_BY_ID[hit[2]];
      else if (classifier) {
        const pred = classifier.predict(text);
        if (pred) result = findCategory(pred.category, custom);
      }
    }
  }
  const finalCat = result ?? (entry.kind === 'sent' ? BUILTIN_BY_ID.people : BUILTIN_BY_ID.shops);
  if (map.size > 2000) map.clear();
  map.set(key, finalCat);
  return finalCat;
}

export function categoryOf(entry: Entry, custom: CustomCategory[] = [], classifier?: Classifier): CategoryInfo {
  return resolveCategory(entry, custom, classifier);
}

export function iconFor(entry: Entry, custom: CustomCategory[] = [], classifier?: Classifier): IconName {
  const scope = (classifier ?? NO_CLASSIFIER) as object;
  let map = iconCache.get(scope);
  if (!map) {
    map = new Map();
    iconCache.set(scope, map);
  }
  const key = cacheKeyFor(entry, custom);
  const cached = map.get(key);
  if (cached) return cached;

  let icon: IconName | null = null;
  if (entry.category) {
    const overridden = findCategory(entry.category, custom);
    if (overridden) icon = overridden.icon;
  }
  if (!icon) {
    if (entry.kind === 'cashout' || entry.kind === 'cashin') icon = 'note';
    else if (entry.kind === 'payment') {
      const text = contextTextOf(entry);
      const hit = text ? SERVICES.find(([rule]) => rule.test(text)) : undefined;
      if (hit) icon = hit[1];
      else if (classifier && text) {
        const pred = classifier.predict(text);
        if (pred) {
          const predicted = findCategory(pred.category, custom);
          if (predicted) icon = predicted.icon;
        }
      }
      if (!icon) icon = 'shop';
    } else {
      icon = entry.direction;
    }
  }
  if (map.size > 2000) map.clear();
  map.set(key, icon);
  return icon;
}
