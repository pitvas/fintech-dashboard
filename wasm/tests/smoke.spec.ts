import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const wasmUrl = new URL('../../public/wasm/producer.wasm', import.meta.url);

describe('compiled Wasm module', () => {
  it('loads and executes an exported function', async () => {
    const { instance } = await WebAssembly.instantiate(await readFile(wasmUrl), {});
    const { ping } = instance.exports as { ping: (value: number) => number };

    expect(ping(41)).toBe(42);
  });
});
