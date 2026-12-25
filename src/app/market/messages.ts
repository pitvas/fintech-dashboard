import { InstrumentState } from './metrics';

export interface Settings {
  instrumentCount: number;
  updatesPerBatch: number;
  intervalMs: number;
}

export type Command =
  { type: 'pause' } | { type: 'resume' } | { type: 'apply'; runId: number; settings: Settings };

export interface Snapshot {
  type: 'snapshot';
  runId: number;
  states: InstrumentState[];
}

export type WorkerMessage = Snapshot | { type: 'ready' } | { type: 'error'; message: string };
