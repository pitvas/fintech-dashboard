import { Command, RunState, WorkerMessage } from '../market/messages';

/** Stands in for the browser Worker: records commands and lets a test send messages back. */
export class FakeWorker {
  static instances: FakeWorker[] = [];

  onmessage: ((event: { data: WorkerMessage }) => void) | null = null;
  onerror: ((event: { message?: string }) => void) | null = null;
  readonly commands: Command[] = [];
  terminated = false;

  constructor() {
    FakeWorker.instances.push(this);
  }

  postMessage(command: Command): void {
    this.commands.push(command);
  }

  terminate(): void {
    this.terminated = true;
  }

  emit(data: WorkerMessage): void {
    this.onmessage?.({ data });
  }
}

/** Stands in for the browser SharedWorker. The port plays the role of the worker. */
export class FakeSharedWorker {
  static instances: FakeSharedWorker[] = [];

  onerror: ((event: { message?: string }) => void) | null = null;
  readonly port = Object.assign(new FakeWorker(), {
    closed: false,
    close() {
      this.closed = true;
    },
  });

  constructor() {
    FakeSharedWorker.instances.push(this);
  }
}

export function runState(state: Omit<RunState, 'type'>): RunState {
  return { type: 'state', ...state };
}
