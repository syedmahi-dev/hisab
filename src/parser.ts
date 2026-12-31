// Turns wallet SMS into entries. No imports here, so the tests run on a computer without a phone.
// Money is always in paisa (1 taka = 100 paisa), so totals are exact.

export type Wallet = 'bkash' | 'nagad' | 'rocket' | 'bank' | 'cash';
export type Direction = 'in' | 'out';
export type Kind = 'sent' | 'payment' | 'cashout' | 'received' | 'cashin' | 'other';

// One SMS saved in SQLite. "choice" is what I picked in "Messages to check".
export type Message = { id: number; sender: string; time: number; body: string; choice: string | null; subId?: number | null };

// One entry added by hand.
export type Manual = {
  id: number;
  direction: Direction;
  kind: Kind;
  name: string;
  wallet: Wallet;
  amount: number;
  fee: number;
  time: number;
  note: string;
  sms: string;
  counted: number;
  accountKey?: string | null;
};

export const directionForKind = (kind: Kind): Direction =>
  kind === 'received' || kind === 'cashin' || kind === 'other' ? 'in' : 'out';

export type Rule = {
  match: string;
  category: string | null;
  label: string | null;
  note?: string | null;
  kind?: Kind | null;
};
export type EntryOverride = {
  entryId: string;
  category: string | null;
  label: string | null;
  note?: string | null;
  excluded?: number | null;
  kind?: Kind | null;
  accountKey?: string | null;
};
export type KindLearner = { predictKind: (fromKind: string, text: string) => { kind: string; confidence: number } | null };
export type Overrides = {
  rules?: Record<string, Rule>;
  entryOverrides?: Record<string, EntryOverride>;
  kindClassifier?: KindLearner;
  defaultAccounts?: Record<string, string>;
};

export const defaultAccountScope = (acct: Pick<AccountBalance, 'wallet' | 'bankKey'>): string =>
  acct.wallet === 'bank' && acct.bankKey ? `bank:${acct.bankKey}` : acct.wallet;

export type Entry = Omit<Manual, 'id' | 'counted'> & {
  id: string;
  rawName: string; // original parsed or manual name, used to key remembered rules
  rawKind: Kind; // original parsed or manual transaction type before custom reclassification
  mlKind?: boolean; // true when kind was predicted by the on-device type-transition ML
  category: string | null; // explicit override category ID, or null for auto
  manual: Manual | null; // null means it came from an SMS
  trxId: string;
  counted: boolean;
  excluded: boolean; // user-marked self-transfer or pass-through excluded from totals
  bankName?: string; // normalized bank sender label for per-bank balance filtering
  accountKey?: string; // resolved multi-SIM / multi-A/C key ('' when ambiguous/unlinked)
  subId?: number | null;
  accountSuffix?: string;
  isCard?: boolean;
  returnedAt: number | null;
  maybeTwice: boolean;
};

export type ToCheck = { id: number; wallet: Wallet; time: number; body: string };
export type MissingPing = {
  id: number;
  wallet: Wallet;
  kind: Kind;
  direction: Direction;
  name: string;
  time: number;
  body: string;
};
export type BalanceInfo = {
  amount: number;
  time: number;
  anchorTime: number;
  estimated: boolean;
  deltaCount: number;
  deltaAmount: number;
};
export type Balances = Partial<Record<Wallet, BalanceInfo>>;
export type BankBalance = {
  key: string;
  name: string;
  amount: number;
  time: number;
  anchorTime: number;
  estimated: boolean;
  deltaCount: number;
  deltaAmount: number;
};
export type AccountBalance = {
  key: string;
  wallet: Wallet;
  label: string;
  bankKey?: string;
  bankName?: string;
  accountSuffix?: string;
  subId?: number;
  isCard?: boolean;
  amount: number;
  time: number;
  anchorTime: number;
  estimated: boolean;
  deltaCount: number;
  deltaAmount: number;
};

export type Sms = Pick<Manual, 'direction' | 'kind' | 'name' | 'note' | 'amount' | 'fee' | 'time'> & {
  result: 'entry' | 'check' | 'back' | 'skip';
  balance: number | null;
  trxId: string;
};

export const KIND_NAMES: Record<Kind, string> = {
  sent: 'Sent',
  payment: 'Payment',
  cashout: 'Cash out',
  received: 'Received',
  cashin: 'Cash in',
  other: 'Other money in',
};

const SENDERS: Record<string, Wallet> = {
  bkash: 'bkash',
  '16247': 'bkash',
  nagad: 'nagad',
  '16167': 'nagad',
  rocket: 'rocket',
  '16216': 'rocket',
};
const BANK_QUERIES = [
  '%bank%',
  'ibbl',
  'ebl',
  'dbbl',
  'pubali',
  'sonali',
  'mtb',
  'ucb',
  'scb',
  'hsbc',
  'sebl',
  'ific',
  'agrani',
  'janata',
  'rupali',
  'citytouch',
  'cellfin',
  'nexuspay',
];
const BANK_SENDER_RE =
  /\b(?:ab\s*bank|ibbl|islami\s*bank|brac\s*bank|bracbank|city\s*bank|citybank|citytouch|ebl|eastern\s*bank|dbbl|dutch[\s-]*bangla|pubali|sonali|mtb|ucb|prime\s*bank|primebank|scb|hsbc|sebl|bank\s*asia|bankasia|dhaka\s*bank|dhakabank|trust\s*bank|ific|jamuna\s*bank|exim\s*bank|mercantile|one\s*bank|ok\s*wallet|nrbc?|agrani|janata|rupali|cellfin|nexuspay|upay|tap|redotpay|pathao\s*pay)\b/i;

export const SENDER_NAMES = [...Object.keys(SENDERS), ...BANK_QUERIES];
export const walletOf = (sender: string): Wallet | null => {
  const clean = sender.trim().toLowerCase();
  return SENDERS[clean] ?? (BANK_SENDER_RE.test(clean) ? 'bank' : null);
};

const BANK_LABELS: [RegExp, string][] = [
  [/ab\s*bank/i, 'AB Bank'],
  [/ibbl|islami\s*bank/i, 'IBBL'],
  [/brac\s*bank|bracbank/i, 'BRAC Bank'],
  [/city\s*bank|citybank|citytouch/i, 'City Bank'],
  [/\bebl\b|eastern\s*bank/i, 'EBL'],
  [/\bdbbl\b|dutch[\s-]*bangla|nexuspay/i, 'DBBL'],
  [/pubali/i, 'Pubali Bank'],
  [/sonali/i, 'Sonali Bank'],
  [/\bmtb\b/i, 'MTB'],
  [/\bucb\b/i, 'UCB'],
  [/prime\s*bank|primebank/i, 'Prime Bank'],
  [/\bscb\b/i, 'SCB'],
  [/\bhsbc\b/i, 'HSBC'],
  [/\bsebl\b/i, 'SEBL'],
  [/bank\s*asia|bankasia/i, 'Bank Asia'],
  [/dhaka\s*bank|dhakabank/i, 'Dhaka Bank'],
  [/trust\s*bank/i, 'Trust Bank'],
  [/\bific\b/i, 'IFIC'],
  [/jamuna\s*bank/i, 'Jamuna Bank'],
  [/exim\s*bank/i, 'EXIM Bank'],
  [/mercantile/i, 'Mercantile'],
  [/one\s*bank/i, 'One Bank'],
  [/\bnrbc?\b/i, 'NRBC'],
  [/agrani/i, 'Agrani Bank'],
  [/janata/i, 'Janata Bank'],
  [/rupali/i, 'Rupali Bank'],
  [/cellfin/i, 'CellFin'],
  [/upay/i, 'Upay'],
  [/\btap\b/i, 'Tap'],
  [/ok\s*wallet/i, 'OK Wallet'],
  [/redotpay/i, 'RedotPay'],
  [/pathao\s*pay/i, 'Pathao Pay'],
];

