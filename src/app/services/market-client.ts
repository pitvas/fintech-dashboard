import { OnDestroy, Service, signal } from '@angular/core';
import { Command, Settings, WorkerMessage } from '../market/messages';
import { createStates, InstrumentState } from '../market/metrics';

export type Status = 'loading' | 'running' | 'paused' | 'error';

@Service()
export class MarketClient implements OnDestroy {
  private runId = 0;
  private settings: Settings = { instrumentCount: 5, updatesPerBatch: 100, intervalMs: 500 };

  readonly status = signal<Status>('loading');
  readonly error = signal('');
  readonly states = signal<InstrumentState[]>(createStates(this.settings.instrumentCount));

  private readonly worker = new Worker(new URL('../market/market.worker.ts', import.meta.url));

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => this.receive(data);
    this.worker.onerror = ({ message }) => {
      this.worker.terminate();
      this.status.set('error');
      this.error.set(message || 'the worker script could not be loaded');
    };
  }

  apply(settings: Settings): void {
    this.runId++;
    this.settings = settings;
    this.states.set(createStates(settings.instrumentCount));
    this.sendApply();
  }

  pause(): void {
    if (this.status() !== 'running') return;
    this.status.set('paused');
    this.send({ type: 'pause' });
  }

  resume(): void {
    if (this.status() !== 'paused') return;
    this.status.set('running');
    this.send({ type: 'resume' });
  }

  ngOnDestroy(): void {
    this.worker.terminate();
  }

  private receive(message: WorkerMessage): void {
    switch (message.type) {
      case 'ready':
        this.status.set('running');
        this.sendApply();
        break;
      case 'error':
        this.worker.terminate();
        this.status.set('error');
        this.error.set(message.message);
        break;
      case 'snapshot':
        if (message.runId === this.runId) this.states.set(message.states);
        break;
    }
  }

  private sendApply(): void {
    if (this.status() === 'loading' || this.status() === 'error') return;
    this.status.set('running');
    this.send({ type: 'apply', runId: this.runId, settings: this.settings });
  }

  private send(command: Command): void {
    this.worker.postMessage(command);
  }
}
