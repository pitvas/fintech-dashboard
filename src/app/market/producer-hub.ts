import { Command, DEFAULT_SETTINGS, ProducerCommand, WorkerMessage } from './messages';
import { Producer, ProducerExports } from './producer';

export interface Client {
  postMessage(message: WorkerMessage): void;
}

/** Connects any number of tabs to one producer. */
export class ProducerHub {
  private readonly clients = new Set<Client>();
  private readonly pending: ProducerCommand[] = [];
  private producer: Producer | undefined;

  connect(client: Client): void {
    this.clients.add(client);
    if (this.producer) client.postMessage(this.producer.current());
  }

  start(wasm: ProducerExports): void {
    this.producer = new Producer(wasm, (message) => this.broadcast(message));
    this.producer.handle({ type: 'apply', settings: DEFAULT_SETTINGS });
    // Commands that arrived while the Wasm module was loading.
    for (const command of this.pending.splice(0)) this.producer.handle(command);
  }

  handle(client: Client, command: Command): void {
    if (command.type === 'disconnect') this.clients.delete(client);
    else if (this.producer) this.producer.handle(command);
    else this.pending.push(command);
  }

  fail(message: string): void {
    this.broadcast({ type: 'error', message });
  }

  private broadcast(message: WorkerMessage): void {
    for (const client of this.clients) client.postMessage(message);
  }
}