export function bankNameOf(sender: string): string {
  const clean = sender.trim();
  return BANK_LABELS.find(([re]) => re.test(clean))?.[1] ?? (clean || 'Bank');
}

const MONEY_NUM = String.raw`(\d[\d,]*(?:\.\d+)?)`;
const CUR = String.raw`(?:Tk\.?|BDT|৳|টাকা)`;
const TK = String.raw`(?:${CUR}\s*${MONEY_NUM}|(?<![*\d.])${MONEY_NUM}\s*(?:BDT|Tk\.?|৳|টাকা)(?!\d))`;
const ANY_AMOUNT = new RegExp(TK, 'i');
const AMOUNT_LINE = new RegExp(String.raw`(?:^|[\n,;])\s*(?:Amount|পরিমাণ)\s*:?\s*` + TK, 'i');
const FEE = new RegExp(String.raw`(?:\b(?:Fee|Charge)\b|চার্জ|ফি)\s*:?\s*` + TK, 'i');
const BALANCE =
  /(?:\b(?:Avl\.?|Available|Current|Curr\.?|Net|Rem(?:aining)?|A\/C)\s*(?:Bal(?:ance)?|Amount|Amt|(?:Credit\s+)?Limit)\b|\bBal(?:ance)?\b|ব্যালেন্স)\s*(?:is\s*)?:?\s*(?:(?:Tk\.?|BDT|৳|টাকা)\s*)?(\d[\d,]*(?:\.\d+)?)(?:\s*(?:BDT|Tk\.?|টাকা))?/i;
const TRX_ID = /(?:T(?:rx|xn)\s?ID|Transaction\s+ID|ট্রানজেকশন\s*আইডি)\s*:?\s*([A-Z0-9]{6,})/i;
const PROMO =
  /\b(?:offer|promo|win\s+up|chance\s+to|up\s+to|enjoy|avail|campaign|discount|voucher|coupon|hurry|limited\s+time|dial\s+\*|get\s+tk|get\s+bdt|tap\s+to\s+(?:avail|win|get|claim|unlock|enjoy|order|activate|explore|earn|apply))\b|অফার|ডিসকাউন্ট|কুপন|ভাউচার|উপভোগ|জিতে\s*নিন|ক্যাম্পেইন/i;
const CONFIRMED_NOTIF =
  /\b(?:payment\s+(?:successful|completed?)|send\s?money\s+(?:successful|completed?)|cash[\s-]?out\s+(?:successful|completed?)|cash[\s-]?in\s+(?:successful|completed?)|money\s+(?:received|sent)|transaction\s+(?:successful|completed?)|you\s+(?:have\s+)?(?:paid|sent|received|cashed\s*out|cashed\s*in)|has\s+been\s+(?:paid|sent|received|credited|debited|withdrawn|deposited|completed)|is\s+successful|was\s+successful|successfully\s+(?:paid|sent|received|completed|recharged)|tap\s+(?:to|for)\s+(?:view|see|open|check)\s+(?:details?|receipt|more|trx|transaction)|tap\s+for\s+details?|for\s+details?\s+tap)\b|\b(?:paid|sent|received)\s+(?:tk\.?|bdt|৳)\s*\d|\b(?:payment|send\s?money|cash[\s-]?out|cash[\s-]?in|transaction)\s+of\s+[^\n]{1,80}?\bcompleted?\b|\b(?:payment|send\s?money|cash[\s-]?out|cash[\s-]?in)\s+[^\n]{0,60}?\b(?:to|from)\s+/i;
const CONFIRMED_NOTIF_BN =
  /সফল|সম্পন্ন|সম্পূর্ণ|করা\s+হয়েছে|পাঠানো\s+হয়েছে|ক্যাশ\s*আউট\s+হয়েছে|ক্যাশ\s*ইন\s+হয়েছে|যোগ\s+হয়েছে|পেমেন্ট\s+করেছেন|পাঠিয়েছেন|পেয়েছেন|ক্যাশ\s*আউট\s+করেছেন|ক্যাশ\s*ইন\s+করেছেন|ট্রানজেকশন\s*আইডি|বিস্তারিত\s+(?:দেখতে|জানতে)|ট্যাপ\s+করুন/;

// From the first of these words on, the SMS only gives extra details.
// I can type anything after "Ref", so that part never decides what the message means.
const DETAILS = /\b(?:Ref|Fee|Charge|Comm|Balance|Bal|NetBal|Avl|Available|Current|Curr)\b|ব্যালেন্স|T(?:rx|xn)\s?ID/i;
const CAME_BACK = /\b(?:reversed|returned|refunded)\b/i;
const FAILED = /\b(?:failed|unsuccessful|declined|cancell?ed)\b/i;
const RESERVED = /\bis\s+being\s+reserved\b/i;
const OTP = /\b(?:otp|verification\s+code|one[\s-]?time\s+password|pin\s+code|login\s+code)\b/i;
const SPECIAL = /cashback|remittance|incentive|deposit|refund|interest|salary/i;
const PHONE = /01\d{9}/;
const RECHARGED = /(?:for|to|mobile|number|no)\s*:?\s*([\d*X]{8,})/i;
const BEFORE_SUCCESSFUL = /(?<![A-Za-z])(?:to|from)\s+(.+?)\s+(?:is\s+)?successful/i;
const AFTER_TO =
  /(?<![A-Za-z])(?:to|from)\s+(?:A\/C\s*:?\s*)?["“]?\s*(.+?)\s*["”]?\s*(?=\bTk|\bBDT|\bID\b|\bBill\b|\bFee\b|\bComm\b|\bYour\b|\bAvl\b|\bBalance\b|\bTap\s+(?:to|for)\b|\bFor\s+details\b|বিস্তারিত|Txn|Trx|[.,;\n।]|$)/i;
const AT_PLACE =
  /\bat\s+(.+?)(?=\s+on\s+\d|\s+(?:Avl|Available|Current|Bal|Tk|BDT|from|A\/C|Ref|Trx|Txn|Tap)|বিস্তারিত|[.,;\n।]|$)/i;
const BN_TO =
  /([^\n.,।]+?)\s*(?:-?\s*কে|-?\s*এ|-?\s*তে)\s+(?:[^\n,।]{0,36}?\s)?(?:পেমেন্ট|পাঠিয়েছেন|পাঠানো\s+হয়েছে|ক্যাশ\s*আউট)/;
const BN_AFTER =
  /(?:পেমেন্ট\s+করা\s+হয়েছে|পাঠানো\s+হয়েছে|ক্যাশ\s*আউট\s+হয়েছে|পেমেন্ট\s+করেছেন|পেমেন্ট)\s+(?![৳\d]|Tk|BDT)([^\n.,।]+?)(?:\s*(?:-?\s*কে|-?\s*এ|-?\s*তে))?(?=\s*(?:বিস্তারিত|ট্যাপ|[.,;\n।]|$))/;
const LAST_FROM = /^[\s\S]*\bfrom\s+(.+?)(?:\s+(?:is\s+)?successful)?\.?\s*$/i;

type Type = 'recharge' | 'in' | 'cashout' | 'sent' | 'payment';

// The first match wins, so the order matters.
const TYPES: [Type, RegExp][] = [
  ['recharge', /recharge|top[\s-]?up|রিচার্জ/i],
  ['in', /received|credited|deposited|cashback|refund|add\s+money|cash[\s-]?in\b|salary|পেয়েছেন|রিসিভ|ক্যাশ\s*ইন|ক্যাশব্যাক|অ্যাড\s*মানি|যোগ\s+হয়েছে/i],
  ['cashout', /cash[\s-]?out|withdraw|\batm\b|ক্যাশ\s*আউট/i],
  ['sent', /send\s?money|money\s+sent|\bsent\b|fund\s+transfer|\btransfer\b|\bnpsb\b|\bbeftn\b|\brtgs\b|সেন্ড\s*মানি|পাঠিয়েছেন|পাঠানো\s+হয়েছে/i],
  ['payment', /payment|\bpaid\b|\bbill\b|purchase|merchant|\bpos\b|e-?com|পেমেন্ট|বিল/i],
];
const typeOf = (words: string): Type | null => TYPES.find(([, rule]) => rule.test(words))?.[0] ?? null;

