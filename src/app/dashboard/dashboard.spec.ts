import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { applyBatch, createStates } from '../market/metrics';
import { FakeWorker } from '../testing/fake-worker';

describe('Dashboard', () => {
  let harness: RouterTestingHarness;
  let page: HTMLElement;
  let worker: FakeWorker;

  beforeEach(async () => {
    FakeWorker.instances = [];
    vi.stubGlobal('Worker', FakeWorker);
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    harness = await RouterTestingHarness.create('/');
    page = harness.fixture.nativeElement;
    worker = FakeWorker.instances[0];
  });

  afterEach(() => vi.unstubAllGlobals());

  const cells = (row: number) =>
    Array.from(page.querySelectorAll(`tbody tr:nth-child(${row}) :is(th, td)`), (cell) =>
      cell.textContent.trim(),
    );
  const button = () => page.querySelector<HTMLButtonElement>('main button')!;

  async function open(link: string) {
    page.querySelector<HTMLAnchorElement>(`nav a[href="${link}"]`)!.click();
    await harness.fixture.whenStable();
  }

  async function enter(index: number, value: string) {
    const input = page.querySelectorAll('input')[index];
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await harness.fixture.whenStable();
  }

  async function submit() {
    button().click();
    await harness.fixture.whenStable();
  }

  it('opens the market page with unavailable values and zero volume', () => {
    expect(page.querySelector('h1')?.textContent).toBe('Live market');
    expect(page.querySelectorAll('tbody tr').length).toBe(5);
    expect(cells(1)).toEqual(['ALFA', 'N/A', 'N/A', '0', 'N/A', 'N/A']);
    expect(button().disabled).toBe(true);
  });

  it('shows the worked example', async () => {
    const states = createStates(5);
    applyBatch(
      states,
      new Int32Array([0, 10000, 10, 10000, 10003, 1, 1, 0, 10200, 30, 10196, 10200, 600, 400]),
    );
    worker.emit({ type: 'ready' });
    worker.emit({ type: 'snapshot', runId: 0, states });
    await harness.fixture.whenStable();

    expect(cells(1)).toEqual(['ALFA', '$102.00', '$0.04', '40', '$101.50', '+0.20']);
    expect(cells(2)).toEqual(['BETA', 'N/A', 'N/A', '0', 'N/A', 'N/A']);
  });

  it('keeps one producer and its paused state when navigating', async () => {
    worker.emit({ type: 'ready' });
    await harness.fixture.whenStable();
    expect(button().textContent.trim()).toBe('Pause');
    await submit();

    await open('/settings');
    await open('/market');

    expect(button().textContent.trim()).toBe('Resume');
    expect(page.querySelector('[role=status]')?.textContent).toContain('Paused');
    expect(FakeWorker.instances.length).toBe(1);
    expect(worker.commands.map(({ type }) => type)).toEqual(['apply', 'pause']);
  });

  it('shows why the producer could not start', async () => {
    worker.emit({ type: 'error', message: 'producer.wasm: HTTP 404' });
    await harness.fixture.whenStable();

    expect(page.querySelector('[role=alert]')?.textContent).toContain('producer.wasm: HTTP 404');
  });

  it('applies settings only on Apply and remembers them after navigation', async () => {
    worker.emit({ type: 'ready' });
    await open('/settings');
    expect(Array.from(page.querySelectorAll('input'), ({ value }) => value)).toEqual([
      '5',
      '100',
      '500',
    ]);

    await enter(0, '3');
    expect(worker.commands.length).toBe(1);

    await submit();
    expect(worker.commands.at(-1)).toEqual({
      type: 'apply',
      runId: 1,
      settings: { instrumentCount: 3, updatesPerBatch: 100, intervalMs: 500 },
    });

    await open('/market');
    expect(page.querySelectorAll('tbody tr').length).toBe(3);
    await open('/settings');
    expect(page.querySelector('input')?.value).toBe('3');
  });

  it.each([
    [0, ['0', '51', '1.5', ''], ['1', '50']],
    [1, ['0', '1001', '1.5', ''], ['1', '1000']],
    [2, ['49', '2001', '50.5', ''], ['50', '2000']],
  ])('validates setting %i', async (index, invalid, valid) => {
    worker.emit({ type: 'ready' });
    await open('/settings');

    for (const value of invalid) {
      await enter(index, value);
      await submit();
      expect(page.querySelector('mat-error')?.textContent, value).toContain('Enter a whole number');
      expect(worker.commands.length, value).toBe(1);
    }

    for (const [i, value] of valid.entries()) {
      await enter(index, value);
      await submit();
      expect(page.querySelector('mat-error'), value).toBeNull();
      expect(worker.commands.length, value).toBe(2 + i);
    }
  });
});
