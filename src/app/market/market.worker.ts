/// <reference lib="webworker" />

import { applyBatch, createStates, InstrumentState } from './metrics';
import { Settings } from './messages';

async function start(): Promise<void> {
  const response = await fetch(new URL('./wasm/producer.wasm', import.meta.url));
  if (!response.ok) throw new Error(`producer.wasm: HTTP ${response.status}`);
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
  const { memory, init, generateBatch, batchAddress } = instance.exports as {
    memory: WebAssembly.Memory;
    init: (startPrice: number, instruments: number, seed: number) => void;
    generateBatch: (count: number) => void;
    batchAddress: () => number;
  };
  let settings: Settings;
  let states: InstrumentState[];
  let timer: number | undefined;
  let runId: number;

  function tick() {
    const count = settings.updatesPerBatch;
    generateBatch(count);
    applyBatch(states, new Int32Array(memory.buffer, batchAddress(), count * 7));
    postMessage({ type: 'snapshot', runId, states });
  }

  function resume() {
    clearInterval(timer);
    timer = setInterval(tick, settings.intervalMs);
  }

  function apply(nextRunId: number, next: Settings): void {
    settings = next;
    runId = nextRunId;
    init(10000, settings.instrumentCount, Date.now());
    states = createStates(settings.instrumentCount);
    resume();
  }

  addEventListener('message', ({ data }) => {
    switch (data.type) {
      case 'pause':
        clearInterval(timer);
        break;
      case 'resume':
        resume();
        break;
      case 'apply':
        apply(data.runId, data.settings);
    }
  });

  postMessage({ type: 'ready' });
}

start().catch((error: unknown) => postMessage({ type: 'error', message: String(error) }));