function toAsciiDigits(text: string): string {
  return text.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
}

function matchMoney(re: RegExp, text: string): string | undefined {
  const m = re.exec(text);
  return m ? (m[1] ?? m[2]) : undefined;
}

function toPaisa(text: string | undefined): number | null {
  if (!text) return null;
  const [taka, rest = ''] = text.replace(/,/g, '').split('.');
  return Number(taka) * 100 + Number((rest + '00').slice(0, 2));
}

// Reads what I type in the form: 250, 1,250.50 or ২৫০. Returns null when it is not an amount.
export function amountFrom(text: string): number | null {
  const clean = text
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6))
    .replace(/[,\s৳]/g, '');
  return /^\d{1,9}(\.\d{0,2})?$/.test(clean) ? toPaisa(clean) : null;
}

const SLASH_DATE =
  /(\d{1,2})\/(\d{1,2})\/(\d{2,4})[\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:([AP])\.?M\.?|(পূর্বাহ্ণ|অপরাহ্ণ))?/i;
const TIME_FIRST_SLASH_DATE =
  /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:([AP])\.?M\.?|(পূর্বাহ্ণ|অপরাহ্ণ))?[\s,]+(\d{1,2})\/(\d{1,2})\/(\d{2,4})/i;
const WORD_DATE = /(\d{1,2})-([A-Z]{3})[A-Z]*-(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:([AP])\.?M\.?)?/i;
const MONTHS = 'janfebmaraprmayjunjulaugsepoctnovdec';

// SMS times are Bangladesh time, which is 6 hours ahead of UTC all year.
function dhaka(year: number, month: number, day: number, hour: number, minute: number, second = 0): number | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  return Date.UTC(year, month - 1, day, hour - 6, minute, second);
}

function to24Hour(rawHour: number, enHalf?: string, bnHalf?: string): number {
  if (enHalf) {
    const isPm = enHalf.toLowerCase() === 'p';
    return (rawHour % 12) + (isPm ? 12 : 0);
  }
  if (bnHalf) {
    const isPm = bnHalf === 'অপরাহ্ণ';
    return (rawHour % 12) + (isPm ? 12 : 0);
  }
  return rawHour;
}

// bKash and Nagad write 08/12/2026 12:02. bKash push pings write 05:17pm 30/12/2026. Rocket writes 28-DEC-26 11:30:50 am.
function timeIn(text: string): number | null {
  const tf = TIME_FIRST_SLASH_DATE.exec(text);
  if (tf) {
    const hour = to24Hour(Number(tf[1]), tf[4], tf[5]);
    const year = tf[8].length === 2 ? 2000 + Number(tf[8]) : Number(tf[8]);
    return dhaka(year, Number(tf[7]), Number(tf[6]), hour, Number(tf[2]), tf[3] ? Number(tf[3]) : 0);
  }
  const a = SLASH_DATE.exec(text);
  if (a) {
    const hour = to24Hour(Number(a[4]), a[7], a[8]);
    const year = a[3].length === 2 ? 2000 + Number(a[3]) : Number(a[3]);
    return dhaka(year, Number(a[2]), Number(a[1]), hour, Number(a[5]), a[6] ? Number(a[6]) : 0);
  }
  const b = WORD_DATE.exec(text);
  if (!b) return null;
  const place = MONTHS.indexOf(b[2].toLowerCase());
  const year = b[3].length === 2 ? 2000 + Number(b[3]) : Number(b[3]);
  const hour = to24Hour(Number(b[4]), b[7]);
  return dhaka(year, place % 3 === 0 ? place / 3 + 1 : 0, Number(b[1]), hour, Number(b[5]), b[6] ? Number(b[6]) : 0);
}

// Guards against future-shifted parsed timestamps and preserves sub-minute ordering for live SMS.
function resolveTime(text: string, received: number): number {
  const parsed = timeIn(text);
  if (parsed === null) return received;
  if (parsed > received + 15 * 60_000) {
    const shifted = parsed - 12 * 3600_000;
    if (shifted >= received - 30 * 60_000 && shifted <= received + 15 * 60_000) return shifted;
    return received;
  }
  if (parsed % 60_000 === 0 && Math.abs(parsed - received) < 2 * 60_000 && received >= parsed) {
    return received;
  }
  return parsed;
}

const PUSH_PING_KINDS: [Kind, RegExp][] = [
  ['payment', /^(?:make\s+payment|payment|bangla\s+qr\s+payment|pay\s+bill|পেমেন্ট|বাংলা\s*qr\s*পেমেন্ট|পে\s*বিল|মোবাইল\s*রিচার্জ|mobile\s+recharge)$/i],
  ['sent', /^(?:send\s?money|সেন্ড\s*মানি)$/i],
  ['cashout', /^(?:cash[\s-]?out|ক্যাশ\s*আউট)$/i],
  ['cashin', /^(?:cash[\s-]?in|add\s+money|ক্যাশ\s*ইন|অ্যাড\s*মানি)$/i],
  ['received', /^(?:received\s+money|money\s+received|received|রিসিভড\s*মানি)$/i],
];

// Detects detail-less wallet push notifications like "Send Money\n05:17pm 30/12/2026" that omit amount & TrxID.
export function readPushPing(body: string, received: number): Omit<MissingPing, 'id' | 'wallet' | 'body'> | null {
  const norm = toAsciiDigits(body.normalize('NFC').replace(/\r/g, '').trim());
  if (!norm || ANY_AMOUNT.test(norm) || PROMO.test(norm) || OTP.test(norm) || FAILED.test(norm)) return null;
  const lines = norm.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0 || lines.length > 3) return null;
  const title = lines[0];
  const matched = PUSH_PING_KINDS.find(([, re]) => re.test(title));
  if (!matched) return null;
  const time = timeIn(lines.slice(1).join(' '));
  if (time === null && lines.length > 1) return null;
  const kind = matched[0];
  return {
    kind,
    direction: directionForKind(kind),
    name: /recharge|রিচার্জ/i.test(title) ? 'Mobile recharge' : KIND_NAMES[kind],
    time: time ?? received,
  };
}

// Nagad and bill receipts use lines such as "Merchant: DEMO STORE".
function line(text: string, keys: string): string | null {
  return new RegExp(`^\\s*(?:${keys})\\s*:\\s*(.+)$`, 'im').exec(text)?.[1]?.trim() ?? null;
}

const SHEET_NOISE =
  /^(?:সম(?:য়|য়)|time|date|তারিখ|পরিমাণ|amount|চার্জ|ফি|fee|charge|ট্রানজেকশন\s*আইডি|trx\s?id|txn\s?id|রেফারেন্স|reference|বন্ধ|close|শে(?:য়|য়)ার|share|scrim|back|সেন্ড\s*মানি|পেমেন্ট|ক্যাশ\s*আউট|ক্যাশ\s*ইন|রিসিভড\s*মানি|মোবাইল\s*রিচার্জ|পে\s*বিল|send\s?money|payment|cash[\s-]?out|cash[\s-]?in|received\s*money|mobile\s*recharge|pay\s*bill|একাউন্ট|account|মার্চেন্ট|merchant|এজেন্ট|agent|নতুন\s*ব্যালেন্স|new\s*balance|n\/?a|none|-+)$/i;

const SHEET_LABEL_RE =
  /^(?:একাউন্ট|account|মার্চেন্ট|merchant|এজেন্ট|agent|প্রাপক|receiver|প্রেরক|sender|সম(?:য়|য়)|time|date|তারিখ|পরিমাণ|amount|চার্জ|ফি|fee|charge|সর্বমোট|মোট|total|ট্রানজেকশন\s*আইডি|trx\s?id|txn\s?id|transaction\s*id|রেফারেন্স|reference|নতুন\s*ব্যালেন্স|new\s*balance|বন্ধ|close|শে(?:য়|য়)ার|share|scrim|back)\s*:?$/i;

