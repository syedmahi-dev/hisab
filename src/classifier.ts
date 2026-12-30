// Pure TypeScript offline Naive Bayes classifier using word + character n-grams (3-4 chars).
// Zero external dependencies so it runs identically on Android Hermes and Node tests.
// Learns on-device from the user's own rules, labels, and custom categories.

export type ClassifierSample = { text: string; category: string; weight?: number };
export type Prediction = { category: string; confidence: number };
export type Classifier = { predict: (text: string) => Prediction | null };

const PHONE_OR_DIGITS = /\b01[\d*X]{9}\b|\b\d+\b/gi;
const NON_WORD = /[^a-z\u0980-\u09ff\s]+/gi;

export function featuresOf(text: string): string[] {
  const clean = text
    .toLowerCase()
    .replace(PHONE_OR_DIGITS, ' ')
    .replace(NON_WORD, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return [];
  const words = clean.split(' ').filter((w) => w.length >= 2);
  const out: string[] = [];
  for (const w of words) {
    out.push(`w:${w}`);
    if (w.length >= 3) {
      const padded = `<${w}>`;
      for (let i = 0; i <= padded.length - 3; i += 1) {
        out.push(`c:${padded.slice(i, i + 3)}`);
      }
      for (let i = 0; i <= padded.length - 4; i += 1) {
        out.push(`c:${padded.slice(i, i + 4)}`);
      }
    }
  }
  return out;
}

// Compact Bangladesh & everyday merchant/service seed corpus (English + Banglish + Bangla).
const SEED_PAIRS: [string, string[]][] = [
  [
    'food',
    [
      'kacchi bhai sultan dine biryani biriyani tehari khichuri bhuna',
      'foodpanda restaurant cafe coffee kitchen diner bakery sweets',
      'pizza hut burger king kfc dominos bfc chillox take out madchef',
      'lunch dinner breakfast snack cha tea nasta hotel khabar meal',
      'north end crimson cup gloria jeans barista juice lassi fuchka',
      'mithai rosh muslim sweets premium sweets cake pastry tong',
      'fruit Juice shop bakery cafe fast food catering tiffin',
      'খাবার রেস্তোরাঁ বিরিয়ানি নাস্তা চা কফি বেকারি মিষ্টি',
    ],
  ],
  [
    'groceries',
    [
      'shwapno swapno agora meena bazar chaldal unimart prince bazar',
      'super shop grocery bazar mudir dokan kacha bazar vegetable fish meat',
      'milk egg rice oil dal sugar flour onion potato essentials',
      'daily shopping mart fresh food store corner shop department',
      'বাজার মুদি চাল ডাল তেল সবজি মাছ মাংস',
    ],
  ],
  [
    'housing',
    [
      'house rent flat rent basa bhara basha bhara apartment room rent',
      'landlord bariwala service charge utility charge maintenance',
      'maid bua caretaker guard cook salary home repair plumber electrician',
      'furniture hardware paint ac service home cleaning shifting',
      'বাসা ভাড়া বাড়ি ভাড়া বুয়া সার্ভিস চার্জ',
    ],
  ],
  [
    'bills',
    [
      'desco dpdc breb nesco wzpdcl palli bidyut electricity electric bill',
      'titas gas bakhrabad jalalabad cylinder lpg gas bill',
      'wasa water bill dhaka wasa chattogram wasa sewerage',
      'prepaid postpaid meter token utility bill municipal tax',
      'বিদ্যুৎ বিল গ্যাস বিল পানি বিল',
    ],
  ],
  [
    'tech',
    [
      'host seba fevhost vps hosting domain server cloud linux cpanel ssl',
      'namecheap godaddy cloudflare vercel netlify github gitlab digitalocean',
      'aws azure gcp openai chatgpt claude cursor api software saas',
      'star tech ryans pc house computer laptop ssd ram router',
      'web design developer app subscription license',
    ],
  ],
  [
    'internet',
    [
      'mobile recharge flexiload topup talktime minutes bundle data pack',
      'grameenphone gp mygp robi airtel banglalink teletalk skitto',
      'internet wifi broadband link3 amber it amberit carnival dot internet',
      'sam online circle network triangle icc isp fiber net bill',
      'রিচার্জ ইন্টারনেট ওয়াইফাই ব্রডব্যান্ড এমবি',
    ],
  ],
  [
    'transport',
    [
      'train ticket railway eticket e-ticket bangladesh railway shohoz shohoj',
      'bus ticket green line hanif ena shyamoli soudia desh travels',
      'pathao ride uber obhai cng rickshaw auto bike car rental',
      'mrt pass metro rail toll padma bridge expressway launch ferry',
      'fuel petrol octane diesel pump gas station workshop garage',
      'flight air ticket biman us bangla novoair airport',
      'ট্রেন টিকিট রেলওয়ে বাস ভাড়া রিকশা মেট্রো',
    ],
  ],
  [
    'shopping',
    [
      'daraz othoba pickaboo rokomari chaldal gadget gear ajkerdeal',
      'aarong yellow sailor ecstacy twelve artisan cats eye richman',
      'bata apex lotto nike adidas shoes bag watch clothes fashion',
      'courier steadfast redx pathao parcel sundarban delivery charge',
      'book stationery electronics mobile phone cover charger headphone',
      'tailor boutique salon barber parlour laundry dry clean optical gym',
      'printing photocopy hardware paint mobile shop accessories',
      'কেনাকাটা পোশাক জুতা বই পার্সেল কুরিয়ার সেলুন দর্জি লন্ড্রি',
    ],
  ],
  [
    'health',
    [
      'pharmacy medicine drug store arogga lazz pharma tamanna osud',
      'hospital clinic diagnostic lab square popular ibn sina evercare',
      'doctor chamber consultation test xray blood dental eye care',
      'medical emergency ambulance therapy physio health checkup',
      'ওষুধ ফার্মেসি হাসপাতাল ডাক্তার ক্লিনিক টেস্ট',
    ],
  ],
  [
    'education',
    [
      'school college university varsity semester tuition fee',
      'coaching academy course udemy coursera training workshop exam',
      'admission form registration library notebook pen study',
      'স্কুল কলেজ ভার্সিটি টিউশন কোর্স ভর্তি ফি',
    ],
  ],
  [
    'entertainment',
    [
      'chorki hoichoi bongo netflix spotify youtube premium toffee',
      'cinema movie star cineplex blockbuster ticket gaming steam',
      'google play apple subscription music concert event tour resort',
      'সিনেমা মুভি গেম ট্যুর ভ্রমণ রিসোর্ট',
    ],
  ],
  [
    'loan',
    [
      'loan repayment emi installment credit card bill bank transfer',
      'dps savings sanchaypatra insurance premium brac bkash loan',
      'interest dhar return borrow lend debt',
      'লোন কিস্তি ধার ব্যাংক ডিপিএস বীমা',
    ],
  ],
  [
    'people',
    [
      'family home ammu abbu mom dad brother sister wife husband',
      'friend relative gift salami eid pocket money allowance',
      'help support charity donation zakat sadaqah',
      'পরিবার বন্ধু উপহার সালামি দান জাকাত',
    ],
  ],
];

export const SEED_SAMPLES: ClassifierSample[] = SEED_PAIRS.flatMap(([category, texts]) =>
  texts.map((text) => ({ text, category, weight: 1 })),
);

export function trainClassifier(userSamples: ClassifierSample[] = []): Classifier {
  const counts = new Map<string, Map<string, number>>();
  const classTotals = new Map<string, number>();
  const vocab = new Set<string>();

  const add = (sample: ClassifierSample, defaultWeight: number) => {
    const category = sample.category.trim();
    if (!category) return;
    const feats = featuresOf(sample.text);
    if (feats.length === 0) return;
    const weight = sample.weight ?? defaultWeight;
    let map = counts.get(category);
    if (!map) {
      map = new Map<string, number>();
      counts.set(category, map);
      classTotals.set(category, 0);
    }
    for (const f of feats) {
      vocab.add(f);
      map.set(f, (map.get(f) ?? 0) + weight);
      classTotals.set(category, (classTotals.get(category) ?? 0) + weight);
    }
  };

  for (const s of SEED_SAMPLES) add(s, 1);
  for (const s of userSamples) add(s, 6);

  const classes = [...counts.keys()];
  const vocabSize = Math.max(1, vocab.size);

  return {
    predict(text: string): Prediction | null {
      const feats = featuresOf(text);
      if (feats.length === 0 || classes.length === 0) return null;

      let matchedWords = 0;
      let matchedChars = 0;
      const relevant: string[] = [];
      for (const f of feats) {
        if (vocab.has(f)) {
          if (f.startsWith('w:')) matchedWords += 1;
          else matchedChars += 1;
          relevant.push(f);
        }
      }
      // Never guess from a single coincidental 3-character fragment.
      if (matchedWords === 0 && matchedChars < 2) return null;

      // Uniform class prior so user-created categories with 1-2 examples aren't drowned out by seed counts.
      const scores: [string, number][] = classes.map((cat) => {
        const map = counts.get(cat)!;
        const denom = (classTotals.get(cat) ?? 0) + vocabSize;
        let logScore = 0;
        for (const f of relevant) {
          const boost = f.startsWith('w:') ? 2.5 : 1;
          logScore += boost * Math.log(((map.get(f) ?? 0) + 1) / denom);
        }
        return [cat, logScore];
      });

      scores.sort((a, b) => b[1] - a[1]);
      const maxLog = scores[0][1];
      let sumExp = 0;
      const exps = scores.map(([, s]) => {
        const e = Math.exp(s - maxLog);
        sumExp += e;
        return e;
      });
      const topProb = exps[0] / sumExp;
      const secondProb = exps.length > 1 ? exps[1] / sumExp : 0;

      if (topProb < 0.55 || topProb - secondProb < 0.22) return null;
      return { category: scores[0][0], confidence: topProb };
    },
  };
}

export type KindSample = { text: string; fromKind: string; toKind: string; weight?: number };
export type KindPrediction = { kind: string; confidence: number };
export type KindClassifier = {
  predictKind: (fromKind: string, text: string) => KindPrediction | null;
  taughtCount: number;
};

// On-device Naive Bayes learner for transaction type transitions (e.g. Sent -> Payment).
// Only fires when at least one text feature overlaps a merchant/note the user actually reclassified.
export function trainKindClassifier(samples: KindSample[] = []): KindClassifier {
  const taughtCount = samples.filter((s) => s.toKind && s.fromKind && s.toKind !== s.fromKind).length;
  if (taughtCount === 0) {
    return { predictKind: () => null, taughtCount: 0 };
  }

  const taughtWordVocab = new Set<string>();
  const counts = new Map<string, Map<string, number>>();
  const classTotals = new Map<string, number>();
  const vocab = new Set<string>();

  for (const s of samples) {
    const toKind = s.toKind.trim();
    const fromKind = s.fromKind.trim();
    if (!toKind || !fromKind) continue;
    const textFeats = featuresOf(s.text);
    if (toKind !== fromKind) {
      for (const f of textFeats) {
        if (f.startsWith('w:')) taughtWordVocab.add(f);
      }
    }
    const feats = [...textFeats, `from:${fromKind}`];
    const weight = s.weight ?? (toKind !== fromKind ? 5 : 1);
    let map = counts.get(toKind);
    if (!map) {
      map = new Map<string, number>();
      counts.set(toKind, map);
      classTotals.set(toKind, 0);
    }
    for (const f of feats) {
      vocab.add(f);
      map.set(f, (map.get(f) ?? 0) + weight);
      classTotals.set(toKind, (classTotals.get(toKind) ?? 0) + weight);
    }
  }

  const classes = [...counts.keys()];
  const vocabSize = Math.max(1, vocab.size);

  return {
    taughtCount,
    predictKind(fromKind: string, text: string): KindPrediction | null {
      const textFeats = featuresOf(text);
      // Require an actual whole-word match against something the user reclassified.
      if (textFeats.length === 0 || !textFeats.some((f) => f.startsWith('w:') && taughtWordVocab.has(f))) {
        return null;
      }
      const relevant = [...textFeats.filter((f) => vocab.has(f)), `from:${fromKind}`];

      const scores: [string, number][] = classes.map((kind) => {
        const map = counts.get(kind)!;
        const denom = (classTotals.get(kind) ?? 0) + vocabSize;
        let logScore = 0;
        for (const f of relevant) {
          const boost = f.startsWith('w:') ? 2.5 : 1;
          logScore += boost * Math.log(((map.get(f) ?? 0) + 1) / denom);
        }
        return [kind, logScore];
      });

      scores.sort((a, b) => b[1] - a[1]);
      const best = scores[0][0];
      if (best === fromKind) return null;

      const maxLog = scores[0][1];
      let sumExp = 0;
      const exps = scores.map(([, s]) => {
        const e = Math.exp(s - maxLog);
        sumExp += e;
        return e;
      });
      const topProb = exps[0] / sumExp;
      const secondProb = exps.length > 1 ? exps[1] / sumExp : 0;

      if (topProb < 0.72 || topProb - secondProb < 0.25) return null;
      return { kind: best, confidence: topProb };
    },
  };
}
