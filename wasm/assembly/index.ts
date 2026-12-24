let state: u32 = 1;
let instrumentCount: u32 = 0;
const MAX_INSTRUMENTS = 50;
const MIN_INSTRUMENTS = 1;
const MIN_UPDATES = 1;
const MAX_UPDATES = 1000;
const FIELDS = 7;
const FIELD_SIZE = 4; // bytes in i32
const UPDATE_SIZE = FIELDS * FIELD_SIZE;
const PRICES: usize = memory.data(MAX_INSTRUMENTS * FIELD_SIZE);
const BATCH: usize = memory.data(MAX_UPDATES * UPDATE_SIZE);

function next(): u32 {
  state = state * 1664525 + 1013904223;
  return state;
}

function coin(): bool {
  return (next() >> 31) == 1;
}

function randomBelow(n: u32): u32 {
  return <u32>((<u64>next() * n) >> 32);
}

function priceChange(): i32 {
  return <i32>randomBelow(11) - 5;
}

export function nextPrice(i: i32): i32 {
  const address: usize = PRICES + <usize>i * FIELD_SIZE;
  let price = load<i32>(address) + priceChange();

  if (price < 1) {
    price = 1;
  }

  store<i32>(address, price);

  return price;
}

function writeUpdate(k: i32, i: i32): void {
  const address: usize = BATCH + <usize>k * UPDATE_SIZE;
  const bid: i32 = nextPrice(i);
  const ask: i32 = bid + <i32>randomBelow(5) + 1;
  const tradePrice: i32 = coin() ? ask : bid;

  store<i32>(address, i); // number of instrument
  store<i32>(address + 4, tradePrice); // trade price
  store<i32>(address + 8, <i32>randomBelow(100) + 1); // trade quantity
  store<i32>(address + 12, bid); // bid cents
  store<i32>(address + 16, ask); // ask cents
  store<i32>(address + 20, <i32>randomBelow(1000)); // bidQuantity
  store<i32>(address + 24, <i32>randomBelow(1000)); // askQuantity
}

export function init(startPrice: i32, instruments: i32, seed: u32): void {
  if (instruments < MIN_INSTRUMENTS || instruments > MAX_INSTRUMENTS) {
    unreachable();
  }

  instrumentCount = <u32>instruments;
  state = seed;

  for (let i = 0; i < MAX_INSTRUMENTS; i++) {
    store<i32>((PRICES + <usize>i * FIELD_SIZE), startPrice);
  }
}

export function generateBatch(count: i32): void {
  if (count < MIN_UPDATES || count > MAX_UPDATES) {
    unreachable();
  }

  for (let k = 0; k < count; k++) {
    const i: i32 = <i32>randomBelow(instrumentCount);
    writeUpdate(k, i);
  }
}

export function batchAddress(): usize {
  return BATCH;
}
