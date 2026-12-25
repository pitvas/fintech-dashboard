import type { Mock } from 'vitest';
import { RunState, Settings, Snapshot } from './messages';
import { Producer, ProducerExports } from './producer';

const SETTINGS: Settings = { instrumentCount: 2, updatesPerBatch: 3, intervalMs: 500 };

describe('Producer', () => {
  let init: Mock<ProducerExports['init']>;
  let snapshots: Snapshot[];
  let states: RunState[];
  let producer: Producer;

  beforeEach(() => {
    vi.useFakeTimers();
    init = vi.fn<ProducerExports['init']>();
    snapshots = [];
    states = [];
    const memory = { buffer: new ArrayBuffer(1000 * 7 * 4) };
    // Every generated update is a trade of 10 units at $100.00 for the first instrument.
    const generateBatch = (count: number) => {
      const batch = new Int32Array(memory.buffer);
      for (let k = 0; k < count; k++) batch.set([0, 10000, 10, 10000, 10002, 600, 400], k * 7);
    };
    producer = new Producer({ memory, init, generateBatch, batchAddress: () => 0 }, (message) => {
      // postMessage copies the data, so the test does the same.
      const copy = structuredClone(message);
      if (copy.type === 'snapshot') snapshots.push(copy);
      else states.push(copy);
    });
  });

  afterEach(() => vi.useRealTimers());

  const volumes = () => snapshots.map(({ states }) => states[0].volume);

  it('generates one batch per interval and counts every trade', () => {
    producer.handle({ type: 'apply', settings: SETTINGS });
    expect(init).toHaveBeenCalledWith(10000, 2, expect.any(Number));

    vi.advanceTimersByTime(499);
    expect(snapshots).toEqual([]);

    vi.advanceTimersByTime(1001);
    expect(volumes()).toEqual([30, 60, 90]);
  });

  it('stops on pause and resumes with the same totals, without catching up', () => {
    producer.handle({ type: 'apply', settings: SETTINGS });
    vi.advanceTimersByTime(500);

    producer.handle({ type: 'pause' });
    vi.advanceTimersByTime(60_000);
    expect(volumes()).toEqual([30]);

    producer.handle({ type: 'resume' });
    vi.advanceTimersByTime(500);
    expect(volumes()).toEqual([30, 60]);
    expect(init).toHaveBeenCalledTimes(1);
    expect(states.map(({ status }) => status)).toEqual(['running', 'paused', 'running']);
  });

  it('does not delay the next batch when another tab resumes a running producer', () => {
    producer.handle({ type: 'apply', settings: SETTINGS });
    vi.advanceTimersByTime(400);
    producer.handle({ type: 'resume' });
    vi.advanceTimersByTime(100);

    expect(volumes()).toEqual([30]);
  });

  it('starts a new run from zero when settings are applied while paused', () => {
    producer.handle({ type: 'apply', settings: SETTINGS });
    vi.advanceTimersByTime(500);
    producer.handle({ type: 'pause' });

    const next = { instrumentCount: 4, updatesPerBatch: 1, intervalMs: 100 };
    producer.handle({ type: 'apply', settings: next });
    vi.advanceTimersByTime(100);

    expect(snapshots.length).toBe(2);
    expect(snapshots[1].runId).toBe(2);
    expect(snapshots[1].states.map(({ volume }) => volume)).toEqual([10, 0, 0, 0]);
  });

  it('replaces the timer when settings are applied while running', () => {
    producer.handle({ type: 'apply', settings: SETTINGS });
    producer.handle({ type: 'apply', settings: SETTINGS });
    vi.advanceTimersByTime(1000);

    expect(snapshots.map(({ runId }) => runId)).toEqual([2, 2]);
  });
});
