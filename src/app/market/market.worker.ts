/// <reference lib="webworker" />

import { Command } from './messages';
import { ProducerExports } from './producer';
import { Client, ProducerHub } from './producer-hub';

const hub = new ProducerHub();

// The same script runs as a SharedWorker or, where that is not supported, as a dedicated Worker.
if ('onconnect' in globalThis) {
  addEventListener('connect', (event) => {
    const [port] = (event as MessageEvent).ports;
    port.onmessage = ({ data }: MessageEvent<Command>) => hub.handle(port, data);
    hub.connect(port);
  });
} else {
  const tab: Client = { postMessage: (message) => postMessage(message) };
  addEventListener('message', ({ data }: MessageEvent<Command>) => hub.handle(tab, data));
  hub.connect(tab);
}

// Closing the failed worker lets a reloaded tab start a new one, even if other tabs are open.
function fail(message: string): void {
  hub.fail(message);
  close();
}

// A SharedWorker does not report its uncaught exceptions to the tabs.
addEventListener('error', (event) => {
  event.preventDefault();
  fail(event.message);
});

async function load(): Promise<ProducerExports> {
  const response = await fetch(new URL('./wasm/producer.wasm', import.meta.url));
  if (!response.ok) throw new Error(`producer.wasm: HTTP ${response.status}`);
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
  return instance.exports as unknown as ProducerExports;
}

load()
  .then((wasm) => hub.start(wasm))
  .catch((error: unknown) => fail(String(error)));