const SHEET_ACCOUNT_LABEL = /^(?:একাউন্ট|account|মার্চেন্ট|merchant|এজেন্ট|agent|প্রাপক|receiver|প্রেরক|sender)\s*:?$/i;
const SHEET_TIME_LABEL = /^(?:সম(?:য়|য়)|time|date|তারিখ)\s*:?$/i;
const SHEET_AMOUNT_LABEL = /^(?:পরিমাণ|amount)\s*:?$/i;
const SHEET_FEE_LABEL = /^(?:চার্জ|ফি|fee|charge)\s*:?$/i;
const SHEET_TRX_LABEL = /^(?:ট্রানজেকশন\s*আইডি|trx\s?id|txn\s?id|transaction\s*id)\s*:?$/i;
const SHEET_REF_LABEL = /^(?:রেফারেন্স|reference)\s*:?$/i;
const SHEET_BALANCE_LABEL = /^(?:নতুন\s*ব্যালেন্স|new\s*balance|ব্যালেন্স|balance)\s*:?$/i;

function countDistinctTrxIds(text: string): number {
  const found = new Set<string>();
  const re = /(?:T(?:rx|xn)\s?ID|Transaction\s+ID|ট্রানজেকশন\s*আইডি)\s*:?\s*([A-Z0-9]{6,})/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    found.add(m[1].toUpperCase());
    if (found.size >= 2) return found.size;
  }
  return found.size;
}

// Structured reader for single opened wallet detail sheets (bKash / Nagad / Rocket Flutter sheets).
// Reads strictly in labeled order: type -> store/name + account number -> time -> amount -> charge -> TrxID -> ref.
function readReceiptSheet(text: string, received: number): Sms | null {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length < 5) return null;

  const hasAccountOrAmt = lines.some((l) => SHEET_ACCOUNT_LABEL.test(l) || SHEET_AMOUNT_LABEL.test(l));
  const hasTrxLabel = lines.some((l) => SHEET_TRX_LABEL.test(l) || TRX_ID.test(l));
  if (!hasAccountOrAmt || !hasTrxLabel) return null;

  // 1. Type from the first non-noise header line only (never polluted by later words).
  let type: Type | null = null;
  for (const raw of lines.slice(0, 4)) {
    if (SHEET_LABEL_RE.test(raw)) continue;
    type = typeOf(raw);
    if (type) break;
  }
  if (!type) return null;

  // 2–8. Walk labeled fields in order.
  let name = '';
  let accountNumber = '';
  let time: number | null = null;
  let amount: number | null = null;
  let fee = 0;
  let trxId = '';
  let ref = '';
  let balance: number | null = null;

  const nextValues = (startIdx: number, maxCount = 2): string[] => {
    const out: string[] = [];
    for (let j = startIdx + 1; j < lines.length && out.length < maxCount; j++) {
      const candidate = lines[j];
      if (SHEET_LABEL_RE.test(candidate)) break;
      out.push(candidate);
    }
    return out;
  };

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!name && SHEET_ACCOUNT_LABEL.test(l)) {
      const vals = nextValues(i, 2).filter((v) => !SHEET_NOISE.test(v));
      if (vals.length >= 2) {
        name = vals[0];
        accountNumber = vals[1];
      } else if (vals.length === 1) {
        const inlinePhone = PHONE.exec(vals[0])?.[0] ?? '';
        const cleaned = cleanName(vals[0]);
        if (cleaned && inlinePhone && cleaned !== inlinePhone) {
          name = cleaned;
          accountNumber = inlinePhone;
        } else {
          name = vals[0];
        }
      }
      continue;
    }
    if (time === null && SHEET_TIME_LABEL.test(l)) {
      const val = nextValues(i, 1)[0];
      if (val) time = timeIn(val);
      continue;
    }
    if (amount === null && SHEET_AMOUNT_LABEL.test(l)) {
      const val = nextValues(i, 1)[0];
      if (val) amount = toPaisa(matchMoney(ANY_AMOUNT, val));
      continue;
    }
    if (fee === 0 && SHEET_FEE_LABEL.test(l)) {
      const val = nextValues(i, 1)[0];
      if (val) fee = toPaisa(matchMoney(ANY_AMOUNT, val)) ?? 0;
      continue;
    }
    if (!trxId && SHEET_TRX_LABEL.test(l)) {
      const val = nextValues(i, 1)[0];
      if (val && /^[A-Z0-9]{6,18}$/i.test(val)) trxId = val.toUpperCase();
      continue;
    }
    if (!ref && SHEET_REF_LABEL.test(l)) {
      const val = nextValues(i, 1)[0];
      if (val && !SHEET_NOISE.test(val)) ref = val.trim();
      continue;
    }
    if (balance === null && SHEET_BALANCE_LABEL.test(l)) {
      const val = nextValues(i, 1)[0];
      if (val) balance = toPaisa(matchMoney(ANY_AMOUNT, val));
      continue;
    }
  }

  if (amount === null) amount = toPaisa(matchMoney(ANY_AMOUNT, text));
  if (amount === null || amount <= 0) return null;
  if (!trxId) trxId = (TRX_ID.exec(text)?.[1] ?? '').toUpperCase();
  if (!trxId) return null;
  if (time === null) time = resolveTime(text, received);

  const cleanAccount = accountNumber && accountNumber !== name ? accountNumber.trim() : '';
  const detailsNote = [ref, cleanAccount].filter(Boolean).join(' · ');

  let direction: Direction = 'out';
  let kind: Kind = 'payment';
  let finalName = cleanName(name);
  if (type === 'recharge') {
    direction = 'out';
    kind = 'payment';
    finalName = finalName || 'Mobile recharge';
  } else if (type === 'in') {
    direction = 'in';
    const isCashIn = lines.slice(0, 4).some((l) => /cash[\s-]?in|ক্যাশ\s*ইন|অ্যাড\s*মানি|add\s+money/i.test(l));
    kind = isCashIn ? 'cashin' : 'received';
    finalName = finalName || KIND_NAMES[kind];
  } else {
    direction = 'out';
    kind = type;
    finalName = finalName || KIND_NAMES[type];
  }

  return {
    result: 'entry',
    direction,
    kind,
    name: finalName,
    note: detailsNote,
    amount,
    fee,
    time,
    balance,
    trxId,
  };
}

// bKash Flutter receipt sheets place labels and values on separate lines (no colon).
function sheetValue(text: string, keys: string): string | null {
  const val = new RegExp(`(?:^|\\n)\\s*(?:${keys})\\s*\\n\\s*([^\\n]+)`, 'i').exec(text)?.[1]?.trim();
  if (!val || SHEET_NOISE.test(val)) return null;
  return val;
}

