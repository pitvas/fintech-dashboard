import { formatCents, formatImbalance, formatVolume } from './format';
import { SYMBOLS } from './symbols';

describe('format', () => {
  it('formats cents as currency and rounds only for display', () => {
    expect(formatCents(10150)).toBe('$101.50');
    expect(formatCents(10150.6)).toBe('$101.51');
    expect(formatCents(4)).toBe('$0.04');
  });

  it('shows unavailable values, but a zero volume', () => {
    expect(formatCents(null)).toBe('N/A');
    expect(formatImbalance(null)).toBe('N/A');
    expect(formatVolume(0)).toBe('0');
  });

  it('shows imbalance with its sign', () => {
    expect(formatImbalance(0.2)).toBe('+0.20');
    expect(formatImbalance(-1)).toBe('-1.00');
    expect(formatImbalance(-0.001)).toBe('0.00');
  });

  it('has a unique symbol for each of the 50 instruments', () => {
    expect(new Set(SYMBOLS).size).toBe(50);
  });
});
