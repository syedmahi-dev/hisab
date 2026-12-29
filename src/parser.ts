// Turns wallet SMS into entries. No imports here, so the tests run on a computer without a phone.
// Money is always in paisa (1 taka = 100 paisa), so totals are exact.

export type Wallet = 'bkash' | 'nagad' | 'rocket' | 'bank' | 'cash';
export type Direction = 'in' | 'out';
export type Kind = 'sent' | 'payment' | 'cashout' | 'received' | 'cashin' | 'other';

// One SMS saved in SQLite. "choice" is what I picked in "Messages to check".
export type Message = { id: number; sender: string; time: number; body: string; choice: string | null };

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
};

export type Rule = { match: string; category: string | null; label: string | null; note?: string | null };
export type EntryOverride = {
  entryId: string;
  category: string | null;
  label: string | null;
  note?: string | null;
  excluded?: number | null;
};
export type Overrides = { rules?: Record<string, Rule>; entryOverrides?: Record<string, EntryOverride> };

export type Entry = Omit<Manual, 'id' | 'counted'> & {
  id: string;
  rawName: string; // original parsed or manual name, used to key remembered rules
  category: string | null; // explicit override category ID, or null for auto
  manual: Manual | null; // null means it came from an SMS
  trxId: string;
  counted: boolean;
  excluded: boolean; // user-marked self-transfer or pass-through excluded from totals
  bankName?: string; // normalized bank sender label for per-bank balance filtering
  returnedAt: number | null;
  maybeTwice: boolean;
};

export type ToCheck = { id: number; wallet: Wallet; time: number; body: string };
export type Balances = Partial<Record<Wallet, { amount: number; time: number }>>;
export type BankBalance = { key: string; name: string; amount: number; time: number };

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
  /\b(?:ab\s*bank|ibbl|islami\s*bank|brac\s*bank|bracbank|city\s*bank|citybank|citytouch|ebl|eastern\s*bank|dbbl|dutch[\s-]*bangla|pubali|sonali|mtb|ucb|prime\s*bank|primebank|scb|hsbc|sebl|bank\s*asia|bankasia|dhaka\s*bank|dhakabank|trust\s*bank|ific|jamuna\s*bank|exim\s*bank|mercantile|one\s*bank|nrbc?|agrani|janata|rupali|cellfin|nexuspay)\b/i;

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
];

export function bankNameOf(sender: string): string {
  const clean = sender.trim();
  return BANK_LABELS.find(([re]) => re.test(clean))?.[1] ?? (clean || 'Bank');
}

const TK = String.raw`(?:Tk\.?|BDT|৳)\s*(\d[\d,]*(?:\.\d+)?)`;
const ANY_AMOUNT = new RegExp(TK, 'i');
const AMOUNT_LINE = new RegExp(String.raw`Amount\s*:?\s*` + TK, 'i');
const FEE = new RegExp(String.raw`\b(?:Fee|Charge)\s*:?\s*` + TK, 'i');
const BALANCE = /\b(?:Avl\.?\s*)?Bal(?:ance)?\b\s*:?\s*(?:(?:Tk\.?|BDT|৳)\s*)?(\d[\d,]*(?:\.\d+)?)/i;
const TRX_ID = /T(?:rx|xn)\s?ID\s*:?\s*([A-Z0-9]{6,})/i;

// From the first of these words on, the SMS only gives extra details.
// I can type anything after "Ref", so that part never decides what the message means.
const DETAILS = /\b(?:Ref|Fee|Charge|Comm|Balance|Bal|NetBal|Avl)\b|T(?:rx|xn)\s?ID/i;
const CAME_BACK = /\b(?:reversed|returned|refunded)\b/i;
const FAILED = /\b(?:failed|unsuccessful|declined|cancell?ed)\b/i;
const RESERVED = /\bis\s+being\s+reserved\b/i;
const OTP = /\b(?:otp|verification\s+code|one[\s-]?time\s+password|pin\s+code|login\s+code)\b/i;
const SPECIAL = /cashback|remittance|incentive|deposit|refund|interest|salary/i;
const PHONE = /01\d{9}/;
const RECHARGED = /(?:for|to|mobile|number|no)\s*:?\s*([\d*X]{8,})/i;
const BEFORE_SUCCESSFUL = /(?<![A-Za-z])(?:to|from)\s+(.+?)\s+(?:is\s+)?successful/i;
const AFTER_TO =
  /(?<![A-Za-z])(?:to|from)\s+(?:A\/C\s*:?\s*)?["“]?\s*(.+?)\s*["”]?\s*(?=\bTk|\bBDT|\bID\b|\bBill\b|\bFee\b|\bComm\b|\bYour\b|\bAvl\b|\bBalance\b|Txn|Trx|[,;\n]|$)/i;
const AT_PLACE =
  /\bat\s+(.+?)(?=\s+on\s+\d|\s+(?:Avl|Bal|Tk|BDT|from|A\/C|Ref|Trx|Txn)|[.,;\n]|$)/i;
