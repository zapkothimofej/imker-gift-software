// Bundle 100 ms of mono PCM per message instead of waking the UI for every render quantum.
class ScribePCM extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Int16Array(Math.round(sampleRate / 10));
    this.used = 0;
    this.port.onmessage = () => {
      this.port.postMessage(this.samples.slice(0, this.used).buffer);
      this.port.postMessage("end");
    };
  }
  process(inputs) {
    const channel = inputs[0][0];
    if (!channel) return true;
    for (const sample of channel) {
      this.samples[this.used++] = Math.round(Math.max(-1, Math.min(1, sample)) * 32767);
      if (this.used === this.samples.length) {
        this.port.postMessage(this.samples.slice().buffer);
        this.used = 0;
      }
    }
    return true;
  }
}
registerProcessor("scribe-pcm", ScribePCM);
