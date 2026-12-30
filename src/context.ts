// Pure TypeScript context prompt & Pabo/Dibo (lend/borrow) engine.
// Zero React Native imports so node --test verifies all rules directly.
import type { Entry, EntryOverride, Kind, MissingPing, Rule } from './parser';

export type LoanKind = 'lent' | 'borrowed';

export type Loan = {
  id: number;
  entryId: string | null;
  personKey: string;
  personName: string;
  kind: LoanKind;
  amount: number;
  settledAmount: number;
  dueAt: number | null;
  note: string;
  settled: number; // 0 = open, 1 = settled
  createdAt: number;
  settledAt: number | null;
  settledByEntryId: string | null;
};

export type QuickAction = {
  id: string;
  label: string;
  category?: string | null;
  kind?: Kind | null;
  note: string;
  excluded?: boolean;
  loanKind?: LoanKind;
  settleLoanId?: number;
  primary?: boolean;
};

export type PromptReason = 'send' | 'receive' | 'gateway' | 'shop' | 'cashout';

export type PromptItem =
  | { type: 'settle'; key: string; entry: Entry; loan: Loan; remaining: number; actions: QuickAction[] }
  | { type: 'addPing'; key: string; ping: MissingPing }
  | { type: 'classify'; key: string; entry: Entry; reason: PromptReason; subtitle: string; actions: QuickAction[] }
  | { type: 'due'; key: string; loan: Loan; remaining: number; overdueDays: number };

export const GATEWAY_RE =
  /\b(?:sslcommerz|ssl\s*ecom|shurjopay|surjopay|aamarpay|amar\s*pay|portwallet|ekpay|eps\.com\.bd|paystation|fosterpay|spg|bkash\s*checkout|nagad\s*merchant|online\s*payment|e-?com(?:merce)?|payment\s*gateway|pgw)\b/i;

export const GENERIC_SHOP_RE = /\b(?:store|traders|enterprise|telecom|mart|corner|shop|variety|general)\b/i;

const GENERIC_NAMES = new Set([
  'payment',
  'sent',
  'cash out',
  'received',
  'cash in',
  'money received',
  'other money in',
]);
const PHONE_ONLY = /^[\s\d*X+-]+$/;
const BD_PHONE = /(?:\+?88)?(01\d{9})/;
const KNOWN_BANK_CREDIT = /salary|cashback|remittance|refund|interest|incentive|deposit/i;
const KNOWN_SERVICE_RE =
  /recharge|grameenphone|mygp|robi|airtel|banglalink|teletalk|skitto|desco|dpdc|breb|nesco|wzpdcl|bidyut|electric|titas|\bgas\b|wasa|water|rent|basa|basha|house|flat|apartment|maid|bua|caretaker|service\s?charge|host|vps|domain|cloud|server|seba|hosting|ssl|github|vercel|cloudflare|openai|software|saas|internet|broadband|link3|\bisp\b|amber\s?it|carnival|dot\s?internet|shwapno|swapno|agora|meena|chaldal|unimart|grocery|super\s?shop|bazar|foodpanda|food|restaurant|cafe|coffee|kitchen|lunch|dinner|breakfast|kfc|pizza|burger|bakery|sweet|biriyani|kacchi|train|rail|railway|eticket|e-ticket|ticket|pathao|uber|obhai|shohoz|shohoj|metro|\bbus\b|rickshaw|cng|fuel|petrol|flight|airline|biman|us-bangla|novoair|daraz|courier|parcel|aarong|bata|apex|rokomari|othoba|pickaboo|steadfast|redx|fashion|pharmacy|hospital|clinic|diagnostic|medicine|arogga|lazz|square|popular|ibn\s?sina|doctor|school|college|university|academy|tuition|chorki|hoichoi|bongo|netflix|toffee|loan|\bemi\b|credit\s?card|\bdps\b|insurance/i;

const DAY = 86400000;
const RECENT_WINDOW = 72 * 3600000;
const SIX_HOURS = 6 * 3600000;

export const dhakaDayKey = (time: number) => Math.floor((time + SIX_HOURS) / DAY);

