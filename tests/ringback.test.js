import test from "node:test";
import assert from "node:assert/strict";
import { ringback } from "../app/ringback.js";

test("Một nhịp chờ mỗi 4 giây, dừng khi có tiếng từ Callio hoặc bắt máy", t => {
  t.mock.timers.enable({apis:["setInterval","setTimeout"]});
  let pulses = 0, level = 0;
  globalThis.AudioContext = class {
    state = "running";
    currentTime = 0;
    async resume() {}
    async close() {}
    createGain() {
      return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){}};
    }
    createOscillator() {
      return {frequency:{},connect:node=>node,start(){pulses++},stop(){}};
    }
    createMediaStreamSource() { return {connect(){},disconnect(){}}; }
    createAnalyser() { return {fftSize:32,getFloatTimeDomainData(data){data[0]=level}}; }
  };
  t.after(()=>{delete globalThis.AudioContext});
  const tone = ringback();
  tone.listen({});
  tone.start();
  tone.start();
  t.mock.timers.tick(450);
  assert.equal(pulses,1);
  t.mock.timers.tick(4000);
  assert.equal(pulses,2);
  level=0.2;
  t.mock.timers.tick(80);
  t.mock.timers.tick(5000);
  assert.equal(pulses,2);
  const next = ringback();
  next.start();
  next.stop();
  t.mock.timers.tick(5000);
  assert.equal(pulses,2);
});
