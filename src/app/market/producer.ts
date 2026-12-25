import { DEFAULT_SETTINGS, ProducerCommand, RunState, Settings, Snapshot } from './messages';
import { applyBatch, createStates, InstrumentState } from './metrics';

export interface ProducerExports {
  memory: Pick<WebAssembly.Memory, 'buffer'>;
  init: (startPrice: number, instruments: number, seed: number) => void;
  generateBatch: (count: number) => void;
  batchAddress: () => number;
}

export class Producer {
  private settings = DEFAULT_SETTINGS;
  private states: InstrumentState[] = [];
  private status: RunState['status'] = 'paused';
  private runId = 0;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly wasm: ProducerExports,
    private readonly publish: (message: Snapshot | RunState) => void,
  ) {}

  handle(command: ProducerCommand): void {
    switch (command.type) {
      case 'pause':
        if (this.status === 'paused') return;
        clearInterval(this.timer);
        this.status = 'paused';
        break;
      case 'resume':
        if (this.status === 'running') return;
        this.run();
        break;
      case 'apply':
        this.apply(command.settings);
        break;
    }
    this.publish(this.current());
  }

  current(): RunState {
    const { runId, status, settings, states } = this;
    return { type: 'state', runId, status, settings, states };
  }

  private apply(settings: Settings): void {
    this.runId++;
    this.settings = settings;
    this.wasm.init(10000, settings.instrumentCount, Date.now());
    this.states = createStates(settings.instrumentCount);
    this.run();
  }

  private run(): void {
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), this.settings.intervalMs);
    this.status = 'running';
  }

  private tick(): void {
    const { memory, generateBatch, batchAddress } = this.wasm;
    const count = this.settings.updatesPerBatch;
    generateBatch(count);
    applyBatch(this.states, new Int32Array(memory.buffer, batchAddress(), count * 7));
    this.publish({ type: 'snapshot', runId: this.runId, states: this.states });
  }
}
