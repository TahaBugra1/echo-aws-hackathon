import { AUDIO_CONFIG, calculateNoiseGate, calculateRms, clampDelta, normalizeIntensity, smoothIntensity } from './audioMath';
import { FeatureShaper, bandLevel, createBandPowers, createRawFrame, measureBands, minimumFloor, normalizeCentroid, silentFeatures } from './features';
import { estimatePitch } from './pitch';
import type { MicStatus } from '../types';

/**
 * Microphone lifecycle and per-frame analysis. Audio stays inside this object:
 * the stream is never connected to an output, nothing is recorded or stored,
 * and every buffer is cleared when the microphone stops.
 */
export class AudioEngine {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private samples = new Float32Array(2048);
  private bins = new Float32Array(1024);
  private readonly pitchScratch = new Float32Array(2048);
  private generation = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private calibrationStart = 0;
  private calibrationSum = 0;
  private calibrationCount = 0;
  private calibrated = false;
  private gate: number = AUDIO_CONFIG.minimumGate;
  private intensity = 0;
  private previousTime = 0;
  private sensitivity = 2.2;
  private readonly bands = createBandPowers();
  private readonly floorSum = { low: 0, mid: 0, high: 0 };
  private readonly floors = { low: 0, mid: 0, high: 0 };
  private readonly raw = createRawFrame();
  private readonly shaper = new FeatureShaper();
  /** Pitch is only estimated while an initial analysis is running. */
  pitchTracking = false;
  readonly features = silentFeatures();

  constructor(private readonly onState: (state: MicStatus) => void) {}

  get live(): boolean { return this.calibrated && this.analyser !== null; }
  get active(): boolean { return this.context !== null; }

  calibrationProgress(now: number): number {
    if (!this.analyser || this.calibrated) return this.calibrated ? 1 : 0;
    return Math.max(0, Math.min(1, (now - this.calibrationStart) / AUDIO_CONFIG.calibrationMs));
  }

  setSensitivity(value: number): void {
    if (Number.isFinite(value)) this.sensitivity = Math.max(0.5, Math.min(5, value));
  }

  recalibrate(): void {
    if (!this.analyser) return;
    this.resetAnalysis();
    this.calibrationStart = performance.now();
    this.previousTime = this.calibrationStart;
    this.onState({ mode: 'calibrating' });
  }