// Extracts meaningful Ref context from inline bKash, multi-line Nagad, or receipt sheets.
function refIn(text: string): string {
  const fromLine = /^\s*Ref\s*:\s*(.+)$/im.exec(text)?.[1];
  const fromSheet = sheetValue(text, 'রেফারেন্স|Reference');
  const inline = /\bRef\s*:?\s*([^.\n]+)/i.exec(text)?.[1];
  const raw = (fromLine ?? fromSheet ?? inline ?? '')
    .replace(/\s*\b(?:Fee|Charge|Comm|Balance|Bal|NetBal|Trx\s?ID|Txn\s?ID)\b.*$/i, '')
    .replace(/^[\s.,;:'"“”]+|[\s.,;:'"“”]+$/g, '')
    .trim();
  if (!raw || raw.length <= 1 || SHEET_NOISE.test(raw)) return '';
  return raw;
}

// Removes shop codes such as -RM12345 and a phone number written after a name.
function cleanName(raw: string): string {
  const name = raw
    .replace(/^A\/C[\s:]+/i, '')
    .replace(/\s+Tk[\s.]*\d.+$/i, '')
    .replace(/-\s?RM\d+.*$/i, '')
    .replace(/\s*(?:tap\s+(?:to|for)|for\s+details|বিস্তারিত).*$/i, '')
    .replace(/-\d+$/, '')
    .replace(/^[\s.,;:'"“”।-]+|[\s.,;:'"“”।-]+$/g, '');
  if (!name || SHEET_NOISE.test(name)) return '';
  const words = name.replace(/[_\s]*01\d{9}(?:-\d)?/g, '').trim();
  if (words && SHEET_NOISE.test(words)) return '';
  return words || PHONE.exec(name)?.[0] || '';
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

function describe(type: Type, text: string, main: string): Pick<Sms, 'direction' | 'kind' | 'name' | 'note'> {
  if (type === 'recharge') {
    return { direction: 'out', kind: 'payment', name: 'Mobile recharge', note: RECHARGED.exec(text)?.[1] ?? '' };
  }
  if (type === 'in') {
    const special = SPECIAL.exec(main)?.[0] ?? '';
    const from = cleanName(
      line(text, 'Sender|From|Customer|Uddokta|Agent') ??
        sheetValue(text, 'একাউন্ট|Account|Sender|From|এজেন্ট|Agent') ??
        LAST_FROM.exec(main)?.[1] ??
        '',
    );
    const name = /cashback|remittance|incentive/i.test(special) ? capital(special) : from || capital(special);
    const kind: Kind = /cash[\s-]?in\b/i.test(main) ? 'cashin' : special ? 'other' : 'received';
    return { direction: 'in', kind, name: name || 'Money received', note: '' };
  }
  const keys =
    type === 'sent'
      ? 'Receiver|Recipient|To'
      : type === 'cashout'
        ? 'Uddokta|Agent'
        : 'Merchant Name|Merchant|Biller Name|Biller|Receiver|To';
  const atmPlace = type === 'cashout' ? /\batm\s+at\s+(.+?)(?=\s+on\s+\d|\s+(?:Avl|Bal|Tk|BDT|from|A\/C|Ref|Trx|Txn)|[.,;\n]|$)/i.exec(text)?.[1] : undefined;
  const bnLineMatch = /^(?:পেমেন্ট\s+সফল(?:\s+হয়েছে)?|সেন্ড\s*মানি\s+সফল(?:\s+হয়েছে)?|ক্যাশ\s*আউট\s+সফল(?:\s+হয়েছে)?|সর্বমোট|মোট)\b/im;
  const bnRaw = BN_TO.exec(text)?.[1] ?? BN_AFTER.exec(text)?.[1];
  const raw =
    line(text, keys) ??
    atmPlace ??
    BEFORE_SUCCESSFUL.exec(text)?.[1] ??
    AFTER_TO.exec(text)?.[1] ??
    AT_PLACE.exec(text)?.[1] ??
    bnRaw?.replace(/^(?:আপনি\s+|পেমেন্ট\s+|.*?টাকা\s+)/, '') ??
    sheetValue(text, 'একাউন্ট|Account|মার্চেন্ট|Merchant|এজেন্ট|Agent') ??
    '';
  void bnLineMatch;
  const number = type === 'payment' ? undefined : PHONE.exec(raw)?.[0];
  const unknown = type === 'payment' && /loan/i.test(main) ? 'Loan repayment' : KIND_NAMES[type];
  return { direction: 'out', kind: type, name: number ?? (cleanName(raw) || unknown), note: '' };
}

export function readSms(body: string, received: number): Sms {
  const text = toAsciiDigits(body.normalize('NFC').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim());
  const first = ANY_AMOUNT.exec(text);
  const sms: Sms = {
    result: 'skip',
    direction: 'out',
    kind: 'payment',
    name: '',
    note: '',
    amount: toPaisa(matchMoney(AMOUNT_LINE, text) ?? (first ? (first[1] ?? first[2]) : undefined)) ?? 0,
    fee: toPaisa(matchMoney(FEE, text)) ?? 0,
    time: resolveTime(text, received),
    balance: toPaisa(BALANCE.exec(text)?.[1]),
    trxId: (TRX_ID.exec(text)?.[1] ?? '').toUpperCase(),
  };
  if (!first) return { ...sms, balance: null };
  // Never parse scrolling multi-transaction list dumps (prevents mixing rows & leaking UI labels).
  if (countDistinctTrxIds(text) > 1) return { ...sms, balance: null };
  // Prefer strict labeled reader for single opened Flutter receipt sheets (bKash/Nagad/Rocket).
  const sheet = readReceiptSheet(text, received);
  if (sheet) return sheet;

  const cut = text.search(DETAILS);
  const main = cut < 0 ? text : text.slice(0, cut);
  if (CAME_BACK.test(main)) return { ...sms, result: 'back' };
  if (FAILED.test(main) || RESERVED.test(main) || OTP.test(text)) return { ...sms, balance: null };

  const end = first.index + first[0].length;
  const type = typeOf(text.slice(0, first.index).trim() || text.slice(end, end + 40)) ?? typeOf(main);
  const confirmedRecharge = type === 'recharge' && /\b(?:was\s+)?successful\b/i.test(main);
  const isBankAlert =
    sms.balance !== null && /\b(?:a\/c|account|card|debited|credited|withdrawn|deposited)\b/i.test(text);
  const confirmedNotif = (CONFIRMED_NOTIF.test(text) || CONFIRMED_NOTIF_BN.test(text)) && !PROMO.test(text);
  // Offers and codes have no transaction ID. Cashback/bank alerts have balance; confirmed push notifications may omit both.
  if (!sms.trxId && !(type === 'in' && sms.balance !== null) && !confirmedRecharge && !isBankAlert && !confirmedNotif) {
    return { ...sms, balance: null };
  }
  if (!type) return { ...sms, result: 'check' };
  const described = describe(type, text, main);
  return { ...sms, result: 'entry', ...described, note: described.note || refIn(text) };
}

// For a pasted SMS, where the sender name is missing.
export function guessWallet(text: string): Wallet {
  if (/TrxID/i.test(text)) return 'bkash';
  return /A\/C|TxnId\s*:?\s*\d{8,}/i.test(text) ? 'rocket' : 'nagad';
}

const DAY = 86400000;
const DEDUP_WINDOW = 10 * 60000;
const cache = new Map<number, Sms>();

const MFS_LABEL: Record<Exclude<Wallet, 'bank' | 'cash'>, string> = {
  bkash: 'bKash',
  nagad: 'Nagad',
  rocket: 'Rocket',
};

const CREDIT_CARD_RE =
  /(?:\bcredit\s+card\b|\b(?:avail(?:able)?\s+)?(?:credit|card)\s+limit\b|\bavl\.?\s*limit\b)/i;

export function isCreditCardMessage(text: string): boolean {
  if (/\bdebit\s+card\b/i.test(text)) return false;
  return CREDIT_CARD_RE.test(text);
}

// Extracts masked bank A/C or card last 3-6 digits, preferring owner/source clauses over recipient accounts.
export function extractAccountSuffix(text: string): string | undefined {
  const clean = toAsciiDigits(text);
  const owner =
    /\byour\s+(?:credit\s+|debit\s+)?(?:a\/c|acct?|account|card)\s*(?:no\.?|number|ending|#|is|:)?\s*(?:[*xX•.-]+\s*)+(\d{3,6})\b/i.exec(clean) ??
    /\b(?:from|debited\s+from|credited\s+to)\s+(?:your\s+)?(?:a\/c|acct?|account|card)\s*(?:no\.?|number|ending|#|is|:)?\s*(?:[*xX•.-]+\s*)+(\d{3,6})\b/i.exec(clean) ??
    /\byour\s+(?:credit\s+|debit\s+)?(?:card|a\/c|account)\s+ending\s*(?:in|:)?\s*(\d{3,6})\b/i.exec(clean);
  if (owner) return owner[1];
  const scrubbed = clean.replace(/\bto\s+(?:beneficiary\s+)?(?:a\/c|acct?|account)\s*(?:no\.?|number|#|:)?\s*(?:[*xX•.-]+\s*)+\d{3,6}\b/gi, '');
  const m =
    /\b(?:a\/c|acct?|account|card)\s*(?:no\.?|number|ending|#|is|:)?\s*(?:[*xX•.-]+\s*)+(\d{3,6})\b/i.exec(scrubbed) ??
    /\b(?:card\s+ending|a\/c\s+ending|account\s+ending)\s*(?:in|:)?\s*(\d{3,6})\b/i.exec(scrubbed) ??
    /(?:[*xX•]{2,})(\d{3,6})\b/.exec(scrubbed);
  if (!m) return undefined;
  const digits = m[1];
  // Never confuse a BD mobile number fragment with a short 4-digit account suffix unless masked.
  return digits.length >= 3 && digits.length <= 6 ? digits : undefined;
}

const ADD_MONEY_RE = /\b(?:add\s+money|ibanking|bank\s+to\s+(?:bkash|nagad|rocket)|deposit\s+from\s+ibanking)\b/i;

function sourceBankKeyOf(text: string): string | null {
  if (!ADD_MONEY_RE.test(text)) return null;
  for (const [re, label] of BANK_LABELS) {
    if (re.test(text)) return label.toLowerCase();
  }
  return null;
}

type Anchor = {
  wallet: Wallet;
  bankKey?: string;
  bankName?: string;
  accountSuffix?: string;
  subId?: number;
  isCard?: boolean;
  amount: number;
  anchorTime: number;
  anchorOrder: number;
  anchorEntryId: string | null;
};

type EntryMeta = {
  order: number;
  hasBalance: boolean;
  accountKey: string;
};

// Builds the whole list from the saved messages and the entries added by hand.
export function build(messages: Message[], manual: Manual[], overrides?: Overrides) {
  const entries: Entry[] = [];
  const toCheck: ToCheck[] = [];
  const rawPings: MissingPing[] = [];
  const balances: Balances = {};
  const anchors = new Map<string, Anchor>();
  const entryMeta = new Map<string, EntryMeta>();
  const seen = new Set<string>();
  const applyOverride = (id: string, rawName: string, rawNote: string, rawKind: Kind, fallbackDirection: Direction) => {
    const rule = overrides?.rules?.[rawName.toLowerCase()];
    const ov = overrides?.entryOverrides?.[id];
    const name = ov?.label || rule?.label || rawName;
    const category = ov?.category ?? rule?.category ?? null;
    const note =
      ov?.note !== undefined && ov.note !== null
        ? ov.note
        : rule?.note !== undefined && rule.note !== null
          ? rule.note
          : rawNote;
    const excluded = ov?.excluded === 1;
    const explicitKind = ov?.kind ?? rule?.kind ?? null;
    let kind: Kind = rawKind;
    let mlKind = false;
    let direction: Direction = fallbackDirection;
    if (explicitKind) {
      kind = explicitKind;
      direction = directionForKind(kind);
    } else if (overrides?.kindClassifier) {
      const text = [name, rawName, note].filter(Boolean).join(' ');
      const pred = overrides.kindClassifier.predictKind(rawKind, text);
      if (pred && pred.kind in KIND_NAMES && pred.kind !== rawKind) {
        kind = pred.kind as Kind;
        direction = directionForKind(kind);
        mlKind = true;
      }
    }
    return { rawName, rawKind, name, category, note, excluded, kind, direction, mlKind };
  };

  const parsed: {
    m: Message;
    wallet: Wallet;
    sms: Sms;
    bankName?: string;
    bankKey?: string;
    subId: number | null;
    accountSuffix?: string;
    isCard: boolean;
  }[] = [];
  for (const m of messages) {
    const wallet = walletOf(m.sender);
    if (!wallet) continue;
    const sms = cache.get(m.id) ?? readSms(m.body, m.time);
    cache.set(m.id, sms);
    const bankName = wallet === 'bank' ? bankNameOf(m.sender) : undefined;
    const bankKey = bankName?.toLowerCase();
    const subId = typeof m.subId === 'number' && m.subId >= 0 ? m.subId : null;
    const isCard = wallet === 'bank' ? isCreditCardMessage(m.body) : false;
    const accountSuffix = wallet === 'bank' ? extractAccountSuffix(m.body) : undefined;
    parsed.push({ m, wallet, sms, bankName, bankKey, subId, accountSuffix, isCard });
  }
  parsed.sort((a, b) => a.sms.time - b.sms.time || a.m.time - b.m.time || a.m.id - b.m.id);

  // Discover distinct SIM slots per MFS wallet and distinct A/C / Card accounts per bank.
  const mfsSubs = new Map<Wallet, number[]>();
  const anchoredMfsSubs = new Map<Wallet, number[]>();
  const bankSuffixes = new Map<string, Set<string>>();
  const cardSuffixes = new Map<string, Set<string>>();

  for (const p of parsed) {
    if (p.sms.result === 'skip') continue;
    if (p.wallet === 'bank' && p.bankKey) {
      if (p.accountSuffix) {
        const target = p.isCard ? cardSuffixes : bankSuffixes;
        let set = target.get(p.bankKey);
        if (!set) {
          set = new Set();
          target.set(p.bankKey, set);
        }
        set.add(p.accountSuffix);
      }
    } else if (p.wallet !== 'bank' && p.wallet !== 'cash' && p.subId !== null) {
      const list = mfsSubs.get(p.wallet) ?? [];
      if (!list.includes(p.subId)) {
        list.push(p.subId);
        list.sort((a, b) => a - b);
        mfsSubs.set(p.wallet, list);
      }
      if (p.sms.balance !== null) {
        const aList = anchoredMfsSubs.get(p.wallet) ?? [];
        if (!aList.includes(p.subId)) {
          aList.push(p.subId);
          aList.sort((a, b) => a - b);
          anchoredMfsSubs.set(p.wallet, aList);
        }
      }
    }
  }

  const mfsAccountKey = (wallet: Wallet, subId: number | null, overrideKey?: string | null): string => {
    if (overrideKey) return overrideKey;
    const subs = mfsSubs.get(wallet) ?? [];
    if (subs.length <= 1) return wallet;
    if (subId !== null) return `${wallet}:sub:${subId}`;
    const anchoredSubs = anchoredMfsSubs.get(wallet) ?? [];
    if (anchoredSubs.length === 1) return `${wallet}:sub:${anchoredSubs[0]}`;
    const def = overrides?.defaultAccounts?.[wallet];
    if (def && subs.some((s) => `${wallet}:sub:${s}` === def)) return def;
    return ''; // Ambiguous across 2+ anchored SIMs; leave unlinked rather than corrupting the wrong SIM.
  };

  const bankAccountKey = (
    bankKey: string | undefined,
    isCard: boolean,
    suffix: string | undefined,
    overrideKey?: string | null,
  ): string => {
    if (overrideKey) return overrideKey;
    if (!bankKey) return 'bank';
    if (isCard) {
      if (suffix) return `card:${bankKey}:${suffix}`;
      const cards = cardSuffixes.get(bankKey);
      if (cards && cards.size === 1) return `card:${bankKey}:${[...cards][0]}`;
      return cards && cards.size > 1 ? '' : `card:${bankKey}`;
    }
    if (suffix) return `bank:${bankKey}:${suffix}`;
    const accts = bankSuffixes.get(bankKey);
    if (accts && accts.size === 1) return `bank:${bankKey}:${[...accts][0]}`;
    if (accts && accts.size > 1) {
      const def = overrides?.defaultAccounts?.[`bank:${bankKey}`];
      if (def && [...accts].some((s) => `bank:${bankKey}:${s}` === def)) return def;
      return '';
    }
    return `bank:${bankKey}`;
  };

  const labelForAccountKey = (key: string, wallet: Wallet, bankName?: string, subId?: number, suffix?: string, isCard?: boolean) => {
    if (wallet === 'bank') {
      const base = bankName || 'Bank';
      const bk = base.toLowerCase();
      if (isCard) {
        const count = cardSuffixes.get(bk)?.size ?? 0;
        return count > 0 && suffix ? `${base} Card ·•${suffix}` : `${base} Card`;
      }
      const count = bankSuffixes.get(bk)?.size ?? 0;
      return count > 1 && suffix ? `${base} ·•${suffix}` : base;
    }
    const base = wallet === 'cash' ? 'Cash' : MFS_LABEL[wallet];
    const subs = mfsSubs.get(wallet) ?? [];
    if (subs.length > 1 && subId !== undefined) {
      const slot = subs.indexOf(subId);
      if (slot >= 0) return `${base} · SIM ${slot + 1}`;
    }
    return key === wallet ? base : base;
  };

  for (let order = 0; order < parsed.length; order++) {
    const { m, wallet, sms, bankName, bankKey, subId, accountSuffix, isCard } = parsed[order];
    const entryIdPreview = `s${m.id}`;
    const overrideAcct = overrides?.entryOverrides?.[entryIdPreview]?.accountKey ?? null;
    const accountKey =
      wallet === 'bank'
        ? bankAccountKey(bankKey, isCard, accountSuffix, overrideAcct)
        : mfsAccountKey(wallet, subId, overrideAcct);
    const setAnchor = (anchorEntryId: string | null) => {
      if (sms.balance === null || !accountKey) return;
      anchors.set(accountKey, {
        wallet,
        bankKey,
        bankName,
        accountSuffix,
        subId: subId ?? undefined,
        isCard,
        amount: sms.balance,
        anchorTime: sms.time,
        anchorOrder: order,
        anchorEntryId,
      });
    };

    if (sms.result === 'back') {
      setAnchor(null);
      // The money came back, so mark the newest matching entry from the last 7 days.
      const paid = [...entries]
        .reverse()
        .find(
          (e) =>
            e.wallet === wallet &&
            e.direction === 'out' &&
            e.returnedAt === null &&
            e.amount === sms.amount &&
            sms.time - e.time < 7 * DAY,
        );
      if (paid) paid.returnedAt = sms.time;
      continue;
    }
    if (sms.result === 'skip') {
      if (wallet !== 'bank') {
        const ping = readPushPing(m.body, m.time);
        if (ping) rawPings.push({ id: m.id, wallet, body: m.body, ...ping });
      }
      continue;
    }

    if (sms.trxId) {
      const key = `${wallet} ${sms.trxId}`;
      if (seen.has(key)) {
        const existing = entries.find((e) => !e.manual && e.wallet === wallet && e.trxId === sms.trxId);
        const existingMeta = existing ? entryMeta.get(existing.id) : undefined;
        // Upgrade receipt-sheet / notification-only entry when the authoritative SMS arrives with balance.
        if (existing && existingMeta && sms.balance !== null && !existingMeta.hasBalance) {
          const isWeakName = (n: string) =>
            !n || /^[\s\d*X-]+$/.test(n) || n === KIND_NAMES[existing.rawKind];
          const rawName = !isWeakName(existing.rawName) ? existing.rawName : sms.name;
          const rawNote = existing.note || sms.note;
          const applied = applyOverride(existing.id, rawName, rawNote, sms.kind, sms.direction);
          existing.sms = m.body;
          existing.time = sms.time;
          existing.fee = sms.fee > 0 ? sms.fee : existing.fee;
          existing.rawName = applied.rawName;
          existing.name = applied.name;
          existing.note = applied.note;
          existing.category = applied.category;
          existing.kind = applied.kind;
          existing.direction = applied.direction;
          existing.mlKind = applied.mlKind;
          existing.counted = !applied.excluded;
          if (!existing.accountKey && accountKey) existing.accountKey = accountKey;
          if (existing.subId === null || existing.subId === undefined) existing.subId = subId;
          if (!existing.accountSuffix && accountSuffix) existing.accountSuffix = accountSuffix;
          existingMeta.hasBalance = true;
          existingMeta.accountKey = existing.accountKey || accountKey;
          existingMeta.order = order;
          setAnchor(existing.id);
        } else {
          setAnchor(null);
        }
        continue;
      }
    }

    let { direction, kind, name } = sms;
    if (sms.result === 'check') {
      if (m.choice === 'skip') {
        setAnchor(null);
        continue;
      }
      if (!m.choice) {
        setAnchor(null);
        toCheck.push({ id: m.id, wallet, time: sms.time, body: m.body });
        continue;
      }
      kind = m.choice as Kind;
      direction = kind === 'received' ? 'in' : 'out';
      name = KIND_NAMES[kind];
    }
    if (wallet === 'bank' && name === 'Payment' && m.sender.trim()) {
      name = `${m.sender.trim()} Payment`;
    }

    const id = `s${m.id}`;
    const applied = applyOverride(id, name, sms.note, kind, direction);
    const matchesWindow = (e: Entry) =>
      !e.manual &&
      e.wallet === wallet &&
      (e.bankName ?? '').toLowerCase() === (bankKey ?? '') &&
      e.direction === applied.direction &&
      e.amount === sms.amount &&
      Math.abs(e.time - sms.time) <= DEDUP_WINDOW;

    if (sms.trxId) {
      // Authoritative SMS replaces any nearby notification-only entry without TrxID.
      const dupIdx = entries.findIndex((e) => !e.trxId && matchesWindow(e));
      const entry: Entry = {
        id,
        manual: null,
        wallet,
        amount: sms.amount,
        fee: sms.fee,
        time: sms.time,
        sms: m.body,
        trxId: sms.trxId,
        bankName,
        accountKey,
        subId,
        accountSuffix,
        isCard,
        counted: !applied.excluded,
        returnedAt: null,
        maybeTwice: false,
        ...applied,
      };
      seen.add(`${wallet} ${sms.trxId}`);
      if (dupIdx >= 0) {
        const old = entries[dupIdx];
        entry.returnedAt = old.returnedAt;
        entryMeta.delete(old.id);
        entries[dupIdx] = entry;
      } else {
        entries.push(entry);
      }
      entryMeta.set(id, { order, hasBalance: sms.balance !== null, accountKey });
      setAnchor(id);
      continue;
    }

    // No-TrxID notification is skipped if an entry with the same account/direction/amount already exists nearby.
    const existingDup = entries.find(matchesWindow);
    if (existingDup) {
      setAnchor(existingDup.id);
      continue;
    }

    const entry: Entry = {
      id,
      manual: null,
      wallet,
      amount: sms.amount,
      fee: sms.fee,
      time: sms.time,
      sms: m.body,
      trxId: '',
      bankName,
      accountKey,
      subId,
      accountSuffix,
      isCard,
      counted: !applied.excluded,
      returnedAt: null,
      maybeTwice: false,
      ...applied,
    };
    entries.push(entry);
    entryMeta.set(id, { order, hasBalance: sms.balance !== null, accountKey });
    setAnchor(id);
  }

  for (const m of manual) {
    const { id, counted, name, note, kind, direction, ...rest } = m;
    const maybeTwice =
      m.wallet !== 'cash' &&
      entries.some(
        (e) =>
          !e.manual &&
          e.wallet === m.wallet &&
          e.direction === direction &&
          e.amount === m.amount &&
          Math.abs(e.time - m.time) < DAY,
      );
    const trxId = (TRX_ID.exec(m.sms)?.[1] ?? '').toUpperCase();
    const entryId = `h${id}`;
    const applied = applyOverride(entryId, name, note, kind, direction);
    const overrideAcct = overrides?.entryOverrides?.[entryId]?.accountKey ?? m.accountKey ?? null;
    const subsForWallet = m.wallet === 'bank' ? [] : (mfsSubs.get(m.wallet) ?? []);
    const defForWallet = m.wallet === 'bank' ? '' : (overrides?.defaultAccounts?.[m.wallet] ?? '');
    const validDefForWallet =
      defForWallet && subsForWallet.some((s) => `${m.wallet}:sub:${s}` === defForWallet) ? defForWallet : '';
    const resolvedAcct =
      overrideAcct ||
      (m.wallet === 'bank'
        ? ''
        : subsForWallet.length <= 1
          ? m.wallet
          : validDefForWallet);
    entries.push({
      ...rest,
      ...applied,
      id: entryId,
      manual: m,
      trxId,
      accountKey: resolvedAcct,
      counted: counted === 1 && !applied.excluded,
      returnedAt: null,
      maybeTwice,
    });
  }

  // Compute exact or rolled-forward remaining balance per anchored account (SIM- and A/C-aware).
  const bankBalances: BankBalance[] = [];
  const accounts: AccountBalance[] = [];
  const mfsAgg = new Map<Wallet, BalanceInfo[]>();
  const bankAnchorsByName = new Map<string, { key: string; anchor: Anchor }[]>();
  for (const [key, anchor] of anchors) {
    if (anchor.wallet === 'bank' && !anchor.isCard && anchor.bankKey) {
      const list = bankAnchorsByName.get(anchor.bankKey) ?? [];
      list.push({ key, anchor });
      bankAnchorsByName.set(anchor.bankKey, list);
    }
  }

  for (const [accountKey, anchor] of anchors) {
    let amount = anchor.amount;
    let time = anchor.anchorTime;
    let estimated = false;
    let deltaCount = 0;
    let deltaAmount = 0;

    for (const e of entries) {
      if (e.id === anchor.anchorEntryId || e.returnedAt !== null || e.maybeTwice) continue;
      if (!e.manual) {
        const meta = entryMeta.get(e.id);
        const directMatch = meta && meta.accountKey === accountKey;
        if (directMatch) {
          if (meta.order <= anchor.anchorOrder || meta.hasBalance || e.time < anchor.anchorTime) continue;
          if (e.direction === 'in') {
            amount += e.amount;
            deltaAmount += e.amount;
          } else {
            const cost = e.amount + e.fee;
            amount = Math.max(0, amount - cost);
            deltaAmount -= cost;
          }
          estimated = true;
          deltaCount += 1;
          time = Math.max(time, e.time);
          continue;
        }
        // Cross-account Add Money / iBanking source debit when the bank itself has no matching debit SMS.
        if (
          anchor.wallet === 'bank' &&
          !anchor.isCard &&
          anchor.bankKey &&
          e.wallet !== 'bank' &&
          e.wallet !== 'cash' &&
          e.direction === 'in' &&
          e.time > anchor.anchorTime
        ) {
          const srcBank = sourceBankKeyOf(e.sms);
          const matchingBanks = srcBank ? bankAnchorsByName.get(srcBank) : undefined;
          if (srcBank === anchor.bankKey && matchingBanks && matchingBanks.length === 1) {
            const hasBankDebit = entries.some(
              (other) =>
                other.wallet === 'bank' &&
                (other.bankName ?? '').toLowerCase() === srcBank &&
                other.direction === 'out' &&
                other.amount === e.amount &&
                Math.abs(other.time - e.time) <= 30 * 60_000,
            );
            if (!hasBankDebit) {
              amount = Math.max(0, amount - e.amount);
              deltaAmount -= e.amount;
              estimated = true;
              deltaCount += 1;
              time = Math.max(time, e.time);
            }
          }
        }
        continue;
      }
      // Manual entries only affect an account when explicitly linked (or when that wallet has only 1 account).
      if (!e.accountKey || e.accountKey !== accountKey) continue;
      if (e.time <= anchor.anchorTime) continue;
      if (e.direction === 'in') {
        amount += e.amount;
        deltaAmount += e.amount;
      } else {
        const cost = e.amount + e.fee;
        amount = Math.max(0, amount - cost);
        deltaAmount -= cost;
      }
      estimated = true;
      deltaCount += 1;
      time = Math.max(time, e.time);
    }

    const info: BalanceInfo = {
      amount,
      time,
      anchorTime: anchor.anchorTime,
      estimated,
      deltaCount,
      deltaAmount,
    };
    const acct: AccountBalance = {
      key: accountKey,
      wallet: anchor.wallet,
      label: labelForAccountKey(accountKey, anchor.wallet, anchor.bankName, anchor.subId, anchor.accountSuffix, anchor.isCard),
      bankKey: anchor.bankKey,
      bankName: anchor.bankName,
      accountSuffix: anchor.accountSuffix,
      subId: anchor.subId,
      isCard: anchor.isCard,
      ...info,
    };
    accounts.push(acct);

    if (anchor.wallet === 'bank') {
      if (!anchor.isCard && anchor.bankKey && anchor.bankName) {
        bankBalances.push({
          key: accountKey,
          name: acct.label,
          ...info,
        });
      }
    } else {
      const list = mfsAgg.get(anchor.wallet) ?? [];
      list.push(info);
      mfsAgg.set(anchor.wallet, list);
    }
  }

  for (const [wallet, list] of mfsAgg) {
    balances[wallet] = {
      amount: list.reduce((s, b) => s + b.amount, 0),
      time: Math.max(...list.map((b) => b.time)),
      anchorTime: Math.max(...list.map((b) => b.anchorTime)),
      estimated: list.some((b) => b.estimated),
      deltaCount: list.reduce((s, b) => s + b.deltaCount, 0),
      deltaAmount: list.reduce((s, b) => s + b.deltaAmount, 0),
    };
  }

  accounts.sort((a, b) => {
    if (Boolean(a.isCard) !== Boolean(b.isCard)) return a.isCard ? 1 : -1;
    if (a.wallet !== b.wallet) return ['bkash', 'nagad', 'rocket', 'bank', 'cash'].indexOf(a.wallet) - ['bkash', 'nagad', 'rocket', 'bank', 'cash'].indexOf(b.wallet);
    return a.label.localeCompare(b.label);
  });

  bankBalances.sort((a, b) => b.time - a.time);
  if (bankBalances.length > 0) {
    balances.bank = {
      amount: bankBalances.reduce((sum, b) => sum + b.amount, 0),
      time: Math.max(...bankBalances.map((b) => b.time)),
      anchorTime: Math.max(...bankBalances.map((b) => b.anchorTime)),
      estimated: bankBalances.some((b) => b.estimated),
      deltaCount: bankBalances.reduce((sum, b) => sum + b.deltaCount, 0),
      deltaAmount: bankBalances.reduce((sum, b) => sum + b.deltaAmount, 0),
    };
  }

  entries.reverse(); // so the later message comes first when two have the same minute
  entries.sort((a, b) => b.time - a.time);

  // Surface entries after a wallet's earliest balance anchor that could not be matched to a specific SIM/bank account.
  const minAnchorByWallet = new Map<Wallet, number>();
  for (const acct of accounts) {
    if (acct.isCard) continue;
    const prev = minAnchorByWallet.get(acct.wallet);
    if (prev === undefined || acct.anchorTime < prev) minAnchorByWallet.set(acct.wallet, acct.anchorTime);
  }
  const unlinkedEntries = entries.filter((e) => {
    if (e.returnedAt !== null || e.maybeTwice || e.accountKey) return false;
    const minAnchor = minAnchorByWallet.get(e.wallet);
    return minAnchor !== undefined && e.time > minAnchor;
  });

  // Suppress any hollow push ping if a real SMS/notification/manual entry exists for the same wallet within ±5 min.
  const PING_MATCH_WINDOW = 5 * 60000;
  const pushPings: MissingPing[] = [];
  for (const ping of [...rawPings].sort((a, b) => b.time - a.time)) {
    const matched = entries.some((e) => e.wallet === ping.wallet && Math.abs(e.time - ping.time) <= PING_MATCH_WINDOW);
    if (matched) continue;
    const dup = pushPings.some(
      (p) => p.wallet === ping.wallet && p.kind === ping.kind && Math.abs(p.time - ping.time) <= 2 * 60000,
    );
    if (!dup) pushPings.push(ping);
  }
  return { entries, toCheck: toCheck.reverse(), balances, bankBalances, accounts, unlinkedEntries, pushPings };
}
