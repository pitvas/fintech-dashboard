import { Command, WorkerMessage } from '../market/messages';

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
