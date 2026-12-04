import type { Place } from '../types';

/** Delhi. Sunrise and sunset move through the year, so places that open "sunrise to sunset" need real times. */
const SUN_SPOT: Record<string, { lat: number; lng: number }> = { delhi: { lat: 28.6139, lng: 77.209 }, bengaluru: { lat: 12.9716, lng: 77.5946 } };
const TZ = 5.5; // IST

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const norm = (x: number, m: number) => ((x % m) + m) % m;

function event(date: Date, rising: boolean, city: string): number {
  const LAT = SUN_SPOT[city].lat; const LNG = SUN_SPOT[city].lng;
  const start = new Date(date.getFullYear(), 0, 0);
  const N = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86400000);
  const lngHour = LNG / 15;
  const t = N + ((rising ? 6 : 18) - lngHour) / 24;
  const M = 0.9856 * t - 3.289;
  const L = norm(M + 1.916 * Math.sin(rad(M)) + 0.02 * Math.sin(rad(2 * M)) + 282.634, 360);
  let RA = norm(deg(Math.atan(0.91764 * Math.tan(rad(L)))), 360);
  RA += Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90;
  RA /= 15;
  const sinDec = 0.39782 * Math.sin(rad(L));
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosH = (Math.cos(rad(90.833)) - sinDec * Math.sin(rad(LAT))) / (cosDec * Math.cos(rad(LAT)));
  const H = (rising ? 360 - deg(Math.acos(cosH)) : deg(Math.acos(cosH))) / 15;
  const T = H + RA - 0.06571 * t - 6.622;
  return Math.round(norm(T - lngHour + TZ, 24) * 60);
}

/** Sunrise and sunset in Delhi on the given day, as minutes after midnight (within a couple of minutes). */
export const sunTimes = (date: Date, city: 'delhi' | 'bengaluru' = 'delhi'): { rise: number; set: number } => ({ rise: event(date, true, city), set: event(date, false, city) });

/** True when the opening text depends on sunrise or sunset. */
export const usesSun = (p: Pick<Place, 'hoursText'>): boolean => !!p.hoursText && /sunrise|sunset/i.test(p.hoursText);

/** Opening hours with "Sunrise" and "Sunset" turned into that day's real times. Fixed times stay as they are. */
export function withSunHours(p: Place, date: Date): Place {
  if (!p.hours || !p.hoursText) return p;
  const opensAtSunrise = /^sunrise\b/i.test(p.hoursText);
  const closesAtSunset = /[–-]\s*sunset$/i.test(p.hoursText);
  if (!opensAtSunrise && !closesAtSunset) return p;
  const { rise, set } = sunTimes(date, p.city ?? 'delhi');
  return { ...p, hours: [opensAtSunrise ? rise : p.hours[0], closesAtSunset ? set : p.hours[1]] };
}
