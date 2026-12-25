import { Component, computed, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { formatCents, formatImbalance, formatVolume } from '../../market/format';
import {
  imbalance,
  InstrumentState,
  lastPriceCents,
  spreadCents,
  vwap,
} from '../../market/metrics';
import { SYMBOLS } from '../../market/symbols';
import { MarketClient, Status } from '../../services/market-client';

const STATUS_LABELS: Record<Status, string> = {
  loading: 'Starting',
  running: 'Running',
  paused: 'Paused',
  error: 'Failed',
};

function toRow(state: InstrumentState, index: number) {
  const balance = imbalance(state);
  return {
    symbol: SYMBOLS[index],
    lastPrice: formatCents(lastPriceCents(state)),
    spread: formatCents(spreadCents(state)),
    volume: formatVolume(state.volume),
    vwap: formatCents(vwap(state)),
    imbalance: formatImbalance(balance),
    // The bar grows from the middle of the track: right for bids, left for asks.
    barLeft: 50 + Math.min(balance ?? 0, 0) * 50,
    barWidth: Math.abs(balance ?? 0) * 50,
    moreAsks: balance !== null && balance < 0,
  };
}

@Component({
  imports: [MatButton],
  selector: 'app-market-page',
  styleUrl: './market-page.scss',
  templateUrl: './market-page.html',
})
export class MarketPage {
  protected readonly market = inject(MarketClient);
  protected readonly rows = computed(() => this.market.states().map(toRow));
  protected readonly statusLabel = computed(() => STATUS_LABELS[this.market.status()]);
}
