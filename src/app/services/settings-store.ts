import { inject, Service, signal } from '@angular/core';
import { Settings } from '../market/messages';
import { MarketClient } from './market-client';

export const DEFAULT_SETTINGS: Settings = {
  instrumentCount: 5,
  updatesPerBatch: 100,
  intervalMs: 500,
};

/** Remembers the settings of the current run, so the form can show them after navigation. */
@Service()
export class SettingsStore {
  private readonly market = inject(MarketClient);
  private readonly current = signal(DEFAULT_SETTINGS);

  readonly settings = this.current.asReadonly();

  apply(settings: Settings): void {
    this.current.set(settings);
    this.market.apply(settings);
  }
}
