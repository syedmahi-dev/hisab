const SIX_HOURS = 6 * 3600000; // Bangladesh is UTC+6 all year
const DAY = 86400000;
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const at = (time: number) => new Date(time + SIX_HOURS);

export const dayKey = (time: number) => Math.floor((time + SIX_HOURS) / DAY);
export const dayOfMonth = (time: number) => at(time).getUTCDate();
export const monthKey = (time: number) => at(time).getUTCFullYear() * 12 + at(time).getUTCMonth();
export const monthName = (key: number) => `${MONTHS[key % 12]} ${Math.floor(key / 12)}`;
export const monthShort = (key: number) => `${MONTHS[key % 12].slice(0, 3)} ${Math.floor(key / 12)}`;
export const daysInMonth = (key: number) => new Date(Date.UTC(Math.floor(key / 12), (key % 12) + 1, 0)).getUTCDate();

export function clock(time: number) {
  const hour = at(time).getUTCHours();
  const minute = String(at(time).getUTCMinutes()).padStart(2, '0');
  return `${hour % 12 || 12}:${minute} ${hour < 12 ? 'am' : 'pm'}`;
}

export function shortDay(time: number) {
  const d = at(time);
  const year = d.getUTCFullYear() === at(Date.now()).getUTCFullYear() ? '' : ` ${d.getUTCFullYear()}`;
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)}${year}`;
}

export function fullDay(time: number) {
  const d = at(time);
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`;
}

export function dayTitle(time: number) {
  const ago = dayKey(Date.now()) - dayKey(time);
  return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : fullDay(time);
}

// 1234567.50 taka is written 12,34,567.50
export function digits(paisa: number) {
  const taka = String(Math.floor(paisa / 100));
  const front = taka.slice(0, -3).replace(/\B(?=(\d\d)+(?!\d))/g, ',');
  const rest = paisa % 100 ? `.${String(paisa % 100).padStart(2, '0')}` : '';
  return (front ? `${front},` : '') + taka.slice(-3) + rest;
}
export const money = (paisa: number) => `৳${digits(paisa)}`;
export const plain = (paisa: number) => digits(paisa).replace(/,/g, '');

// 01712345678 becomes 01712 345678, which is easier to read.
export const readable = (name: string) => (/^\d{11}$/.test(name) ? `${name.slice(0, 5)} ${name.slice(5)}` : name);
export const times = (n: number) => (n === 1 ? '1 time' : `${n} times`);
