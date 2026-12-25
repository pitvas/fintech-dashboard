import { OnDestroy, Service, signal } from '@angular/core';
import { DEFAULT_SETTINGS, RunState, Settings, WorkerMessage } from '../market/messages';
import { createStates, InstrumentState } from '../market/metrics';
import { connectProducer } from './producer-connection';

export type Status = 'loading' | RunState['status'] | 'error';

/** Mirrors the run that lives in the worker. Other tabs can change it too. */
@Service()
export class MarketClient implements OnDestroy {
  private runId = 0;

  readonly status = signal<Status>('loading');
  readonly error = signal('');
  readonly settings = signal<Settings>(DEFAULT_SETTINGS);
  readonly states = signal<InstrumentState[]>(createStates(DEFAULT_SETTINGS.instrumentCount));

  private readonly connection = connectProducer({
    receive: (message) => this.receive(message),
    fail: (message) => this.fail(message),
    reconnect: () => this.status.set('loading'),
  });

  apply(settings: Settings): void {
    if (this.status() === 'loading' || this.status() === 'error') return;
    this.connection.send({ type: 'apply', settings });
  }

  pause(): void {
    if (this.status() === 'running') this.connection.send({ type: 'pause' });
  }

  resume(): void {
    if (this.status() === 'paused') this.connection.send({ type: 'resume' });
  }

  ngOnDestroy(): void {
    this.connection.close();
  }

  private receive(message: WorkerMessage): void {
    switch (message.type) {
      case 'state':
        this.runId = message.runId;
        this.status.set(message.status);
        this.settings.set(message.settings);
        this.states.set(message.states);
        break;
      case 'snapshot':
        if (message.runId === this.runId) this.states.set(message.states);
        break;
      case 'error':
        this.fail(message.message);
        break;
    }
  }

  private fail(message: string): void {
    this.connection.close();
    this.status.set('error');
    this.error.set(message);
  }
}
