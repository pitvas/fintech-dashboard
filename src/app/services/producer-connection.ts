import { Command, WorkerMessage } from '../market/messages';

export interface ProducerConnection {
  send(command: Command): void;
  close(): void;
}

export interface ProducerEvents {
  receive: (message: WorkerMessage) => void;
  fail: (message: string) => void;
  /** The shared producer stopped answering. A new run state follows once a producer is found. */
  reconnect: () => void;
}

/**
 * How often a tab checks that the shared producer still answers. Nothing else reports that the
 * worker is gone, for example after a crash of the tab that hosted it.
 */
export const PING_INTERVAL_MS = 2000;

const errorMessage = (event: Event) =>
  (event as ErrorEvent).message || 'the worker script could not be loaded';

function openDedicated({ receive, fail }: ProducerEvents): ProducerConnection {
  const worker = new Worker(new URL('../market/market.worker.ts', import.meta.url));
  worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => receive(data);
  worker.onerror = (event) => fail(errorMessage(event));
  return {
    send: (command) => worker.postMessage(command),
    close: () => worker.terminate(),
  };
}

function openShared(
  { receive, fail }: ProducerEvents,
  unavailable: () => void,
  lost: () => void,
): ProducerConnection {
  const worker = new SharedWorker(new URL('../market/market.worker.ts', import.meta.url));
  const { port } = worker;
  let everAnswered = false;
  let answered = false;

  const send = (command: Command) => port.postMessage(command);
  const timer = setInterval(() => {
    if (!answered) return lost();
    answered = false;
    send({ type: 'ping' });
  }, PING_INTERVAL_MS);

  port.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
    everAnswered = answered = true;
    receive(data);
  };
  worker.onerror = (event) => {
    if (everAnswered) fail(errorMessage(event));
    else unavailable();
  };
  send({ type: 'ping' });

  return {
    send,
    close: () => {
      clearInterval(timer);
      worker.onerror = null;
      port.onmessage = null;
      send({ type: 'disconnect' });
      port.close();
    },
  };
}

/** Joins the producer shared by all tabs, or starts one for this tab if it cannot be shared. */
export function connectProducer(events: ProducerEvents): ProducerConnection {
  let connection = open();

  function open(): ProducerConnection {
    if (typeof SharedWorker === 'undefined') return openDedicated(events);
    try {
      return openShared(events, useDedicated, reconnect);
    } catch {
      // The browser has SharedWorker but blocks it, for example together with cookies.
      return openDedicated(events);
    }
  }

  function useDedicated(): void {
    connection.close();
    connection = openDedicated(events);
  }

  function reconnect(): void {
    connection.close();
    events.reconnect();
    connection = open();
  }

  // The page may be closed or kept in the back/forward cache. Only a cached one comes back.
  const leave = () => connection.close();
  const comeBack = ({ persisted }: PageTransitionEvent) => {
    if (persisted) reconnect();
  };
  addEventListener('pagehide', leave);
  addEventListener('pageshow', comeBack);

  return {
    send: (command) => connection.send(command),
    close: () => {
      removeEventListener('pagehide', leave);
      removeEventListener('pageshow', comeBack);
      connection.close();
    },
  };
}