// Normalizes counterparty identity so future repayments match even after renaming.
export function personKeyOf(entry: Pick<Entry, 'rawName' | 'sms'>): string {
  const fromRaw = BD_PHONE.exec(entry.rawName.replace(/[\s-]/g, ''));
  if (fromRaw) return `tel:${fromRaw[1]}`;
  const fromSms = BD_PHONE.exec((entry.sms ?? '').replace(/[\s-]/g, ''));
  if (fromSms) return `tel:${fromSms[1]}`;
  const digits = /\b(\d{8,})\b/.exec(entry.rawName);
  if (digits) return `ac:${digits[1]}`;
  const clean = entry.rawName.trim().toLowerCase();
  if (!clean || GENERIC_NAMES.has(clean)) return '';
  return `name:${clean}`;
}

export function matchOpenLoan(entry: Entry, openLoans: Loan[]): { loan: Loan; remaining: number } | null {
  if (openLoans.length === 0) return null;
  const targetKind: LoanKind | null = entry.direction === 'in' ? 'lent' : entry.kind === 'sent' ? 'borrowed' : null;
  if (!targetKind) return null;

  const key = personKeyOf(entry);
  const nameLower = entry.name.trim().toLowerCase();
  const rawLower = entry.rawName.trim().toLowerCase();

  const matches = openLoans.filter((loan) => {
    if (loan.settled === 1 || loan.kind !== targetKind) return false;
    const remaining = Math.max(0, loan.amount - loan.settledAmount);
    if (remaining <= 0) return false;
    if (key && loan.personKey && loan.personKey === key) return true;
    if (!key.startsWith('tel:') && loan.personName.trim()) {
      const loanName = loan.personName.trim().toLowerCase();
      if (loanName === nameLower || loanName === rawLower) return true;
    }
    return false;
  });

  if (matches.length === 0) return null;
  matches.sort((a, b) => {
    const remA = a.amount - a.settledAmount;
    const remB = b.amount - b.settledAmount;
    const exactA = remA === entry.amount ? 0 : 1;
    const exactB = remB === entry.amount ? 0 : 1;
    if (exactA !== exactB) return exactA - exactB;
    return a.createdAt - b.createdAt;
  });

  const best = matches[0];
  return { loan: best, remaining: Math.max(0, best.amount - best.settledAmount) };
}

export function quickChipsFor(reason: PromptReason): QuickAction[] {
  if (reason === 'send') {
    return [
      { id: 'lent', label: 'Lent (Pabo)', category: 'loan', note: 'Lent (Pabo)', excluded: true, loanKind: 'lent' },
      { id: 'dibo_repaid', label: 'Dibo repaid', category: 'loan', note: 'Dibo repaid', excluded: true },
      { id: 'shop', label: 'Shop', kind: 'payment', category: 'shops', note: 'Shop payment' },
      { id: 'rent', label: 'Rent', category: 'housing', note: 'Rent' },
      { id: 'family', label: 'Family', category: 'people', note: 'Family' },
      { id: 'split', label: 'Split', category: 'food', note: 'Split bill' },
      { id: 'self', label: 'Self', note: 'Self-transfer', excluded: true },
    ];
  }
  if (reason === 'receive') {
    return [
      { id: 'pabo_back', label: 'Pabo returned', category: 'repayment', note: 'Pabo returned', excluded: true },
      { id: 'borrowed', label: 'Borrowed (Dibo)', category: 'borrowed', note: 'Borrowed (Dibo)', excluded: true, loanKind: 'borrowed' },
      { id: 'reimburse', label: 'Reimburse', category: 'repayment', note: 'Reimbursement', excluded: true },
      { id: 'freelance', label: 'Freelance', category: 'income', note: 'Freelance' },
      { id: 'salary', label: 'Salary', category: 'income', note: 'Salary' },
      { id: 'family_in', label: 'Family', category: 'family_in', note: 'Family' },
      { id: 'self_in', label: 'Self', note: 'Self-transfer', excluded: true },
    ];
  }
  if (reason === 'cashout') {
    return [
      { id: 'spending', label: 'Spending', category: 'cashout', note: 'Personal cash' },
      { id: 'family_cash', label: 'Family', category: 'people', note: 'Cash to family' },
      { id: 'lent_cash', label: 'Lent (Pabo)', category: 'loan', note: 'Cash lent (Pabo)', excluded: true, loanKind: 'lent' },
      { id: 'rent_cash', label: 'Rent / Maid', category: 'housing', note: 'Rent / Maid (cash)' },
    ];
  }
  // gateway or generic shop payment
  return [
    { id: 'groceries', label: 'Groceries', category: 'groceries', note: 'Groceries' },
    { id: 'food', label: 'Food', category: 'food', note: 'Food' },
    { id: 'health', label: 'Pharmacy', category: 'health', note: 'Pharmacy' },
    { id: 'shopping', label: 'Shopping', category: 'shopping', note: 'Shopping' },
    { id: 'bills', label: 'Bills', category: 'bills', note: 'Bills' },
  ];
}

