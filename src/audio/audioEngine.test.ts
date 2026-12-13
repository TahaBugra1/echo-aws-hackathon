import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from './audioEngine';
import type { MicStatus } from '../types';

let amplitude = 0.01;
let stopped = false;
let invalid = false;
const disconnect = vi.fn();
const connect = vi.fn();
const close = vi.fn(async () => {});
const track = { stop: vi.fn(() => { stopped = true; }), onended: null as (() => void) | null };
const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
class FakeContext {
  state = 'running';
  sampleRate = 48000;
  onstatechange: (() => void) | null = null;
  resume = async () => {};
  close = close;
  createMediaStreamSource = () => ({ connect, disconnect });
  createAnalyser = () => ({
    fftSize: 2048, smoothingTimeConstant: 0, disconnect,
    getFloatFrequencyData: (bins: Float32Array) => bins.fill(-Infinity),
    getFloatTimeDomainData: (samples: Float32Array) => samples.fill(invalid ? NaN : amplitude),
  });
}

describe('mikrofon yaşam döngüsü (benzetilmiş tarayıcı)', () => {
  let engine: AudioEngine;
  let states: MicStatus[];
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    amplitude = 0.01; stopped = false; invalid = false; states = [];
    vi.stubGlobal('window', { AudioContext: FakeContext });
    vi.stubGlobal('AudioContext', FakeContext);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => stream) } });
    engine = new AudioEngine(state => states.push(state));
  });
  afterEach(() => { engine.stop(); vi.useRealTimers(); vi.unstubAllGlobals(); });
  it('yeniden ölçüm yeni izin istemeden ve akışı kapatmadan ortamı ölçer', async () => {
    await engine.start();
    let start = performance.now();
    for (let i = 0; i <= 100; i++) engine.sample(start + i * 16);
    engine.setSensitivity(3);
    engine.recalibrate();
    expect(states.at(-1)?.mode).toBe('calibrating');
    start = performance.now();
    amplitude = .03;
    for (let i = 0; i <= 100; i++) expect(engine.sample(start + i * 16)).toBe(0);
    expect(states.at(-1)?.mode).toBe('live');
    expect(stopped).toBe(false);
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
  });
  it('kalibrasyon, gürültü kapısı, canlı tepki ve güvenli temizliği uygular', async () => {
    await engine.start();
    const start = performance.now();
    for (let i = 0; i <= 100; i++) expect(engine.sample(start + i * 16)).toBe(0);
    expect(states.map(s => s.mode)).toEqual(['permission', 'calibrating', 'live']);
    amplitude = 0.25;
    expect(engine.sample(start + 1700)).toBeGreaterThan(0.5);
    amplitude = 0.01;
    let final = 1;
    for (let i = 0; i < 200; i++) final = engine.sample(start + 1716 + i * 16);
    expect(final).toBeLessThan(0.001);
    engine.stop();
    expect(stopped).toBe(true);
    expect(disconnect).toHaveBeenCalledTimes(2);
    expect(close).toHaveBeenCalled();
    expect(connect).toHaveBeenCalledTimes(1);
    expect(engine.sample(start + 5000)).toBe(0);
  });
  it('izin reddini hata durumuna dönüştürür', async () => {
    vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValue(new DOMException('Denied', 'NotAllowedError'));
    await engine.start();
    expect(states.at(-1)?.mode).toBe('error');
    expect(states.at(-1)?.message).toContain('izni verilmedi');
    expect(close).toHaveBeenCalled();
  });
  it('eksik mikrofonu açıklar', async () => {
    vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValue(new DOMException('Missing', 'NotFoundError'));
    await engine.start();
    expect(states.at(-1)?.message).toContain('bulunamadı');
  });
  it('geç sonuçlanan izin isteğinin akışını durdurur', async () => {
    let resolveStream: (value: MediaStream) => void = () => {};
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(() => new Promise(resolve => { resolveStream = resolve; }));
    const starting = engine.start();
    engine.stop();
    resolveStream(stream as unknown as MediaStream);
    await starting;
    expect(stopped).toBe(true);
    expect(states.some(s => s.mode === 'calibrating')).toBe(false);
  });
  it('cevapsız izin isteğinde kalıcı yükleme durumunu engeller', async () => {
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(() => new Promise(() => {}));
    void engine.start();
    await vi.advanceTimersByTimeAsync(20001);
    expect(states.at(-1)?.mode).toBe('error');
    expect(close).toHaveBeenCalled();
  });
  it('geçersiz örneklerde ve yetersiz kalibrasyonda güvenle durur', async () => {
    await engine.start();
    invalid = true;
    expect(engine.sample(performance.now() + 16)).toBe(0);
    expect(states.at(-1)?.mode).toBe('error');
    expect(stopped).toBe(true);
    invalid = false;
    await engine.start();
    engine.sample(performance.now() + 1600);
    expect(states.at(-1)?.message).toContain('ölçümü');
  });
  it('desteklenmeyen tarayıcıda demoyu önerir', async () => {
    vi.stubGlobal('navigator', {});
    await engine.start();
    expect(states.at(-1)?.message).toContain('örnek dönüşümü');
  });
});
