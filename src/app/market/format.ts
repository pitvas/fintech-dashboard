export const UNAVAILABLE = 'N/A';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const integer = new Intl.NumberFormat('en-US');
const signed = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});

export function formatCents(cents: number | null): string {
  return cents === null ? UNAVAILABLE : currency.format(cents / 100);
}

export function formatVolume(volume: number): string {
  return integer.format(volume);
}

export function formatImbalance(imbalance: number | null): string {
  return imbalance === null ? UNAVAILABLE : signed.format(imbalance);
}
