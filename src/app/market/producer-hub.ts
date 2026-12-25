import { Command, DEFAULT_SETTINGS, ProducerCommand, WorkerMessage } from './messages';
import { Producer, ProducerExports } from './producer';

export interface Client {
  postMessage(message: WorkerMessage): void;
}

/** Browsers may run the timers of a background tab only once a minute, so this allows for a few. */
export const CLIENT_TIMEOUT_MS = 180_000;

/** Connects any number of tabs to one producer. */
export class ProducerHub {
  /** Tabs with the time of their last ping. A tab that never pings does not expire. */
  private readonly clients = new Map<Client, number>();
  private readonly pending: ProducerCommand[] = [];
  private producer: Producer | undefined;

  connect(client: Client): void {
    this.clients.set(client, Infinity);
    if (this.producer) client.postMessage(this.producer.current());
  }

  start(wasm: ProducerExports): void {
    this.producer = new Producer(wasm, (message) => this.broadcast(message));
    this.producer.handle({ type: 'apply', settings: DEFAULT_SETTINGS });
    // Commands that arrived while the Wasm module was loading.
    for (const command of this.pending.splice(0)) this.producer.handle(command);
  }

  handle(client: Client, command: Command): void {
    if (command.type === 'disconnect') {
      this.clients.delete(client);
      return;
    }
    // A tab that was frozen for too long has been removed and is back now.
    if (!this.clients.has(client)) this.connect(client);

    if (command.type === 'ping') {
      this.clients.set(client, Date.now());
      client.postMessage({ type: 'pong' });
    } else if (this.producer) this.producer.handle(command);
    else this.pending.push(command);
  }

  fail(message: string): void {
    this.broadcast({ type: 'error', message });
  }

  private broadcast(message: WorkerMessage): void {
    const oldest = Date.now() - CLIENT_TIMEOUT_MS;
    for (const [client, lastPing] of this.clients) {
      if (lastPing < oldest) this.clients.delete(client);
      else client.postMessage(message);
    }
  }
}
