/// <reference lib="webworker" />

import { Command } from './messages';
import { Producer, ProducerExports } from './producer';

async function start(): Promise<void> {
  const response = await fetch(new URL('./wasm/producer.wasm', import.meta.url));
  if (!response.ok) throw new Error(`producer.wasm: HTTP ${response.status}`);
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
  const wasm = instance.exports as unknown as ProducerExports;
  const producer = new Producer(wasm, (snapshot) => postMessage(snapshot));

  addEventListener('message', ({ data }: MessageEvent<Command>) => producer.handle(data));

  postMessage({ type: 'ready' });
}

start().catch((error: unknown) => postMessage({ type: 'error', message: String(error) }));
