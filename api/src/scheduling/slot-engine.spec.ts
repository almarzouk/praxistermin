import { computeSlots, localDateTime, SlotQuery } from './slot-engine.js';

const base = (over: Partial<SlotQuery> = {}): SlotQuery => ({
  fromDate: '2027-03-01', // Monday
  toDate: '2027-03-01',
  durationMinutes: 20,
  bufferMinutes: 0,
  stepMinutes: 10,
  practitioners: [{ id: 'p1', absences: [], windows: [{ weekday: 1, startTime: '08:00', endTime: '09:00', locationId: 'l1' }] }],
  holidays: new Set(),
  busy: new Map(),
  now: new Date('2027-02-20T08:00:00Z'),
  minLeadMinutes: 0,
  maxDaysAhead: 60,
  ...over,
});

describe('computeSlots', () => {
  it('fills a working window with steps that fit the duration', () => {
    const slots = computeSlots(base());
    expect(slots.map((s) => s.start.slice(11, 16))).toEqual(['08:00', '08:10', '08:20', '08:30', '08:40']);
  });

  it('skips public holidays and weekdays without hours', () => {
    expect(computeSlots(base({ holidays: new Set(['2027-03-01']) }))).toHaveLength(0);
    expect(computeSlots(base({ fromDate: '2027-03-02', toDate: '2027-03-02' }))).toHaveLength(0);
  });

  it('removes slots that overlap existing appointments, absences and buffers', () => {
    const busyStart = localDateTime('2027-03-01', '08:20').toJSDate();
    const busyEnd = localDateTime('2027-03-01', '08:40').toJSDate();
    const busy = new Map([['p1', [{ start: busyStart, end: busyEnd }]]]);
    expect(computeSlots(base({ busy })).map((s) => s.start.slice(11, 16))).toEqual(['08:00', '08:40']);
    // with a 10 minute buffer the neighbours of the busy block disappear too
    expect(computeSlots(base({ busy, bufferMinutes: 10 })).map((s) => s.start.slice(11, 16))).toEqual([]);
    const absent = base({ practitioners: [{ id: 'p1', windows: base().practitioners[0].windows, absences: [{ start: busyStart, end: busyEnd }] }] });
    expect(computeSlots(absent)).toHaveLength(2);
  });

  it('honours the minimum lead time and the booking horizon', () => {
    const now = localDateTime('2027-03-01', '07:50').toJSDate();
    expect(computeSlots(base({ now, minLeadMinutes: 30 })).map((s) => s.start.slice(11, 16))).toEqual(['08:20', '08:30', '08:40']);
    expect(computeSlots(base({ now: new Date('2027-01-01T00:00:00Z'), maxDaysAhead: 30 }))).toHaveLength(0);
  });

  it('needs a free room when the type requires one', () => {
    const r = localDateTime('2027-03-01', '08:00').toJSDate();
    const busy = new Map([['room1', [{ start: r, end: localDateTime('2027-03-01', '09:00').toJSDate() }]]]);
    expect(computeSlots(base({ roomIds: ['room1'], busy }))).toHaveLength(0);
    const slots = computeSlots(base({ roomIds: ['room1', 'room2'], busy }));
    expect(slots[0].roomId).toBe('room2');
    expect(computeSlots(base({ roomIds: [] }))).toHaveLength(0);
  });

  it('offers nothing on a day whose daily quota is used up', () => {
    expect(computeSlots(base({ quotaLeft: new Map([['2027-03-01', 2]]) }))).toHaveLength(5);
    expect(computeSlots(base({ quotaLeft: new Map([['2027-03-01', 0]]) }))).toHaveLength(0);
  });

  it('keeps local wall-clock times across the switch to summer time', () => {
    // 28 March 2027 is the last Sunday in March: clocks jump from 02:00 to 03:00 in Berlin.
    const q = base({
      fromDate: '2027-03-26',
      toDate: '2027-03-29',
      practitioners: [
        {
          id: 'p1',
          absences: [],
          windows: [
            { weekday: 5, startTime: '08:00', endTime: '08:20', locationId: 'l1' },
            { weekday: 1, startTime: '08:00', endTime: '08:20', locationId: 'l1' },
          ],
        },
      ],
    });
    const slots = computeSlots(q);
    expect(slots.map((s) => s.start)).toEqual(['2027-03-26T08:00:00.000+01:00', '2027-03-29T08:00:00.000+02:00']);
  });
});