export type PromptContext = {
  now: number;
  rules: Record<string, Rule>;
  entryOverrides: Record<string, EntryOverride>;
  loans: Loan[];
  dismissed: Set<string>;
  pushPings?: MissingPing[];
  predictCategory?: (text: string) => { category: string; confidence: number } | null;
};

function isManuallyClassified(entry: Entry, ctx: PromptContext): boolean {
  const ov = ctx.entryOverrides[entry.id];
  if (ov && (ov.category || ov.label || ov.note || ov.kind || ov.excluded === 1)) return true;
  const rule = ctx.rules[entry.rawName.toLowerCase()];
  if (rule && (rule.category || rule.label || rule.kind)) return true;
  return false;
}

export function needsQuickClassify(entry: Entry, ctx: PromptContext): PromptReason | null {
  if (entry.manual !== null) return null;
  if (entry.returnedAt !== null || entry.maybeTwice || entry.excluded) return null;
  if (entry.time > ctx.now + 5 * 60000) return null;
  if (ctx.now - entry.time > RECENT_WINDOW) return null;
  if (ctx.dismissed.has(entry.id)) return null;
  if (isManuallyClassified(entry, ctx)) return null;
  if (entry.note.trim() !== '') return null;

  const raw = entry.rawName.trim();
  const lower = raw.toLowerCase();
  const isPhone = PHONE_ONLY.test(raw);
  const isGeneric = !raw || GENERIC_NAMES.has(lower);
  const hasService = KNOWN_SERVICE_RE.test(raw);

  if (entry.kind === 'cashout') return 'cashout';
  if (entry.kind === 'sent') {
    if (isPhone || isGeneric || !hasService) return 'send';
    return null;
  }
  if (entry.kind === 'received') {
    if (entry.wallet === 'bank' && KNOWN_BANK_CREDIT.test(entry.sms)) return null;
    if (isPhone || isGeneric || !hasService) return 'receive';
    return null;
  }
  if (entry.kind === 'payment') {
    if (GATEWAY_RE.test(raw)) return 'gateway';
    if (isGeneric || GENERIC_SHOP_RE.test(raw)) return 'shop';
    if (!hasService && !(ctx.predictCategory?.(raw))) return 'shop';
    return null;
  }
  return null;
}

export function summarizeLoans(loans: Loan[], now: number = Date.now()) {
  const openLoans: Loan[] = [];
  const settledLoans: Loan[] = [];
  let paboTotal = 0;
  let diboTotal = 0;
  let overdueCount = 0;

  for (const loan of loans) {
    if (loan.settled === 1 || loan.settledAmount >= loan.amount) {
      settledLoans.push(loan);
      continue;
    }
    openLoans.push(loan);
    const remaining = Math.max(0, loan.amount - loan.settledAmount);
    if (loan.kind === 'lent') paboTotal += remaining;
    else diboTotal += remaining;
    if (loan.dueAt !== null && loan.dueAt <= now) overdueCount += 1;
  }

  openLoans.sort((a, b) => {
    const aDue = a.dueAt !== null && a.dueAt <= now ? 0 : 1;
    const bDue = b.dueAt !== null && b.dueAt <= now ? 0 : 1;
    if (aDue !== bDue) return aDue - bDue;
    return b.createdAt - a.createdAt;
  });
  settledLoans.sort((a, b) => (b.settledAt ?? b.createdAt) - (a.settledAt ?? a.createdAt));

  return {
    paboTotal,
    diboTotal,
    openCount: openLoans.length,
    overdueCount,
    openLoans,
    settledLoans,
  };
}

