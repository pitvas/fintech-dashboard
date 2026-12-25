import { InstrumentState } from './metrics';

export interface Settings {
  instrumentCount: number;
  updatesPerBatch: number;
  intervalMs: number;
}

export const DEFAULT_SETTINGS: Settings = {
  instrumentCount: 5,
  updatesPerBatch: 100,
  intervalMs: 500,
};

export type ProducerCommand =
  { type: 'pause' } | { type: 'resume' } | { type: 'apply'; settings: Settings };

export type Command = ProducerCommand | { type: 'ping' } | { type: 'disconnect' };

export interface Snapshot {
  type: 'snapshot';
  runId: number;
  states: InstrumentState[];
}

export interface RunState {
  type: 'state';
  runId: number;
  status: 'running' | 'paused';
  settings: Settings;
  states: InstrumentState[];
}

export type WorkerMessage =
  Snapshot | RunState | { type: 'pong' } | { type: 'error'; message: string };
