import {
  addTrade,
  applyBatch,
  createStates,
  imbalance,
  lastPriceCents,
  spreadCents,
  Totals,
  vwap,
} from './metrics';

describe('metrics', () => {
  it('matches the worked example', () => {
    const totals: Totals = { volume: 0, tradedValue: 0 };

    addTrade(totals, 10000, 10);
    addTrade(totals, 10200, 30);

    expect(totals.volume).toBe(40);
    expect(vwap(totals)).toBe(10150);
  });

  it('has no VWAP before the first trade', () => {
    expect(vwap({ volume: 0, tradedValue: 0 })).toBeNull();
  });

  it('applies each update to its own instrument', () => {
    const states = createStates(2);

    applyBatch(
      states,
      new Int32Array([
        0, 10000, 5, 9998, 10000, 600, 400, 1, 5000, 2, 5000, 5003, 100, 300, 0, 10003, 8, 10003,
        10005, 300, 500,
      ]),
    );

    expect(states[0]).toEqual({
      volume: 13,
      tradedValue: 130024,
      priceCents: 10003,
      bidCents: 10003,
      askCents: 10005,
      bidQuantity: 300,
      askQuantity: 500,
    });
    expect(states[1]).toEqual({
      volume: 2,
      tradedValue: 10000,
      priceCents: 5000,
      bidCents: 5000,
      askCents: 5003,
      bidQuantity: 100,
      askQuantity: 300,
    });
  });

  it('reads price, spread and imbalance from the latest update', () => {
    const states = createStates(1);
    applyBatch(states, new Int32Array([0, 10200, 30, 10196, 10200, 600, 400]));

    expect(lastPriceCents(states[0])).toBe(10200);
    expect(spreadCents(states[0])).toBe(4);
    expect(imbalance(states[0])).toBe(0.2);
  });

  it('returns null when there is nothing to show', () => {
    const states = createStates(1);

    expect(lastPriceCents(states[0])).toBeNull();
    expect(spreadCents(states[0])).toBeNull();

    applyBatch(states, new Int32Array([0, 10200, 30, 10196, 10200, 0, 0]));
    expect(imbalance(states[0])).toBeNull();
  });
});
