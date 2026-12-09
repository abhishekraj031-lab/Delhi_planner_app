import places from '../data/places.json';
import type { Place } from '../types';
import { getStatus } from '../lib/status';
import { estimateTotal, formatFee, priceFor } from '../lib/pricing';
import { distanceKm, formatAway } from '../lib/distance';
import { buildPlan, explainPlan, planMapsUrl } from '../lib/plan';
import { categoriesWithPlaces, hasCollectedData, visiblePlaces } from '../lib/places';
import { matchesBudget, NO_EXTRA, whenInfo } from '../lib/filters';
import { detectCity } from '../data/cities';

const everything = places as unknown as Place[];
/** The Delhi-NCR places. Bengaluru has its own checks below. */
const all = everything.filter((p) => p.city !== 'bengaluru');
const find = (id: string) => all.find((p) => p.id === id) as Place;
const none = new Set<string>();
const base = { category: 'All' as const, query: '', freeOnly: false, savedOnly: false, day: 3 };

describe('data integrity', () => {
  it('has 68 unique places', () => {
    expect(all).toHaveLength(68);
    expect(new Set(all.map((p) => p.id)).size).toBe(68);
  });
  it('every place has valid coordinates inside Delhi-NCR', () => {
    for (const p of all) {
      expect(p.lat).toBeGreaterThan(28.2);
      expect(p.lat).toBeLessThan(28.9);
      expect(p.lng).toBeGreaterThan(76.7);
      expect(p.lng).toBeLessThan(77.6);
    }
  });
  it('only has booking links that were checked on official pages, and ratings that carry a source and date', () => {
    const verified: Record<string, string> = {
      'national-museum': 'https://www.zoonga.com/national-museum',
      'national-zoological-park': 'https://nzpnewdelhi.gov.in/tickets/new?ln=en',
      rm: 'https://www.nrmindia.org',
      rf: 'https://asimustsee.nic.in/red-fort.php',
      'atlantic-water-world': 'https://booking.atlanticwaterworld.com',
      'qutub-minar': 'https://asimustsee.nic.in/qutub-minar.php',
    };
    for (const p of all) {
      expect(p.bookUrl ?? null).toBe(verified[p.id] ?? null);
      if (p.rating) {
        expect(p.rating.score).toBeGreaterThanOrEqual(1);
        expect(p.rating.score).toBeLessThanOrEqual(5);
        expect(p.rating.count).toBeGreaterThan(0);
        expect(p.rating.source).toMatch(/Google/);
        expect(p.rating.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });
});

describe('status', () => {
  it('shows closed on a weekly closed day', () => {
    const p = all.find((x) => x.closedDays?.length) as Place;
    const d = p.closedDays![0];
    expect(getStatus(p, d).kind).toBe('closed');
  });
  it('reports unknown when hours are missing', () => {
    const p = { ...all[0], closedDays: null } as Place;
    expect(getStatus(p, 1).kind).toBe('unknown');
  });
  it('open-now check uses opening hours', () => {
    const p = { ...all[0], closedDays: [], partialNote: null, partialNoteByDay: {}, hours: [540, 1020] } as Place;
    expect(getStatus(p, 3, new Date(2026, 0, 7, 10, 0)).kind).toBe('open');
    expect(getStatus(p, 3, new Date(2026, 0, 7, 20, 0)).kind).toBe('closed');
  });
});

describe('pricing', () => {
  it('uses weekend price on Saturday and Sunday', () => {
    const p = { ...all[0], price: { weekday: { i: 10, f: 100 }, weekend: { i: 20, f: 200 } } } as Place;
    expect(priceFor(p, 3).i).toBe(10);
    expect(priceFor(p, 6).i).toBe(20);
    expect(priceFor(p, 0).f).toBe(200);
  });
  it('formats free, paid and missing fees', () => {
    const mk = (i: number | null) => ({ ...all[0], price: { weekday: { i, f: null }, weekend: { i, f: null } } }) as Place;
    expect(formatFee(mk(0), 3)).toBe('Free');
    expect(formatFee(mk(35), 3)).toBe('₹35');
    expect(formatFee(mk(null), 3)).toBeNull();
  });
  it('estimates group totals and returns null when unknown', () => {
    const p = { ...all[0], price: { weekday: { i: 35, f: null }, weekend: { i: 35, f: null } } } as Place;
    expect(estimateTotal(p, 3, 'i', 4)).toBe(140);
    expect(estimateTotal(p, 3, 'f', 4)).toBeNull();
  });
});

describe('distance and ordering', () => {
  it('haversine is roughly right (India Gate to Qutub Minar ≈ 13 km)', () => {
    const d = distanceKm(find('ig'), find('qutub-minar'));
    expect(d).toBeGreaterThan(10);
    expect(d).toBeLessThan(16);
  });
  it('formats short and long distances', () => {
    expect(formatAway(0.4)).toMatch(/m/);
    expect(formatAway(5.2)).toMatch(/km/);
  });
  it('sorts nearest first from the user location', () => {
    const rows = visiblePlaces(all, base, none, { lat: 28.6129, lng: 77.2295 });
    expect(rows[0].place.id).toBe('ig');
    for (let i = 1; i < rows.length; i++) expect(rows[i].km!).toBeGreaterThanOrEqual(rows[i - 1].km!);
  });
  it('keeps default order and no distances without a location', () => {
    const rows = visiblePlaces(all, base, none, null);
    expect(rows[0].km).toBeNull();
    expect(rows).toHaveLength(68);
  });
});

describe('filters and search', () => {
  it('filters by category', () => {
    const rows = visiblePlaces(all, { ...base, category: 'Museums' }, none, null);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.place.category === 'Museums')).toBe(true);
  });
  it('search is global and ignores the selected category', () => {
    const rows = visiblePlaces(all, { ...base, category: 'Museums', query: 'lotus' }, none, null);
    expect(rows.some((r) => r.place.id === 'lt')).toBe(true);
  });
  it('free-only and saved-only work', () => {
    const free = visiblePlaces(all, { ...base, freeOnly: true }, none, null);
    expect(free.every((r) => priceFor(r.place, 3).i === 0)).toBe(true);
    const saved = visiblePlaces(all, { ...base, savedOnly: true }, new Set(['ig']), null);
    expect(saved.map((r) => r.place.id)).toEqual(['ig']);
  });
});

test('places without collected data are hidden, tabs follow the rest', () => {
  const shown = (places as unknown as Place[]).filter((p) => p.city !== 'bengaluru').filter(hasCollectedData);
  expect(shown.length).toBe(33);
  expect(shown.every((p) => p.source !== 'Not collected yet')).toBe(true);
  expect(categoriesWithPlaces(shown).length).toBe(6);
});

test('plan my day chains nearby places that are open that day', () => {
  const all = (places as unknown as Place[]).filter((p) => p.city !== 'bengaluru');
  const plan = buildPlan(all.filter(hasCollectedData), 1, null);
  expect(plan.length).toBeGreaterThan(1);
  expect(plan.every((s) => !s.place.closedDays!.includes(1))).toBe(true);
  expect(plan.slice(1).every((s) => (s.legKm as number) <= 8)).toBe(true);
  expect(new Set(plan.map((s) => s.place.id)).size).toBe(plan.length);
});

test('plan opens as one Maps route through all stops', () => {
  const plan = buildPlan((places as unknown as Place[]).filter(hasCollectedData), 1, null);
  const url = planMapsUrl(plan) as string;
  expect(url).toContain('origin=');
  expect(url).toContain('destination=');
  expect(decodeURIComponent(url).split('waypoints=')[1].split('|').length).toBe(plan.length - 2);
});

test('plan explains why: open that day, nearest chain, start point', () => {
  const all = (places as unknown as Place[]).filter((p) => p.city !== 'bengaluru').filter(hasCollectedData);
  const plan = buildPlan(all, 1, null);
  const why = explainPlan(all, 1, null, plan)!;
  expect(why.openCount).toBeGreaterThan(plan.length);
  expect(why.startReason).toContain(plan[0].place.name);
  expect(explainPlan(all, 1, { lat: 28.6, lng: 77.2 }, plan)!.startReason).toContain('nearest to your location');
});

describe('voice search', () => {
  const { answerQuery, SUGGESTIONS } = require('../lib/voiceSearch');
  const all = (require('../data/places.json') as Place[]).filter((p) => p.city !== 'bengaluru').filter(hasCollectedData);
  const mon = new Date('2026-11-23T10:00:00'); // a Monday
  const ctx = { loc: null, now: mon };
  test('place price', () => {
    const a = answerQuery('what is the ticket price for Qutub Minar', all, ctx);
    expect(a.kind).toBe('place'); expect(a.places[0].id).toBe('qutub-minar'); expect(a.reply).toMatch(/50 rupees/);
  });
  test('every suggestion chip gets a real answer', () => {
    for (const q of SUGGESTIONS) {
      const a = answerQuery(q, all, { ...ctx, loc: { lat: 28.6139, lng: 77.209 } });
      expect([q, a.kind]).not.toEqual([q, 'none']);
      expect([q, a.kind]).not.toEqual([q, 'help']);
    }
  });
  test('free places', () => {
    const a = answerQuery('show me free places', all, ctx);
    expect(a.kind).toBe('list'); expect(a.places.every((p: Place) => p.price.weekday.i === 0)).toBe(true);
  });
  test('museums open on Tuesday excludes Tuesday-closed museums', () => {
    const a = answerQuery('museums open on tuesday', all, ctx);
    expect(a.places.length).toBeGreaterThan(0); expect(a.places.every((p: Place) => p.category === 'Museums' && !p.closedDays!.includes(2))).toBe(true);
    expect(a.places.find((p: Place) => p.id === 'air-force-museum')).toBeUndefined();
  });
  test('no museum open on Monday says so', () => {
    const a = answerQuery('museums open on monday', all, ctx); expect(a.places).toHaveLength(0); expect(a.reply).toMatch(/couldn't find/);
  });
  test('near me needs location', () => {
    expect(answerQuery('temples near me', all, ctx).reply).toMatch(/location/i);
  });
  test('unsupported and unknown', () => {
    expect(answerQuery('best street food', all, ctx).reply).toMatch(/not added yet/);
    expect(answerQuery('blah blah', all, ctx).kind).toBe('none');
  });
  test('plan my day is no longer offered by voice', () => {
    expect(answerQuery('plan my day', all, ctx).kind).not.toBe('plan');
  });
  test('alias', () => {
    expect(answerQuery('timings of red fort', all, ctx).places[0].id).toBe('rf');
  });
});

describe('commute estimates', () => {
  const { estimateMetro, estimateCab, CAB_APPS, IXIGO_METRO_URL } = require('../lib/commute');
  test('metro slabs and Sunday rate', () => {
    expect(estimateMetro(null, 1)).toBeNull();
    expect(estimateMetro(1, 1).fare).toBe(11);          // 1.25 km track
    expect(estimateMetro(6, 1).fare).toBe(32);          // 7.5 km track
    expect(estimateMetro(6, 0).fare).toBe(21);          // Sunday
    expect(estimateMetro(40, 1).fare).toBe(64);         // over 32 km track
  });
  test('cab range is ordered, rounded to 10 and has a floor', () => {
    expect(estimateCab(null)).toBeNull();
    const a = estimateCab(1); expect(a.low).toBe(80); expect(a.high).toBe(120);
    const b = estimateCab(8); expect(b.low % 10).toBe(0); expect(b.high).toBeGreaterThan(b.low);
  });
  test('booking links carry the destination', () => {
    const p = { name: "Humayun's Tomb", lat: 28.59, lng: 77.25 } as Place;
    const uber = CAB_APPS.find((a: any) => a.id === 'uber').url(p);
    expect(uber).toContain('dropoff[latitude]=28.59'); expect(uber).toContain(encodeURIComponent(p.name));
    expect(CAB_APPS.find((a: any) => a.id === 'ola').url(p)).toContain('drop_lat=28.59');
    const from = { lat: 28.5, lng: 77.2 };
    expect(uber).toContain('pickup=my_location');
    const uber2 = CAB_APPS.find((a: any) => a.id === 'uber').url(p, from);
    expect(uber2).toContain('pickup[latitude]=28.5'); expect(uber2).toContain('pickup[longitude]=77.2'); expect(uber2).not.toContain('my_location');
    expect(CAB_APPS.find((a: any) => a.id === 'ola').url(p, from)).toContain('lat=28.5&lng=77.2&drop_lat=28.59');
    expect(IXIGO_METRO_URL).toContain('ixigo.com/book-metro-ticket');
  });
});

describe('grouped filters', () => {
  const shown = all.filter(hasCollectedData);
  const run = (extra: object, day = 3, loc: { lat: number; lng: number } | null = null, now = new Date(2026, 10, 25, 11, 0)) =>
    visiblePlaces(shown, { ...base, category: 'All', day, extra, now }, none, loc).map((r) => r.place);
  it('no extra filters keeps every place', () => {
    expect(run({})).toHaveLength(shown.length);
  });
  it('weekdays keeps only places known to be open Monday to Friday', () => {
    const r = run({ when: 'weekdays' });
    expect(r.length).toBeGreaterThan(0);
    r.forEach((p) => { expect(p.closedDays).not.toBeNull(); [1, 2, 3, 4, 5].forEach((d) => expect(p.closedDays).not.toContain(d)); });
  });
  it('weekend keeps only places open Saturday and Sunday, and a single day works too', () => {
    run({ when: 'weekend' }).forEach((p) => { expect(p.closedDays).not.toContain(0); expect(p.closedDays).not.toContain(6); });
    run({ when: 'weekdays', pick: 1 }).forEach((p) => expect(p.closedDays).not.toContain(1));
  });
  it('places with unknown opening days never pass a day filter', () => {
    const unknown = shown.filter((p) => !p.closedDays).map((p) => p.id);
    expect(run({ when: 'weekdays' }).some((p) => unknown.includes(p.id))).toBe(false);
  });
  it('budget bands use the fee for the chosen day and skip unknown fees', () => {
    run({ budget: 'free' }).forEach((p) => expect(p.price.weekday.i).toBe(0));
    run({ budget: 'u30' }).forEach((p) => { expect(p.price.weekday.i).toBeGreaterThan(0); expect(p.price.weekday.i).toBeLessThanOrEqual(30); });
    shown.filter((p) => p.price.weekday.i == null).forEach((p) => expect(matchesBudget(p, 'o50', 3)).toBe(false));
  });
  it('opening and closing time filters respect the hours on record', () => {
    run({ openTill: 1080 }).forEach((p) => expect(p.hours![1]).toBeGreaterThanOrEqual(1080));
    run({ opensBy: 540 }).forEach((p) => expect(p.hours![0]).toBeLessThanOrEqual(540));
    run({ opensBy: 540, openTill: 1080 }).forEach((p) => { expect(p.hours![0]).toBeLessThanOrEqual(540); expect(p.hours![1]).toBeGreaterThanOrEqual(1080); });
    run({ now: true }).forEach((p) => expect(p.closedDays).not.toContain(3));
    shown.filter((p) => !p.hours).forEach((p) => expect(run({ openTill: 1020 }).includes(p)).toBe(false));
  });
  it('distance filter needs a location and keeps nearest first', () => {
    const here = { lat: 28.6129, lng: 77.2295 };
    const near = visiblePlaces(shown, { ...base, category: 'All', extra: { where: 'w5' } }, none, here);
    expect(near.length).toBeGreaterThan(0);
    near.forEach((r) => expect(r.km!).toBeLessThanOrEqual(5));
    expect(visiblePlaces(shown, { ...base, category: 'All', extra: { where: 'w5' } }, none, null)).toHaveLength(shown.length);
  });
  it('nearest to me sorts by distance and metro needs a station', () => {
    const here = { lat: 28.6129, lng: 77.2295 };
    const rows = visiblePlaces(shown, { ...base, category: 'All', extra: { where: 'nearest' } }, none, here);
    expect(rows).toHaveLength(shown.length);
    for (let i = 1; i < rows.length; i++) expect(rows[i].km!).toBeGreaterThanOrEqual(rows[i - 1].km!);
    run({ where: 'metro' }).forEach((p) => expect(p.metro).toBeTruthy());
  });
  it('filters combine', () => {
    const both = run({ when: 'weekend', budget: 'free' });
    both.forEach((p) => expect(p.price.weekend.i).toBe(0));
    expect(both.length).toBeLessThanOrEqual(run({ budget: 'free' }).length);
  });
  it('whenInfo maps choices to a display day', () => {
    expect(whenInfo('today', null, 2).day).toBe(2);
    expect(whenInfo('weekend', null, 2).day).toBe(6);
    expect(whenInfo('weekdays', 1, 2).label).toBe('Monday');
    expect(NO_EXTRA.when).toBe('today');
  });
});


describe('Bengaluru data', () => {
  const blr = everything.filter((p) => p.city === 'bengaluru');
  it('has 14 unique places with ids that do not clash with Delhi', () => {
    expect(blr).toHaveLength(14);
    expect(new Set(everything.map((p) => p.id)).size).toBe(everything.length);
  });
  it('every place sits inside Bengaluru', () => {
    for (const p of blr) {
      expect(p.lat).toBeGreaterThan(12.8); expect(p.lat).toBeLessThan(13.15);
      expect(p.lng).toBeGreaterThan(77.45); expect(p.lng).toBeLessThan(77.8);
    }
  });
  it('only links an official booking page, and never invents a price', () => {
    expect(blr.filter((p) => p.bookUrl).map((p) => p.id)).toEqual(['visvesvaraya-museum']);
    for (const p of blr) expect(p.source).not.toBe('Not collected yet');
    expect(blr.find((p) => p.id === 'jawaharlal-nehru-planetarium')!.price.weekday.i).toBeNull();
  });
  it('shows sunrise and sunset for the right city', () => {
    const { sunTimes } = require('../lib/sun');
    const d = new Date(2026, 5, 21);
    expect(sunTimes(d, 'bengaluru').rise).toBeGreaterThan(sunTimes(d, 'delhi').rise);
    expect(sunTimes(d, 'bengaluru').rise).toBeGreaterThan(5 * 60 + 40);
    expect(sunTimes(d, 'bengaluru').rise).toBeLessThan(6 * 60 + 10);
    expect(sunTimes(d, 'bengaluru').set).toBeGreaterThan(18 * 60 + 30);
  });
  it('uses Namma Metro fares for Bengaluru', () => {
    const { estimateMetro } = require('../lib/commute');
    expect(estimateMetro(1, 1, 'bengaluru').fare).toBe(10);
    expect(estimateMetro(5, 1, 'bengaluru').fare).toBe(40);  // 6.25 km track
    expect(estimateMetro(5, 0, 'bengaluru').fare).toBe(40);  // no Sunday slab
    expect(estimateMetro(40, 1, 'bengaluru').fare).toBe(90);
  });
});

describe('detectCity', () => {
  it('finds Delhi-NCR, including Noida and Gurugram', () => {
    expect(detectCity({ lat: 28.6139, lng: 77.209 })).toBe('delhi');
    expect(detectCity({ lat: 28.57, lng: 77.326 })).toBe('delhi');
    expect(detectCity({ lat: 28.495, lng: 77.089 })).toBe('delhi');
  });
  it('finds Bengaluru', () => {
    expect(detectCity({ lat: 12.9716, lng: 77.5946 })).toBe('bengaluru');
    expect(detectCity({ lat: 12.9698, lng: 77.7499 })).toBe('bengaluru');
  });
  it('returns null outside both cities, so the city page is shown instead of assuming Delhi', () => {
    expect(detectCity({ lat: 19.076, lng: 72.8777 })).toBeNull();
  });
});
