import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const wasmUrl = new URL('../../public/wasm/producer.wasm', import.meta.url);

describe('compiled Wasm module', () => {
  it('moves the price by at most 5 cents and keeps it positive', async () => {
    const { instance } = await WebAssembly.instantiate(await readFile(wasmUrl), {});
    const { nextPrice, init } = instance.exports as {
      nextPrice: (i: number) => number;
      init: (startPrice: number, instruments: number, seed: number) => void;
    };
    let prevPrice = 10000;

    init(prevPrice, 1, 1);

    for (let i = 1; i < 10000; i++) {
      const price = nextPrice(0);
      expect(price).toBeGreaterThan(0);
      expect(Math.abs(price - prevPrice)).toBeLessThanOrEqual(5);
      prevPrice = price;
    }
  });

  it('never lets a low price drop below 1 cent', async () => {
    const { instance } = await WebAssembly.instantiate(await readFile(wasmUrl), {});
    const { init, nextPrice } = instance.exports as {
      init: (startPrice: number, instruments: number, seed: number) => void;
      nextPrice: (i: number) => number;
    };

    init(3, 1, 1);

    for (let i = 0; i < 1000; i++) {
      expect(nextPrice(0)).toBeGreaterThanOrEqual(1);
    }
  });

  it('writes a batch that JavaScript can read', async () => {
    const { instance } = await WebAssembly.instantiate(await readFile(wasmUrl), {});
    const { memory, init, generateBatch, batchAddress } = instance.exports as {
      memory: WebAssembly.Memory;
      init: (startPrice: number, instruments: number, seed: number) => void;
      generateBatch: (count: number) => void;
      batchAddress: () => number;
    };
    init(10000, 5, 1);
    generateBatch(100);
    const batch = new Int32Array(memory.buffer, batchAddress(), 100 * 7);

    for (let k = 0; k < 100; k++) {
      const start = k * 7;
      const instrument = batch[start];
      const price = batch[start + 1];
      const quantity = batch[start + 2];
      const bid = batch[start + 3];
      const ask = batch[start + 4];
      const bidQuantity = batch[start + 5];
      const askQuantity = batch[start + 6];

      expect(instrument).toBeGreaterThanOrEqual(0);
      expect(instrument).toBeLessThan(5);
      expect(quantity).toBeGreaterThan(0);
      expect(bid).toBeGreaterThan(0);
      expect(bid).toBeLessThan(ask);
      expect([bid, ask]).toContain(price);
      expect(bidQuantity).toBeGreaterThanOrEqual(0);
      expect(askQuantity).toBeGreaterThanOrEqual(0);
    }
  });

  it('repeats the same trades for the same seed', async () => {
    const { instance } = await WebAssembly.instantiate(await readFile(wasmUrl), {});
    const { memory, init, generateBatch, batchAddress } = instance.exports as {
      memory: WebAssembly.Memory;
      init: (startPrice: number, instruments: number, seed: number) => void;
      generateBatch: (count: number) => void;
      batchAddress: () => number;
    };
    const view = new Int32Array(memory.buffer, batchAddress(), 100 * 7);

    const run = (seed: number) => {
      init(10000, 5, seed);
      generateBatch(100);
      return view.slice();
    };

    const a = run(1);
    const b = run(1);
    const c = run(2);

    expect(b).toEqual(a);
    expect(c).not.toEqual(a);
  });

  it('writes exactly the requested number of updates', async () => {
    const { instance } = await WebAssembly.instantiate(await readFile(wasmUrl), {});
    const { memory, init, generateBatch, batchAddress } = instance.exports as {
      memory: WebAssembly.Memory;
      init: (startPrice: number, instruments: number, seed: number) => void;
      generateBatch: (count: number) => void;
      batchAddress: () => number;
    };

    init(10000, 5, 1);
    generateBatch(3);
    const view = new Int32Array(memory.buffer, batchAddress(), 4 * 7);

    expect(view[0 * 7 + 2]).toBeGreaterThan(0);
    expect(view[1 * 7 + 2]).toBeGreaterThan(0);
    expect(view[2 * 7 + 2]).toBeGreaterThan(0);
    expect(view[3 * 7 + 2]).toBe(0);
  });

  it('accepts only 1 to 50 instruments', async () => {
    const { instance } = await WebAssembly.instantiate(await readFile(wasmUrl), {});
    const { init } = instance.exports as {
      init: (startPrice: number, instruments: number, seed: number) => void;
    };

    expect(() => init(10000, 1, 1)).not.toThrow();
    expect(() => init(10000, 50, 1)).not.toThrow();
    expect(() => init(10000, 0, 1)).toThrow(WebAssembly.RuntimeError);
    expect(() => init(10000, 51, 1)).toThrow(WebAssembly.RuntimeError);
  });

  it('accepts only 1 to 1000 updates per batch', async () => {
    const { instance } = await WebAssembly.instantiate(await readFile(wasmUrl), {});
    const { init, generateBatch } = instance.exports as {
      init: (startPrice: number, instruments: number, seed: number) => void;
      generateBatch: (count: number) => void;
    };

    init(10000, 5, 1);

    expect(() => generateBatch(1)).not.toThrow();
    expect(() => generateBatch(1000)).not.toThrow();
    expect(() => generateBatch(0)).toThrow(WebAssembly.RuntimeError);
    expect(() => generateBatch(1001)).toThrow(WebAssembly.RuntimeError);
  });
});
