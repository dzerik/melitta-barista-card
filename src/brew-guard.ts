/** One outstanding start across all drink controls in this card. */
export class BrewGuard {
  private pending = false;

  get busy(): boolean {
    return this.pending;
  }

  async run(send: () => Promise<unknown>): Promise<void> {
    if (this.pending) return;
    this.pending = true;
    try {
      await send();
    } finally {
      this.pending = false;
    }
  }
}
