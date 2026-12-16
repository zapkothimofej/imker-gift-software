// Treat room noise below -50 dB as silence and leave headroom for loud speech.
export function voiceLevel(db = -Infinity) {
  return Math.min(1, Math.max(0, (db + 50) / 38));
}

// A new sample starts in the middle and travels towards both edges.
export function waveFrame(history: number[], level: number) {
  history.pop();
  history.unshift(level);
  const center = history.length - 1;
  return Array.from({ length: center * 2 + 1 }, (_, index) => {
    const distance = Math.abs(index - center);
    const amplitude = history[distance];
    return amplitude * amplitude * (1 - 0.85 * (distance / center) ** 2);
  });
}
