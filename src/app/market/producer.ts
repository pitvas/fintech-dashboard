import { Command, Settings, Snapshot } from './messages';
import { applyBatch, createStates, InstrumentState } from './metrics';

export interface ProducerExports {
  memory: Pick<WebAssembly.Memory, 'buffer'>;
  init: (startPrice: number, instruments: number, seed: number) => void;
  generateBatch: (count: number) => void;
  batchAddress: () => number;
}

export class Producer {
  private settings!: Settings;
  private states: InstrumentState[] = [];
  private runId = 0;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly wasm: ProducerExports,
    private readonly publish: (snapshot: Snapshot) => void,
  ) {}

  handle(command: Command): void {
    switch (command.type) {
      case 'pause':
        clearInterval(this.timer);
        break;
      case 'resume':
        this.resume();
        break;
      case 'apply':
        this.apply(command.runId, command.settings);
        break;
    }
  }

  private apply(runId: number, settings: Settings): void {
    this.runId = runId;
    this.settings = settings;
    this.wasm.init(10000, settings.instrumentCount, Date.now());
    this.states = createStates(settings.instrumentCount);
    this.resume();
  }

  private resume(): void {
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), this.settings.intervalMs);
  }

  private tick(): void {
    const { memory, generateBatch, batchAddress } = this.wasm;
    const count = this.settings.updatesPerBatch;
    generateBatch(count);
    applyBatch(this.states, new Int32Array(memory.buffer, batchAddress(), count * 7));
    this.publish({ type: 'snapshot', runId: this.runId, states: this.states });
  }
}
