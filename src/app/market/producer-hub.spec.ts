import { DEFAULT_SETTINGS, WorkerMessage } from './messages';
import { ProducerExports } from './producer';
import { CLIENT_TIMEOUT_MS, ProducerHub } from './producer-hub';

const NEXT = { instrumentCount: 2, updatesPerBatch: 1, intervalMs: 100 };

function createTab() {
  const messages: WorkerMessage[] = [];
  return {
    messages,
    postMessage: (message: WorkerMessage) => void messages.push(structuredClone(message)),
  };
}

describe('ProducerHub', () => {
  let hub: ProducerHub;
  let wasm: ProducerExports;

  beforeEach(() => {
    vi.useFakeTimers();
    hub = new ProducerHub();
    const memory = { buffer: new ArrayBuffer(1000 * 7 * 4) };
    const generateBatch = () =>
      new Int32Array(memory.buffer).set([0, 10000, 10, 10000, 10002, 600, 400]);
    wasm = { memory, init: vi.fn(), generateBatch, batchAddress: () => 0 };
  });

  afterEach(() => vi.useRealTimers());

  it('starts one run with the default settings', () => {
    const tab = createTab();
    hub.connect(tab);
    expect(tab.messages).toEqual([]);

    hub.start(wasm);
    expect(tab.messages).toMatchObject([
      { type: 'state', runId: 1, status: 'running', settings: DEFAULT_SETTINGS },
    ]);
  });

  it('gives a new tab the current run, even when it is paused', () => {
    const first = createTab();
    hub.connect(first);
    hub.start(wasm);
    hub.handle(first, { type: 'apply', settings: NEXT });
    vi.advanceTimersByTime(300);
    hub.handle(first, { type: 'pause' });

    const second = createTab();
    hub.connect(second);

    expect(second.messages).toEqual([first.messages.at(-1)]);
    expect(second.messages[0]).toMatchObject({ runId: 2, status: 'paused', settings: NEXT });
    expect(second.messages[0]).toHaveProperty('states.0.volume', 30);
    expect(wasm.init).toHaveBeenCalledTimes(2);
  });

  it('sends the same data and changes to every tab', () => {
    const first = createTab();
    const second = createTab();
    hub.connect(first);
    hub.connect(second);
    hub.start(wasm);
    vi.advanceTimersByTime(1000);
    hub.handle(second, { type: 'pause' });

    expect(first.messages.length).toBe(4);
    expect(first.messages.at(-1)).toMatchObject({ type: 'state', status: 'paused' });
    expect(second.messages).toEqual(first.messages);
  });

  it('keeps the run when the first tab leaves', () => {
    const first = createTab();
    const second = createTab();
    hub.connect(first);
    hub.connect(second);
    hub.start(wasm);
    hub.handle(first, { type: 'disconnect' });
    vi.advanceTimersByTime(500);

    expect(first.messages.length).toBe(1);
    expect(second.messages.length).toBe(2);
  });

  it('applies commands that arrive before the Wasm module is loaded', () => {
    const tab = createTab();
    hub.connect(tab);
    hub.handle(tab, { type: 'apply', settings: NEXT });
    hub.start(wasm);

    expect(tab.messages.at(-1)).toMatchObject({ runId: 2, settings: NEXT });
  });

  it('answers a ping while the Wasm module is loading', () => {
    const tab = createTab();
    hub.connect(tab);
    hub.handle(tab, { type: 'ping' });
    expect(tab.messages).toEqual([{ type: 'pong' }]);
  });

  it('removes a tab that stopped pinging and takes it back when it returns', () => {
    const silent = createTab();
    const dedicated = createTab();
    hub.connect(silent);
    hub.connect(dedicated);
    hub.start(wasm);
    hub.handle(silent, { type: 'ping' });
    vi.advanceTimersByTime(CLIENT_TIMEOUT_MS + 1000);

    const received = silent.messages.length;
    const others = dedicated.messages.length;
    vi.advanceTimersByTime(1000);
    expect(silent.messages.length).toBe(received);
    expect(dedicated.messages.length).toBe(others + 2);

    hub.handle(silent, { type: 'ping' });
    expect(silent.messages.slice(received)).toMatchObject([{ type: 'state' }, { type: 'pong' }]);
  });

  it('reports a failure to every tab', () => {
    const tabs = [createTab(), createTab()];
    tabs.forEach((tab) => hub.connect(tab));
    hub.fail('producer.wasm: HTTP 404');

    for (const { messages } of tabs) {
      expect(messages).toEqual([{ type: 'error', message: 'producer.wasm: HTTP 404' }]);
    }
  });
});
