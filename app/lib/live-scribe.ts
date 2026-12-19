import { voiceLevel } from "./voice-level";

type Callbacks = {
  onText: (text: string) => void;
  onStatus: (status: "live" | "fallback") => void;
};

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x4000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// Capture immediately, including speech while the one-use token is in flight.
// MediaRecorder holds a separate local copy for the existing batch route.
export function liveScribe(
  stream: MediaStream,
  { onText, onStatus }: Callbacks,
  language: "ru" | "de" = "ru"
) {
  const abort = new AbortController();
  let context: AudioContext | undefined;
  let meter: AnalyserNode | undefined;
  const samples = new Float32Array(2048);
  let node: AudioWorkletNode | undefined;
  let socket: WebSocket | undefined;
  const queue: ArrayBuffer[] = [];
  let connected = false;
  let stopping = false;
  let flushed = false;
  let settled = false;
  let confirmed = "";
  let partial = "";
  let firstChunk = true;
  let displayed = "";
  let previewTimer: ReturnType<typeof setTimeout> | undefined;

  function publish(candidate: string) {
    if (!candidate || candidate === displayed || candidate.length < displayed.length) return;
    displayed = candidate;
    onText([confirmed, displayed].filter(Boolean).join(" "));
  }

  function showPartial(value: string) {
    // Only show whole words shared by two consecutive hypotheses. A pause
    // may produce no further messages, so release the last words after it.
    const next = value.trim().replace(/\S+-$/, "").trimEnd();
    if (!next) return;
    const previous = partial.split(/\s+/);
    const words = next.split(/\s+/);
    let common = 0;
    while (common < words.length && words[common] === previous[common]) common++;
    partial = next;
    clearTimeout(previewTimer);
    publish(words.slice(0, common).join(" "));
    if (displayed !== next && next.length > 1) {
      previewTimer = setTimeout(() => publish(next), 600);
    }
  }

  let resolve: (text: string) => void;
  const result = new Promise<string>((done) => {
    resolve = done;
  });
  let timeout = setTimeout(fail, 8500);

  function releaseAudio() {
    if (node) {
      node.port.onmessage = null;
      node.disconnect();
      node = undefined;
    }
    // Batch transcription still records after a live connection failure.
    if (meter && !stopping) return;
    meter?.disconnect();
    meter = undefined;
    void context?.close().catch(() => undefined);
    context = undefined;
  }

  function finish(text: string) {
    if (settled) return;
    settled = true;
    clearTimeout(previewTimer);
    clearTimeout(timeout);
    abort.abort();
    releaseAudio();
    if (socket) {
      socket.onclose = socket.onmessage = socket.onerror = null;
      socket.close();
    }
    queue.length = 0;
    resolve(text);
  }

  function fail() {
    if (settled) return;
    finish("");
    onStatus("fallback");
  }

  function send(buffer: ArrayBuffer, commit = false) {
    if (!socket || socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 512000) {
      fail();
      return;
    }
    socket.send(
      JSON.stringify({
        message_type: "input_audio_chunk",
        audio_base_64: bufferToBase64(buffer),
        sample_rate: rate,
        previous_text: firstChunk
          ? language === "de"
            ? "Durchsicht am Bienenstand."
            : "Осмотр улья на пасеке."
          : undefined,
        commit
      })
    );
    firstChunk = false;
  }

  let rate = 16000;
  function flush() {
    if (!connected || !flushed || settled) return;
    // A final silent frame commits the residual samples, even at an exact frame boundary.
    send(new ArrayBuffer(Math.round(rate / 10) * 2), true);
  }

  async function connect() {
    context = new AudioContext();
    rate = context.sampleRate;
    if (![8000, 16000, 22050, 24000, 44100, 48000].includes(rate)) return fail();
    const tokenRequest = fetch("/api/scribe-token", {
      method: "POST",
      headers: { "x-imker-dictation": "live" },
      signal: abort.signal
    }).catch(() => null);
    const source = context.createMediaStreamSource(stream);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      try {
        meter = context.createAnalyser();
        source.connect(meter);
        meter.fftSize = samples.length;
      } catch {
        meter = undefined;
      }
    }
    await Promise.all([context.resume(), context.audioWorklet.addModule("/scribe-pcm.js")]);
    if (settled) return;
    if (stopping || context.state !== "running") return fail();
    node = new AudioWorkletNode(context, "scribe-pcm", { channelCount: 1, channelCountMode: "explicit" });
    node.onprocessorerror = fail;
    node.port.onmessage = ({ data }) => {
      if (settled || flushed) return;
      if (data === "end") {
        flushed = true;
        releaseAudio();
        flush();
      } else if (data.byteLength) {
        if (connected) send(data);
        else queue.push(data);
      }
    };
    source.connect(node).connect(context.destination);
    const response = await tokenRequest;
    if (!response?.ok) return fail();
    const { token } = await response.json();
    if (settled) return;
    if (!token) return fail();
    const query = new URLSearchParams({
      token,
      model_id: "scribe_v3_live",
      language_code: language,
      audio_format: "pcm_" + rate,
      commit_strategy: "manual"
    });
    socket = new WebSocket("wss://api.elevenlabs.io/v1/speech-to-text/realtime?" + query);
    socket.onerror = socket.onclose = fail;
    socket.onmessage = (event) => {
      if (settled) return;
      try {
        const { message_type: type, text, config } = JSON.parse(event.data);
        if (type === "session_started") {
          if (config?.model_id && config.model_id !== "scribe_v3_live") return fail();
          connected = true;
          if (!stopping) clearTimeout(timeout);
          onStatus("live");
          for (const chunk of queue.splice(0)) send(chunk);
          flush();
        } else if (type === "partial_transcript") {
          showPartial(text);
        } else if (type === "committed_transcript") {
          if (!text.trim()) {
            if (flushed) fail();
            return;
          }
          clearTimeout(previewTimer);
          displayed = "";
          confirmed = [confirmed, text.trim()].filter(Boolean).join(" ");
          partial = "";
          onText(confirmed);
          if (flushed) finish(confirmed);
        } else if (type.includes("error") || type === "quota_exceeded" || type === "rate_limited") {
          fail();
        }
      } catch {
        fail();
      }
    };
  }
  void connect().catch(fail);

  return {
    hasMeter: () => Boolean(meter),
    level() {
      if (!meter) return 0;
      meter.getFloatTimeDomainData(samples);
      let energy = 0;
      for (const sample of samples) energy += sample * sample;
      return voiceLevel(10 * Math.log10(energy / samples.length));
    },
    stop() {
      if (settled && meter) {
        stopping = true;
        releaseAudio();
      }
      if (!settled && !stopping) {
        stopping = true;
        clearTimeout(timeout);
        timeout = setTimeout(fail, 6000);
        if (node) node.port.postMessage("flush");
        else fail();
      }
      return result;
    },
    cancel() {
      stopping = true;
      if (settled) releaseAudio();
      else finish("");
    },
    preview: () => [confirmed, partial].filter(Boolean).join(" ")
  };
}
