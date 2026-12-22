// Local playback only. Do not mix the tone into the microphone stream.
export function ringback() {
  let ctx, delay, repeat, sample, source, finished = false, started = false;
  try {
    ctx = new AudioContext();
    ctx.resume().catch(() => {});
  } catch {
    return { start() {}, listen() {}, stop() {} };
  }
  function stop() {
    if (finished) return;
    finished = true;
    clearTimeout(delay);
    clearInterval(repeat);
    clearInterval(sample);
    source?.disconnect();
    ctx.close().catch(() => {});
  }
  function pulse() {
    if (finished || ctx.state !== "running") return;
    const tone = ctx.createOscillator();
    const volume = ctx.createGain();
    const now = ctx.currentTime;
    tone.frequency.value = 425;
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(0.065, now + 0.025);
    volume.gain.setValueAtTime(0.065, now + 0.96);
    volume.gain.linearRampToValueAtTime(0, now + 1);
    tone.connect(volume).connect(ctx.destination);
    tone.start(now);
    tone.stop(now + 1);
  }
  function start() {
    if (started || finished) return;
    started = true;
    delay = setTimeout(() => {
      pulse();
      repeat = setInterval(pulse, 4000);
    }, 450);
  }
  function listen(stream) {
    if (finished) return;
    // A WebRTC track may be present but silent before the call is answered.
    try {
      clearInterval(sample);
      source?.disconnect();
      source = ctx.createMediaStreamSource(stream);
      const meter = ctx.createAnalyser();
      source.connect(meter);
      const data = new Float32Array(meter.fftSize);
      sample = setInterval(() => {
        meter.getFloatTimeDomainData(data);
        if (data.some(x => Math.abs(x) > 0.008)) stop();
      }, 40);
    } catch { stop(); }
  }
  return { start, listen, stop };
}