  async start(): Promise<void> {
    this.stop();
    const generation = this.generation;
    this.onState({ mode: 'permission' });
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
      this.fail('Bu tarayıcı mikrofonu desteklemiyor. HTTPS bağlantısını kontrol et veya örnek dönüşümü izle.');
      return;
    }
    try {
      const context = new AudioContext();
      this.context = context;
      // Resume inside the click gesture, before waiting for permission.
      const resume = context.resume().then(() => true, () => false);
      this.timer = setTimeout(() => {
        if (generation === this.generation) this.fail('Mikrofon izni alınamadı. İzni kontrol edip yeniden dene veya örnek dönüşümü izle.');
      }, AUDIO_CONFIG.permissionTimeoutMs);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: {
        echoCancellation: false, noiseSuppression: false, autoGainControl: false,
      } });
      if (generation !== this.generation) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this.stream = stream;
      const resumed = await resume;
      if (generation !== this.generation) return;
      clearTimeout(this.timer);
      if (!resumed || context.state !== 'running') throw new Error('context');
      this.source = context.createMediaStreamSource(stream);
      this.analyser = context.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.3;
      this.source.connect(this.analyser);
      // Deliberately never connected to context.destination.
      stream.getAudioTracks().forEach(track => {
        track.onended = () => this.fail('Mikrofon bağlantısı kesildi. Yeniden başlatabilir veya örnek dönüşümü izleyebilirsin.');
      });
      context.onstatechange = () => {
        if (generation === this.generation && context.state !== 'running') {
          this.fail('Ses bağlantısı duraklatıldı. Mikrofonu yeniden başlat veya örnek dönüşümü izle.');
        }
      };
      this.calibrationStart = performance.now();
      this.previousTime = this.calibrationStart;
      this.onState({ mode: 'calibrating' });
    } catch (error: unknown) {
      if (generation !== this.generation) return;
      const name = error instanceof DOMException ? error.name : '';
      const message = name === 'NotAllowedError' || name === 'SecurityError'
        ? 'Mikrofon izni verilmedi. Tarayıcıdan izin verebilir veya örnek dönüşümü izleyebilirsin.'
        : name === 'NotFoundError' || name === 'DevicesNotFoundError'
          ? 'Mikrofon bulunamadı. Bir mikrofon bağla veya örnek dönüşümü izle.'
          : name === 'NotReadableError'
            ? 'Mikrofon kullanılamıyor. Diğer uygulamaları kontrol et veya örnek dönüşümü izle.'
            : 'Ses bağlantısı başlatılamadı. Yeniden dene veya örnek dönüşümü izle.';
      this.fail(message);
    }
  }

  /** Reads one analysis frame. Returns the smoothed intensity and refreshes `features`. */
  sample(now: number): number {
    if (!this.analyser || !this.context) return 0;
    try {
      this.analyser.getFloatTimeDomainData(this.samples);
      if (!this.samples.every(Number.isFinite)) {
        this.fail('Mikrofondan geçerli ses alınamadı. Yeniden başlat veya örnek dönüşümü izle.');
        return 0;
      }
      const rms = calculateRms(this.samples);
      const dt = clampDelta((now - this.previousTime) / 1000);
      this.previousTime = now;
      this.analyser.getFloatFrequencyData(this.bins);
      measureBands(this.bins, this.context.sampleRate, this.analyser.fftSize, this.bands);
      if (!this.calibrated) {
        this.calibrationSum += rms;
        this.calibrationCount++;
        this.floorSum.low += this.bands.low;
        this.floorSum.mid += this.bands.mid;
        this.floorSum.high += this.bands.high;
        if (now - this.calibrationStart >= AUDIO_CONFIG.calibrationMs) {
          if (this.calibrationCount < AUDIO_CONFIG.minimumCalibrationFrames) {
            this.fail('Ortam ölçümü tamamlanamadı. Sekmeyi açık tutarak yeniden dene.');
            return 0;
          }
          const count = this.calibrationCount;
          this.gate = calculateNoiseGate(this.calibrationSum / count);
          this.floors.low = Math.max(minimumFloor(this.bands.lowBins), this.floorSum.low / count);
          this.floors.mid = Math.max(minimumFloor(this.bands.midBins), this.floorSum.mid / count);
          this.floors.high = Math.max(minimumFloor(this.bands.highBins), this.floorSum.high / count);
          this.calibrated = true;
          this.onState({ mode: 'live' });
        }
        return 0;
      }
      this.intensity = smoothIntensity(this.intensity, normalizeIntensity(rms, this.gate, this.sensitivity), dt);
      this.raw.level = this.intensity;
      this.raw.low = bandLevel(this.bands.low, this.floors.low, this.sensitivity);
      this.raw.mid = bandLevel(this.bands.mid, this.floors.mid, this.sensitivity);
      this.raw.high = bandLevel(this.bands.high, this.floors.high, this.sensitivity);
      this.raw.centroid = normalizeCentroid(this.bands.centroidHz);
      this.raw.pitch = this.pitchTracking && this.intensity > 0.05
        ? estimatePitch(this.samples, this.context.sampleRate, this.pitchScratch) : 0;
      this.shaper.step(this.raw, dt, this.features);
      return this.intensity;
    } catch {
      this.fail('Ses okunamadı. Mikrofonu yeniden başlat veya örnek dönüşümü izle.');
      return 0;
    }
  }

  /** Copies a decimated view of the current analyser frame for the on-screen waveform. */
  fillWaveform(out: Float32Array): void {
    const step = this.samples.length / out.length;
    for (let i = 0; i < out.length; i++) out[i] = this.samples[Math.floor(i * step)] || 0;
  }

  private resetAnalysis(): void {
    this.calibrationSum = 0;
    this.calibrationCount = 0;
    this.calibrated = false;
    this.floorSum.low = this.floorSum.mid = this.floorSum.high = 0;
    this.intensity = 0;
    this.shaper.reset(this.features);
  }

  private fail(message: string): void {
    this.stop();
    this.onState({ mode: 'error', message });
  }

  stop(): void {
    this.generation++;
    clearTimeout(this.timer);
    if (this.context) this.context.onstatechange = null;
    this.stream?.getTracks().forEach(track => { track.onended = null; track.stop(); });
    this.source?.disconnect();
    this.analyser?.disconnect();
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {});
    this.context = null;
    this.stream = null;
    this.source = null;
    this.analyser = null;
    this.samples.fill(0);
    this.bins.fill(-Infinity);
    this.pitchScratch.fill(0);
    this.resetAnalysis();
  }
}
