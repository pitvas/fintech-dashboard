import { TestBed } from '@angular/core/testing';
import { applyBatch, createStates } from '../market/metrics';
import { FakeWorker } from '../testing/fake-worker';
import { MarketClient } from './market-client';
import { DEFAULT_SETTINGS, SettingsStore } from './settings-store';

const NEXT = { instrumentCount: 2, updatesPerBatch: 10, intervalMs: 100 };

function tradedStates(instrumentCount: number) {
  const states = createStates(instrumentCount);
  applyBatch(states, new Int32Array([0, 10200, 30, 10196, 10200, 600, 400]));
  return states;
}

describe('MarketClient', () => {
  let client: MarketClient;
  let store: SettingsStore;
  let worker: FakeWorker;

  beforeEach(() => {
    FakeWorker.instances = [];
    vi.stubGlobal('Worker', FakeWorker);
    client = TestBed.inject(MarketClient);
    store = TestBed.inject(SettingsStore);
    worker = FakeWorker.instances[0];
  });

  afterEach(() => vi.unstubAllGlobals());

  it('starts with the default settings when the worker is ready', () => {
    expect(client.status()).toBe('loading');

    worker.emit({ type: 'ready' });

    expect(client.status()).toBe('running');
    expect(worker.commands).toEqual([{ type: 'apply', runId: 0, settings: DEFAULT_SETTINGS }]);
    expect(store.settings()).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps values and totals through pause and resume', () => {
    worker.emit({ type: 'ready' });
    const states = tradedStates(5);
    worker.emit({ type: 'snapshot', runId: 0, states });

    client.pause();
    expect(client.status()).toBe('paused');
    client.resume();

    expect(client.status()).toBe('running');
    expect(client.states()).toBe(states);
    expect(worker.commands.map(({ type }) => type)).toEqual(['apply', 'pause', 'resume']);
  });

  it('clears the previous run and starts generation when settings are applied while paused', () => {
    worker.emit({ type: 'ready' });
    worker.emit({ type: 'snapshot', runId: 0, states: tradedStates(5) });
    client.pause();

    store.apply(NEXT);

    expect(client.states()).toEqual(createStates(2));
    expect(client.status()).toBe('running');
    expect(worker.commands.at(-1)).toEqual({ type: 'apply', runId: 1, settings: NEXT });
    expect(store.settings()).toEqual(NEXT);
  });

  it('rejects a snapshot from the previous run', () => {
    worker.emit({ type: 'ready' });
    store.apply(NEXT);

    worker.emit({ type: 'snapshot', runId: 0, states: tradedStates(5) });
    expect(client.states()).toEqual(createStates(2));

    const current = tradedStates(2);
    worker.emit({ type: 'snapshot', runId: 1, states: current });
    expect(client.states()).toBe(current);
  });

  it('uses settings applied before the worker was ready', () => {
    store.apply(NEXT);
    expect(worker.commands).toEqual([]);

    worker.emit({ type: 'ready' });
    expect(worker.commands).toEqual([{ type: 'apply', runId: 1, settings: NEXT }]);
  });

  it.each([
    [undefined, 'the worker script could not be loaded'],
    ['RuntimeError: unreachable', 'RuntimeError: unreachable'],
  ])('stops and reports a worker error (%s)', (message, expected) => {
    worker.onerror?.({ message });

    expect(client.status()).toBe('error');
    expect(client.error()).toBe(expected);
    expect(worker.terminated).toBe(true);
  });

  it('stops and reports an initialization error', () => {
    worker.emit({ type: 'error', message: 'producer.wasm: HTTP 404' });

    expect(client.status()).toBe('error');
    expect(client.error()).toBe('producer.wasm: HTTP 404');
    expect(worker.terminated).toBe(true);
  });

  it('terminates the worker when it is destroyed', () => {
    TestBed.resetTestingModule();
    expect(worker.terminated).toBe(true);
  });
});
