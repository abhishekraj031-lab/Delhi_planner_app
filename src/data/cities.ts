import type { City, Coords, Place } from '../types';
import { distanceKm } from '../lib/distance';

export type MetroSlab = { upToKm: number; weekday: number; sunday: number };
export type CityInfo = {
  id: City; name: string; short: string; metroName: string;
  centre: Coords & { radiusKm: number };
  areas: { label: string; lat: number; lng: number }[];
  /** Adult metro fares by distance. */
  slabs: MetroSlab[];
  /** Official or partner booking page for metro tickets. null means no link is shown. */
  metroBookUrl: string | null;
  metroBookLabel: string | null;
  metroNote: string;
  /** Example words for the search box and the assistant. */
  hints: string[];
  suggestions: string[];
  help: string;
  greeting: string;
};

export const CITIES: Record<City, CityInfo> = {
  delhi: {
    id: 'delhi', name: 'Delhi', short: 'Delhi-NCR', metroName: 'Delhi Metro',
    centre: { lat: 28.6139, lng: 77.209, radiusKm: 90 },
    areas: [
      { label: 'Central Delhi', lat: 28.6315, lng: 77.2167 }, { label: 'South Delhi', lat: 28.5285, lng: 77.219 },
      { label: 'North Delhi', lat: 28.68, lng: 77.225 }, { label: 'East Delhi', lat: 28.63, lng: 77.277 },
      { label: 'West Delhi', lat: 28.62, lng: 77.083 }, { label: 'Noida', lat: 28.57, lng: 77.326 },
      { label: 'Gurugram', lat: 28.495, lng: 77.089 },
    ],
    // Delhi Metro adult fares in rupees by distance (DMRC revision effective 25 Aug 2025). The Airport Express line has its own fares.
    slabs: [
      { upToKm: 2, weekday: 11, sunday: 11 }, { upToKm: 5, weekday: 21, sunday: 11 }, { upToKm: 12, weekday: 32, sunday: 21 },
      { upToKm: 21, weekday: 43, sunday: 32 }, { upToKm: 32, weekday: 54, sunday: 43 }, { upToKm: Infinity, weekday: 64, sunday: 54 },
    ],
    metroBookUrl: 'https://www.ixigo.com/book-metro-ticket/?cCode=std%3A011&source=Delhi+Explorer',
    metroBookLabel: 'Book metro ticket on ixigo',
    metroNote: 'You choose your stations on ixigo. Tickets are QR codes for Delhi Metro.',
    hints: ['India Gate', 'free places', 'Qutub Minar', 'nearest metro', 'Lotus Temple'],
    suggestions: ['Free places to visit', 'Museums open on Tuesday', 'Ticket price for Qutub Minar', 'Nearest metro to Red Fort', 'Temples near me', 'Gardens to visit', 'Monuments open today'],
    help: 'Ask me about places in Delhi. For example: free places to visit, museums open on Monday, ticket price for Qutub Minar.',
    greeting: 'Hi! Ask me about places to visit in Delhi. Tap the mic and speak, or type.',
  },
  bengaluru: {
    id: 'bengaluru', name: 'Bengaluru', short: 'Bengaluru', metroName: 'Namma Metro',
    centre: { lat: 12.9716, lng: 77.5946, radiusKm: 60 },
    areas: [
      { label: 'Central Bengaluru', lat: 12.9757, lng: 77.6011 }, { label: 'South Bengaluru', lat: 12.925, lng: 77.5938 },
      { label: 'North Bengaluru', lat: 13.035, lng: 77.597 }, { label: 'East Bengaluru', lat: 12.9784, lng: 77.6408 },
      { label: 'West Bengaluru', lat: 12.9915, lng: 77.5521 }, { label: 'Whitefield', lat: 12.9698, lng: 77.7499 },
      { label: 'Electronic City', lat: 12.8452, lng: 77.6602 },
    ],
    // Namma Metro (BMRCL) fares by distance, as set in Feb 2025. A further 5% rise planned for Feb 2026 was reported as put on hold.
    slabs: [
      { upToKm: 2, weekday: 10, sunday: 10 }, { upToKm: 4, weekday: 20, sunday: 20 }, { upToKm: 6, weekday: 30, sunday: 30 },
      { upToKm: 8, weekday: 40, sunday: 40 }, { upToKm: 10, weekday: 50, sunday: 50 }, { upToKm: 15, weekday: 60, sunday: 60 },
      { upToKm: 20, weekday: 70, sunday: 70 }, { upToKm: 25, weekday: 80, sunday: 80 }, { upToKm: Infinity, weekday: 90, sunday: 90 },
    ],
    metroBookUrl: 'https://www.ixigo.com/metro/bengaluru', metroBookLabel: 'Book metro ticket on ixigo',
    metroNote: 'You choose your stations on ixigo. Tickets are Namma Metro QR codes. Also on the Namma Metro app, Paytm and BMRCL\u2019s WhatsApp chatbot (81055 56677).',
    hints: ['Lalbagh', 'free places', 'Bangalore Palace', 'nearest metro', 'Cubbon Park'],
    suggestions: ['Free places to visit', 'Museums open on Tuesday', 'Ticket price for Bangalore Palace', 'Nearest metro to Cubbon Park', 'Temples near me', 'Gardens to visit', 'Places open today'],
    help: 'Ask me about places in Bengaluru. For example: free places to visit, parks open today, ticket price for Bangalore Palace.',
    greeting: 'Hi! Ask me about places to visit in Bengaluru. Tap the mic and speak, or type.',
  },
};
export const CITY_LIST: CityInfo[] = [CITIES.delhi, CITIES.bengaluru];
export const cityOf = (p: Pick<Place, 'city'>): City => p.city ?? 'delhi';
export const ALL_AREAS = CITY_LIST.flatMap((c) => c.areas);

/** The city a point is in: the nearest city centre whose service radius contains it, or null when it is in neither. */
export function detectCity(at: Coords): City | null {
  let best: { id: City; km: number } | null = null;
  for (const c of CITY_LIST) {
    const km = distanceKm(at, c.centre);
    if (km <= c.centre.radiusKm && (!best || km < best.km)) best = { id: c.id, km };
  }
  return best ? best.id : null;
}
