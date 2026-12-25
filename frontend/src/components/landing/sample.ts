import type { Lane, Source, Visit } from '../day/model';

/** Example data for the public pages. Same practice, doctors and types as the demo, but nothing here comes from the server. */
export const TYPES = [
  { id: 'akut', minutes: 10, color: '#dc2626', weight: 30 },
  { id: 'kontrolle', minutes: 15, color: '#2563eb', weight: 24 },
  { id: 'impfung', minutes: 10, color: '#0891b2', weight: 14 },
  { id: 'labor', minutes: 10, color: '#be123c', weight: 12 },
  { id: 'checkup', minutes: 30, color: '#16a34a', weight: 12 },
  { id: 'haut', minutes: 15, color: '#d946ef', weight: 6 },
] as const;
export type TypeId = (typeof TYPES)[number]['id'];

const LANES: Lane[] = [
  { key: 'lindner', name: 'Dr. Lindner', color: '#2563eb', hours: [[480, 720], [840, 1080]] },
  { key: 'hartmann', name: 'Dr. Hartmann', color: '#0d9488', hours: [[480, 750], [900, 1080]] },
  { key: 'krueger', name: 'Dr. Krüger', color: '#9333ea', hours: [[480, 780], [840, 1020]] },
  { key: 'aydin', name: 'Mehmet Aydın', color: '#ea580c', hours: [[540, 780], [840, 960]] },
];
const PEOPLE = 'Berg Sommer Yılmaz Hahn Petrov Lange Nowak Ziegler Okafor Brandt Vogt Demir Kühn Rossi Seidel Arslan Busch Meier Kaya Otto Franke Haas Ivanova Jahn'.split(' ');

/** Small seeded generator, so server and browser draw the same day. */
function dice(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Books a day and then lets it happen: people come early, treatments run long, doctors fall behind and catch up. */
export function sampleDay(typeName: (id: TypeId) => string, person: (name: string) => string): { lanes: Lane[]; visits: Visit[] } {
  const roll = dice(20);
  const total = TYPES.reduce((a, t) => a + t.weight, 0);
  const visits: Visit[] = [];
  for (const lane of LANES) {
    let free = 0;
    for (const [from, to] of lane.hours) {
      free = Math.max(free, from);
      for (let start = from; start + 10 <= to; ) {
        if (roll() < 0.12) { start += 10; continue; }
        let pick = roll() * total;
        const type = TYPES.find((t) => (pick -= t.weight) < 0) ?? TYPES[0];
        if (start + type.minutes > to) break;
        const missed = roll() < 0.045;
        const s = roll();
        const source: Source = type.id === 'akut' && s > 0.7 ? 'walk_in' : s < 0.52 ? 'online' : s < 0.92 ? 'phone' : 'recall';
        const arrived = Math.round(start - 3 - roll() * 14);
        const called = Math.round(Math.max(arrived + 1, free, start - 3 + roll() * 4));
        const finished = Math.round(called + type.minutes * (called - start > 14 ? 0.7 : 0.82 + roll() * 0.6));
        visits.push({
          id: `${lane.key}-${start}`, lane: lane.key, start, end: start + type.minutes,
          arrived: missed ? null : arrived, called: missed ? null : called, finished: missed ? null : finished,
          label: person(PEOPLE[visits.length % PEOPLE.length]), type: typeName(type.id), typeId: type.id, color: type.color, source,
          status: missed ? 'no_show' : 'done', number: null, room: null,
        });
        if (!missed) free = finished;
        start += type.minutes;
      }
    }
  }
  [...visits].filter((v) => v.arrived !== null).sort((a, b) => a.arrived! - b.arrived!).forEach((v, i) => { v.number = i + 1; });
  return { lanes: LANES, visits };
}