const LAST_FROM = /^[\s\S]*\bfrom\s+(.+?)(?:\s+(?:is\s+)?successful)?\.?\s*$/i;

type Type = 'recharge' | 'in' | 'cashout' | 'sent' | 'payment';

// The first match wins, so the order matters.
const TYPES: [Type, RegExp][] = [
  ['recharge', /recharge|top[\s-]?up/i],
  ['in', /received|credited|deposited|cashback|refund|add\s+money|cash[\s-]?in\b|salary/i],
  ['cashout', /cash[\s-]?out|withdraw|\batm\b/i],
  ['sent', /send\s?money|money\s+sent|\bsent\b|fund\s+transfer|\btransfer\b|\bnpsb\b|\bbeftn\b|\brtgs\b/i],
  ['payment', /payment|\bpaid\b|\bbill\b|purchase|merchant|\bpos\b|e-?com/i],
];
const typeOf = (words: string): Type | null => TYPES.find(([, rule]) => rule.test(words))?.[0] ?? null;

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

const SLASH_DATE = /(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/;
const WORD_DATE = /(\d{1,2})-([A-Z]{3})[A-Z]*-(\d{2,4})\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)?/i;
const MONTHS = 'janfebmaraprmayjunjulaugsepoctnovdec';

// SMS times are Bangladesh time, which is 6 hours ahead of UTC all year.
function dhaka(year: number, month: number, day: number, hour: number, minute: number): number | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  return Date.UTC(year, month - 1, day, hour - 6, minute);
}

// bKash and Nagad write 08/12/2026 12:02. Rocket writes 28-DEC-26 11:30:50 am.
function timeIn(text: string): number | null {
  const a = SLASH_DATE.exec(text);
  if (a) return dhaka(Number(a[3]), Number(a[2]), Number(a[1]), Number(a[4]), Number(a[5]));
  const b = WORD_DATE.exec(text);
  if (!b) return null;
  const place = MONTHS.indexOf(b[2].toLowerCase());
  const year = b[3].length === 2 ? 2000 + Number(b[3]) : Number(b[3]);
  const half = (b[6] ?? '').toLowerCase();
  const hour = half ? (Number(b[4]) % 12) + (half === 'pm' ? 12 : 0) : Number(b[4]);
  return dhaka(year, place % 3 === 0 ? place / 3 + 1 : 0, Number(b[1]), hour, Number(b[5]));
}

// Nagad and bill receipts use lines such as "Merchant: DEMO STORE".
function line(text: string, keys: string): string | null {
  return new RegExp(`^\\s*(?:${keys})\\s*:\\s*(.+)$`, 'im').exec(text)?.[1]?.trim() ?? null;
}

