import { TestBed } from '@angular/core/testing';
import { DEFAULT_SETTINGS } from '../market/messages';
import { applyBatch, createStates } from '../market/metrics';
import { FakeSharedWorker, FakeWorker, runState } from '../testing/fake-worker';
import { MarketClient } from './market-client';
import { PING_INTERVAL_MS } from './producer-connection';

const NEXT = { instrumentCount: 2, updatesPerBatch: 10, intervalMs: 100 };

function tradedStates(instrumentCount: number) {
  const states = createStates(instrumentCount);
  applyBatch(states, new Int32Array([0, 10200, 30, 10196, 10200, 600, 400]));
  return states;
}

const started = (runId = 1) =>
  runState({ runId, status: 'running', settings: DEFAULT_SETTINGS, states: createStates(5) });

afterEach(() => vi.unstubAllGlobals());

describe('MarketClient', () => {
  let client: MarketClient;
  let worker: FakeWorker;

  beforeEach(() => {
    FakeWorker.instances = [];
    vi.stubGlobal('Worker', FakeWorker);
    client = TestBed.inject(MarketClient);
    worker = FakeWorker.instances[0];
  });

  it('is loading with the default settings until the worker reports a run', () => {
    expect(client.status()).toBe('loading');
    expect(client.settings()).toEqual(DEFAULT_SETTINGS);
    expect(client.states()).toEqual(createStates(5));

    worker.emit(started());
    expect(client.status()).toBe('running');
  });

  it('shows a run that another tab has already started and paused', () => {
    const states = tradedStates(2);
    worker.emit(runState({ runId: 7, status: 'paused', settings: NEXT, states }));

    expect(client.status()).toBe('paused');
    expect(client.settings()).toEqual(NEXT);
    expect(client.states()).toBe(states);
  });

  it('sends pause and resume only when they make sense', () => {
    client.pause();
    client.resume();
    expect(worker.commands).toEqual([]);

    worker.emit(started());
    client.resume();
    client.pause();
    expect(worker.commands).toEqual([{ type: 'pause' }]);

    worker.emit({ ...started(), status: 'paused' });
    client.resume();
    expect(worker.commands).toEqual([{ type: 'pause' }, { type: 'resume' }]);
  });

  it('does not apply settings before the producer has started', () => {
    client.apply(NEXT);
    expect(worker.commands).toEqual([]);
  });

  it('clears the previous run when a new one starts', () => {
    worker.emit(started());
    worker.emit({ type: 'snapshot', runId: 1, states: tradedStates(5) });

    client.apply(NEXT);
    expect(worker.commands).toEqual([{ type: 'apply', settings: NEXT }]);

    worker.emit(runState({ runId: 2, status: 'running', settings: NEXT, states: createStates(2) }));
    expect(client.states()).toEqual(createStates(2));
    expect(client.settings()).toEqual(NEXT);
  });

  it('rejects a snapshot from the previous run', () => {
    worker.emit(started(2));

    worker.emit({ type: 'snapshot', runId: 1, states: tradedStates(5) });
    expect(client.states()).toEqual(createStates(5));

    const current = tradedStates(5);
    worker.emit({ type: 'snapshot', runId: 2, states: current });
    expect(client.states()).toBe(current);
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

describe('MarketClient with SharedWorker support', () => {
  let client: MarketClient;
  let port: FakeSharedWorker['port'];

  beforeEach(() => {
    vi.useFakeTimers();
    FakeWorker.instances = [];
    FakeSharedWorker.instances = [];
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('SharedWorker', FakeSharedWorker);
    client = TestBed.inject(MarketClient);
    port = FakeSharedWorker.instances[0].port;
    // The fake port is a FakeWorker too, so forget it: only dedicated workers are counted.
    FakeWorker.instances = [];
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  const transition = (type: 'pagehide' | 'pageshow', persisted: boolean) =>
    dispatchEvent(Object.assign(new Event(type), { persisted }));

  function expectReconnected() {
    expect(port.commands.at(-1)).toEqual({ type: 'disconnect' });
    expect(port.closed).toBe(true);
    expect(FakeSharedWorker.instances.length).toBe(2);
    expect(client.status()).toBe('loading');

    FakeSharedWorker.instances[1].port.emit(started());
    expect(client.status()).toBe('running');
  }

  it('talks to the shared producer through its port', () => {
    port.emit(started());
    client.pause();

    expect(client.status()).toBe('running');
    expect(port.commands).toEqual([{ type: 'ping' }, { type: 'pause' }]);
  });

  it.each([true, false])('leaves the shared producer with the page (cached: %s)', (persisted) => {
    transition('pagehide', persisted);

    expect(port.commands.at(-1)).toEqual({ type: 'disconnect' });
    expect(port.closed).toBe(true);
  });

  it('joins again when the page comes back from the cache', () => {
    transition('pageshow', false);
    expect(FakeSharedWorker.instances.length).toBe(1);

    port.emit(started());
    transition('pagehide', true);
    transition('pageshow', true);
    expectReconnected();
  });

  it('joins again when the first message never comes', () => {
    vi.advanceTimersByTime(PING_INTERVAL_MS);
    expectReconnected();
  });

  it('keeps the port while pings are answered and joins again when they are not', () => {
    port.emit({ type: 'pong' });
    vi.advanceTimersByTime(PING_INTERVAL_MS);
    port.emit({ type: 'pong' });
    vi.advanceTimersByTime(PING_INTERVAL_MS);
    expect(FakeSharedWorker.instances.length).toBe(1);

    vi.advanceTimersByTime(PING_INTERVAL_MS);
    expectReconnected();
  });

  it('uses a dedicated worker when the shared one cannot be loaded', () => {
    FakeSharedWorker.instances[0].onerror?.({});
    expect(port.closed).toBe(true);
    expect(client.status()).toBe('loading');

    FakeWorker.instances[0].emit(started());
    expect(client.status()).toBe('running');

    vi.advanceTimersByTime(PING_INTERVAL_MS * 3);
    expect(FakeSharedWorker.instances.length).toBe(1);
  });

  it('uses a dedicated worker when the constructor throws', () => {
    TestBed.resetTestingModule();
    vi.stubGlobal(
      'SharedWorker',
      class {
        constructor() {
          throw new DOMException('blocked', 'SecurityError');
        }
      },
    );
    client = TestBed.inject(MarketClient);

    FakeWorker.instances[0].emit(started());
    expect(client.status()).toBe('running');
  });

  it('reports an error of a running shared producer and stops', () => {
    port.emit(started());
    port.emit({ type: 'error', message: 'RuntimeError: unreachable' });
    vi.advanceTimersByTime(PING_INTERVAL_MS * 3);

    expect(client.error()).toBe('RuntimeError: unreachable');
    expect(port.closed).toBe(true);
    expect(FakeSharedWorker.instances.length).toBe(1);
  });
});
