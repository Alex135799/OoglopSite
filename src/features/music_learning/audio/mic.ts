import type { PitchSample } from '../domain/types';
import { PitchTracker } from './pitch';

export interface MicInput {
  deviceId: string;
  label: string;
}

export type PitchListener = (sample: PitchSample | null, rms: number) => void;

export class MicPitchSource {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private buffer: Float32Array<ArrayBuffer> | null = null;
  private frameId = 0;
  private readonly tracker = new PitchTracker({ frameSize: 4096 });
  private readonly listeners = new Set<PitchListener>();
  private running = false;

  subscribe(listener: PitchListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async listInputs(): Promise<MicInput[]> {
    if (!navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((device) => device.kind === 'audioinput')
      .map((device, index) => ({
        deviceId: device.deviceId,
        label: device.label || `Microphone ${index + 1}`,
      }));
  }

  async start(deviceId?: string): Promise<void> {
    if (this.running) {
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('This browser does not expose microphone input.');
    }

    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
    };
    if (deviceId) {
      audioConstraints.deviceId = { exact: deviceId };
    }

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
    const AudioContextCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) {
      throw new Error('Web Audio is not available in this browser.');
    }
    this.context = new AudioContextCtor({ latencyHint: 'interactive' });
    const source = this.context.createMediaStreamSource(this.stream);
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 4096;
    this.analyser.smoothingTimeConstant = 0;
    source.connect(this.analyser);
    this.buffer = new Float32Array(this.analyser.fftSize) as Float32Array<ArrayBuffer>;
    this.running = true;
    this.frameId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      this.frameId = 0;
    }
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.analyser?.disconnect();
    this.analyser = null;
    this.buffer = null;
    if (this.context) {
      void this.context.close();
      this.context = null;
    }
  }

  private readonly tick = () => {
    if (!this.running || !this.analyser || !this.buffer || !this.context) {
      return;
    }
    this.analyser.getFloatTimeDomainData(this.buffer);
    const sample = this.tracker.detect(this.buffer, this.context.sampleRate, performance.now());
    const rms = sample?.rms ?? 0;
    for (const listener of this.listeners) {
      listener(sample, rms);
    }
    this.frameId = requestAnimationFrame(this.tick);
  };
}
