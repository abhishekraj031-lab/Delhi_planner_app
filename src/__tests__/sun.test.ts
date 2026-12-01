import { sunTimes, withSunHours } from '../lib/sun';
import type { Place } from '../types';

const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

describe('Delhi sunrise and sunset', () => {
  it('matches known Delhi times within a few minutes', () => {
    const dec = sunTimes(new Date(2026, 11, 1));   // about 6:59 and 17:25
    expect(Math.abs(dec.rise - (6 * 60 + 59))).toBeLessThanOrEqual(5);
    expect(Math.abs(dec.set - (17 * 60 + 25))).toBeLessThanOrEqual(5);
    const jun = sunTimes(new Date(2026, 5, 21));   // about 5:23 and 19:22
    expect(Math.abs(jun.rise - (5 * 60 + 23))).toBeLessThanOrEqual(5);
    expect(Math.abs(jun.set - (19 * 60 + 22))).toBeLessThanOrEqual(5);
  });
  it('turns sunrise and sunset in the hours into real times, and leaves fixed times alone', () => {
    const base = { hours: [360, 1080], hoursText: 'Sunrise – Sunset' } as Place;
    const d = new Date(2026, 11, 1);
    const p = withSunHours(base, d);
    expect(hm(p.hours![0])).toBe(hm(sunTimes(d).rise));
    expect(hm(p.hours![1])).toBe(hm(sunTimes(d).set));
    const q = withSunHours({ hours: [360, 1260], hoursText: 'Sunrise – 9:00 PM' } as Place, d);
    expect(q.hours![1]).toBe(1260);
    expect(withSunHours({ hours: [540, 1020], hoursText: '9:00 AM – 5:00 PM' } as Place, d).hours).toEqual([540, 1020]);
  });
});
