export interface Totals {
  volume: number;
  tradedValue: number;
}

export interface InstrumentState extends Totals {
  priceCents: number;
  bidCents: number;
  askCents: number;
  bidQuantity: number;
  askQuantity: number;
}

export function addTrade(totals: Totals, priceCents: number, quantity: number): void {
  totals.volume += quantity;
  totals.tradedValue += priceCents * quantity;
}

export function vwap(totals: Totals): number | null {
  return totals.volume === 0 ? null : totals.tradedValue / totals.volume;
}

export function createStates(instrumentCount: number): InstrumentState[] {
  return Array.from({ length: instrumentCount }, (): InstrumentState => ({
    volume: 0,
    tradedValue: 0,
    priceCents: 0,
    bidCents: 0,
    askCents: 0,
    bidQuantity: 0,
    askQuantity: 0,
  }));
}

export function applyBatch(states: InstrumentState[], batch: Int32Array) {
  for (let i = 0; i < batch.length / 7; i++) {
    const start = i * 7;
    const state = states[batch[start]];
    const priceCents = batch[start + 1];

    addTrade(state, priceCents, batch[start + 2]);

    state.priceCents = priceCents;
    state.bidCents = batch[start + 3];
    state.askCents = batch[start + 4];
    state.bidQuantity = batch[start + 5];
    state.askQuantity = batch[start + 6];
  }
}

export function lastPriceCents(state: InstrumentState): number | null {
  return state.volume === 0 ? null : state.priceCents;
}

export function spreadCents(state: InstrumentState): number | null {
  return state.volume === 0 ? null : state.askCents - state.bidCents;
}

export function imbalance(state: InstrumentState): number | null {
  const total = state.bidQuantity + state.askQuantity;
  return total === 0 ? null : (state.bidQuantity - state.askQuantity) / total;
}