export function getPromptQueue(entries: Entry[], ctx: PromptContext): PromptItem[] {
  const openLoans = ctx.loans.filter((l) => l.settled === 0 && l.settledAmount < l.amount);
  const settleItems: PromptItem[] = [];
  const pingItems: PromptItem[] = [];
  const classifyItems: PromptItem[] = [];
  const dueItems: PromptItem[] = [];

  for (const ping of ctx.pushPings ?? []) {
    if (ping.time > ctx.now + 5 * 60000 || ctx.now - ping.time > RECENT_WINDOW) continue;
    const key = `ping:${ping.id}`;
    if (ctx.dismissed.has(key)) continue;
    pingItems.push({ type: 'addPing', key, ping });
  }

  for (const entry of entries) {
    if (entry.manual !== null || entry.returnedAt !== null || entry.maybeTwice || entry.excluded) continue;
    if (entry.time > ctx.now + 5 * 60000 || ctx.now - entry.time > RECENT_WINDOW) continue;
    if (ctx.dismissed.has(entry.id)) continue;

    // Priority 1: auto-settlement match (fires even if Ref: isn't empty).
    const match = matchOpenLoan(entry, openLoans);
    if (match) {
      const isPabo = match.loan.kind === 'lent';
      settleItems.push({
        type: 'settle',
        key: entry.id,
        entry,
        loan: match.loan,
        remaining: match.remaining,
        actions: [
          {
            id: 'settle',
            label: isPabo ? 'Mark returned' : 'Mark paid back',
            category: isPabo ? 'repayment' : 'loan',
            note: isPabo ? 'Pabo returned' : 'Dibo repaid',
            excluded: true,
            settleLoanId: match.loan.id,
            primary: true,
          },
        ],
      });
      continue;
    }

    // Priority 2: ambiguous recent transaction without context/Ref.
    const reason = needsQuickClassify(entry, ctx);
    if (reason) {
      const subtitle =
        reason === 'gateway'
          ? 'Payment gateway · What was it?'
          : reason === 'shop'
            ? 'Payment · What did you buy?'
            : reason === 'cashout'
              ? 'Cash out · What is it for?'
              : reason === 'receive'
                ? 'Received · No reference'
                : 'Sent · No reference';
      classifyItems.push({
        type: 'classify',
        key: entry.id,
        entry,
        reason,
        subtitle,
        actions: quickChipsFor(reason),
      });
    }
  }

  // Priority 3: gentle in-app reminders for overdue open loans (snoozable per day).
  const todayKey = dhakaDayKey(ctx.now);
  for (const loan of openLoans) {
    if (loan.dueAt === null || loan.dueAt > ctx.now) continue;
    const snoozeKey = `due:${loan.id}:${todayKey}`;
    if (ctx.dismissed.has(snoozeKey)) continue;
    const overdueDays = Math.max(0, Math.floor((ctx.now - loan.dueAt) / DAY));
    dueItems.push({
      type: 'due',
      key: snoozeKey,
      loan,
      remaining: Math.max(0, loan.amount - loan.settledAmount),
      overdueDays,
    });
  }

  return [...settleItems, ...pingItems, ...classifyItems, ...dueItems];
}

export function buildLoanTags(loans: Loan[]): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const l of loans) {
    if (l.entryId) {
      tags[l.entryId] = l.settled === 1 ? (l.kind === 'lent' ? 'Pabo settled' : 'Dibo repaid') : l.kind === 'lent' ? 'Pabo' : 'Dibo';
    }
    if (l.settledByEntryId) {
      tags[l.settledByEntryId] = l.kind === 'lent' ? 'Pabo returned' : 'Dibo repaid';
    }
  }
  return tags;
}
