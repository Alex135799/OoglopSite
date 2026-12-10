export class Metronome {
  private context: AudioContext | null = null;
  private timer: number | null = null;
  private bpm = 90;

  start(context: AudioContext, bpm: number): void {
    this.stop();
    this.context = context;
    this.bpm = Math.max(30, Math.min(240, bpm));
    this.click();
    this.timer = window.setInterval(() => this.click(), (60_000 / this.bpm));
  }

  setBpm(bpm: number): void {
    const next = Math.max(30, Math.min(240, bpm));
    if (next === this.bpm) {
      return;
    }
    this.bpm = next;
    if (this.timer !== null && this.context) {
      this.start(this.context, next);
    }
  }

  stop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.context = null;
  }

  private click(): void {
    const context = this.context;
    if (!context) {
      return;
    }
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.2, context.currentTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.06);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.07);
  }
}
