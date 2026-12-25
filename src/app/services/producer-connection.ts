import { Command, WorkerMessage } from '../market/messages';

export interface ProducerConnection {
  send(command: Command): void;
  close(): void;
}

/** Joins the producer shared by all tabs, or starts one for this tab without SharedWorker support. */
export function connectProducer(
  receive: (message: WorkerMessage) => void,
  fail: (message: string) => void,
): ProducerConnection {
  const onmessage = ({ data }: MessageEvent<WorkerMessage>) => receive(data);
  const onerror = (event: Event) =>
    fail((event as ErrorEvent).message || 'the worker script could not be loaded');

  if (typeof SharedWorker === 'undefined') {
    const worker = new Worker(new URL('../market/market.worker.ts', import.meta.url));
    worker.onmessage = onmessage;
    worker.onerror = onerror;
    return {
      send: (command) => worker.postMessage(command),
      close: () => worker.terminate(),
    };
  }

  const worker = new SharedWorker(new URL('../market/market.worker.ts', import.meta.url));
  const { port } = worker;
  worker.onerror = onerror;
  port.onmessage = onmessage;

  const send = (command: Command) => port.postMessage(command);
  const close = () => {
    removeEventListener('pagehide', leave);
    send({ type: 'disconnect' });
    port.close();
  };
  // A page kept in the back/forward cache can come back, so it stays connected.
  const leave = (event: PageTransitionEvent) => {
    if (!event.persisted) close();
  };
  addEventListener('pagehide', leave);
  return { send, close };
}