// Extracts meaningful Ref context from inline bKash or multi-line Nagad messages.
function refIn(text: string): string {
  const fromLine = /^\s*Ref\s*:\s*(.+)$/im.exec(text)?.[1];
  const inline = /\bRef\s*:?\s*([^.\n]+)/i.exec(text)?.[1];
  const raw = (fromLine ?? inline ?? '')
    .replace(/\s*\b(?:Fee|Charge|Comm|Balance|Bal|NetBal|Trx\s?ID|Txn\s?ID)\b.*$/i, '')
    .replace(/^[\s.,;:'"“”]+|[\s.,;:'"“”]+$/g, '')
    .trim();
  if (!raw || raw.length <= 1 || /^(?:n\/?a|none|-+)$/i.test(raw)) return '';
  return raw;
}

// Removes shop codes such as -RM12345 and a phone number written after a name.
function cleanName(raw: string): string {
  const name = raw
    .replace(/^A\/C[\s:]+/i, '')
    .replace(/\s+Tk[\s.]*\d.+$/i, '')
    .replace(/-\s?RM\d+.*$/i, '')
    .replace(/-\d+$/, '')
    .replace(/^[\s.,;:'"“”]+|[\s.,;:'"“”]+$/g, '');
  const words = name.replace(/[_\s]*01\d{9}(?:-\d)?/g, '').trim();
  return words || PHONE.exec(name)?.[0] || '';
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

function describe(type: Type, text: string, main: string): Pick<Sms, 'direction' | 'kind' | 'name' | 'note'> {
  if (type === 'recharge') {
    return { direction: 'out', kind: 'payment', name: 'Mobile recharge', note: RECHARGED.exec(text)?.[1] ?? '' };
  }
  if (type === 'in') {
    const special = SPECIAL.exec(main)?.[0] ?? '';
    const from = cleanName(line(text, 'Sender|From|Customer|Uddokta|Agent') ?? LAST_FROM.exec(main)?.[1] ?? '');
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
  const raw =
    line(text, keys) ??
    atmPlace ??
    BEFORE_SUCCESSFUL.exec(text)?.[1] ??
    AFTER_TO.exec(text)?.[1] ??
    AT_PLACE.exec(text)?.[1] ??
    '';
  const number = type === 'payment' ? undefined : PHONE.exec(raw)?.[0];
  const unknown = type === 'payment' && /loan/i.test(main) ? 'Loan repayment' : KIND_NAMES[type];
  return { direction: 'out', kind: type, name: number ?? (cleanName(raw) || unknown), note: '' };
}

export function readSms(body: string, received: number): Sms {
  const text = body.replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
  const first = ANY_AMOUNT.exec(text);
  const sms: Sms = {
    result: 'skip',
    direction: 'out',
    kind: 'payment',
    name: '',
    note: '',
    amount: toPaisa((AMOUNT_LINE.exec(text) ?? first)?.[1]) ?? 0,
    fee: toPaisa(FEE.exec(text)?.[1]) ?? 0,
    time: timeIn(text) ?? received,
    balance: toPaisa(BALANCE.exec(text)?.[1]),
    trxId: (TRX_ID.exec(text)?.[1] ?? '').toUpperCase(),
  };
  if (!first) return sms;

  const cut = text.search(DETAILS);
  const main = cut < 0 ? text : text.slice(0, cut);
  if (CAME_BACK.test(main)) return { ...sms, result: 'back' };
  if (FAILED.test(main) || RESERVED.test(main) || OTP.test(text)) return sms;

  const end = first.index + first[0].length;
  const type = typeOf(text.slice(0, first.index).trim() || text.slice(end, end + 40)) ?? typeOf(main);
  const confirmedRecharge = type === 'recharge' && /\b(?:was\s+)?successful\b/i.test(main);
  const isBankAlert =
    sms.balance !== null && /\b(?:a\/c|account|card|debited|credited|withdrawn|deposited)\b/i.test(text);
  // Offers and codes have no transaction ID. Cashback/bank alerts have balance; some recharge confirmations have neither.
  if (!sms.trxId && !(type === 'in' && sms.balance !== null) && !confirmedRecharge && !isBankAlert) return sms;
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
const cache = new Map<number, Sms>();

// Builds the whole list from the saved messages and the entries added by hand.
export function build(messages: Message[], manual: Manual[], overrides?: Overrides) {
  const entries: Entry[] = [];
  const toCheck: ToCheck[] = [];
  const balances: Balances = {};
  const bankMap = new Map<string, BankBalance>();
  const seen = new Set<string>();
  const applyOverride = (id: string, rawName: string, rawNote: string) => {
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
    return { rawName, name, category, note, excluded };
  };

  for (const m of [...messages].sort((a, b) => a.time - b.time || a.id - b.id)) {
    const wallet = walletOf(m.sender);
    if (!wallet) continue;
    const sms = cache.get(m.id) ?? readSms(m.body, m.time);
    cache.set(m.id, sms);
    const bankName = wallet === 'bank' ? bankNameOf(m.sender) : undefined;
    if (sms.balance !== null) {
      if (wallet === 'bank' && bankName) {
        const bankKey = bankName.toLowerCase();
        bankMap.set(bankKey, { key: bankKey, name: bankName, amount: sms.balance, time: m.time });
      } else {
        balances[wallet] = { amount: sms.balance, time: m.time };
      }
    }

    if (sms.result === 'back') {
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
    if (sms.result === 'skip') continue;

    const key = `${wallet} ${sms.trxId || m.id}`;
    if (seen.has(key)) continue;
    let { direction, kind, name } = sms;
    if (sms.result === 'check') {
      if (m.choice === 'skip') continue;
      if (!m.choice) {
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
    seen.add(key);
    const id = `s${m.id}`;
    const applied = applyOverride(id, name, sms.note);
    entries.push({
      id,
      manual: null,
      direction,
      kind,
      wallet,
      amount: sms.amount,
      fee: sms.fee,
      time: sms.time,
      sms: m.body,
      trxId: sms.trxId,
      bankName,
      counted: !applied.excluded,
      returnedAt: null,
      maybeTwice: false,
      ...applied,
    });
  }

  const bankBalances = [...bankMap.values()].sort((a, b) => b.time - a.time);
  if (bankBalances.length > 0) {
    balances.bank = {
      amount: bankBalances.reduce((sum, b) => sum + b.amount, 0),
      time: Math.max(...bankBalances.map((b) => b.time)),
    };
  }

  for (const m of manual) {
    const { id, counted, name, note, ...rest } = m;
    const maybeTwice =
      m.wallet !== 'cash' &&
      entries.some(
        (e) =>
          !e.manual &&
          e.wallet === m.wallet &&
          e.direction === m.direction &&
          e.amount === m.amount &&
          Math.abs(e.time - m.time) < DAY,
      );
    const trxId = (TRX_ID.exec(m.sms)?.[1] ?? '').toUpperCase();
    const entryId = `h${id}`;
    const applied = applyOverride(entryId, name, note);
    entries.push({
      ...rest,
      ...applied,
      id: entryId,
      manual: m,
      trxId,
      counted: counted === 1 && !applied.excluded,
      returnedAt: null,
      maybeTwice,
    });
  }

  entries.reverse(); // so the later message comes first when two have the same minute
  entries.sort((a, b) => b.time - a.time);
  return { entries, toCheck: toCheck.reverse(), balances, bankBalances };
}
