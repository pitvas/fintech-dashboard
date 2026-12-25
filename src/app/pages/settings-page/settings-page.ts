import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  form,
  FormField,
  max,
  min,
  required,
  SchemaPath,
  submit,
  validate,
} from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MarketClient } from '../../services/market-client';

function integerInRange(path: SchemaPath<number>, minimum: number, maximum: number): void {
  const message = `Enter a whole number from ${minimum} to ${maximum.toLocaleString('en-US')}`;
  required(path, { message });
  min(path, minimum, { message });
  max(path, maximum, { message });
  validate(path, ({ value }) =>
    Number.isInteger(value()) ? undefined : { kind: 'integer', message },
  );
}

@Component({
  imports: [FormField, MatButton, MatError, MatFormField, MatHint, MatInput, MatLabel],
  selector: 'app-settings-page',
  styleUrl: './settings-page.scss',
  templateUrl: './settings-page.html',
})
export class SettingsPage {
  protected readonly market = inject(MarketClient);

  // A copy of the applied settings: editing it does not affect the producer.
  protected readonly draft = signal({ ...this.market.settings() });
  protected readonly settingsForm = form(this.draft, (path) => {
    integerInRange(path.instrumentCount, 1, 50);
    integerInRange(path.updatesPerBatch, 1, 1000);
    integerInRange(path.intervalMs, 50, 2000);
  });

  protected readonly updatesPerSecond = computed(() => {
    const { updatesPerBatch, intervalMs } = this.draft();
    return Math.round((updatesPerBatch * 1000) / intervalMs).toLocaleString('en-US');
  });

  private readonly applied = signal(false);
  protected readonly showApplied = computed(() => this.applied() && !this.settingsForm().dirty());

  constructor() {
    // Settings applied in another tab replace the draft, unless the user is editing it.
    effect(() => {
      const settings = this.market.settings();
      if (!untracked(() => this.settingsForm().dirty())) this.draft.set({ ...settings });
    });
  }

  protected apply(event: Event): void {
    event.preventDefault();
    submit(this.settingsForm, async () => {
      this.market.apply({ ...this.draft() });
      this.settingsForm().reset();
      this.applied.set(true);
    });
  }
}
