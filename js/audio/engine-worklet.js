import { EngineDSP } from "./engine-dsp.js";

class EngineProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.dsp = new EngineDSP(sampleRate, 0xA35C0DE);
    this.port.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === "telemetry") this.dsp.applyTelemetry(m.telemetry);
      else if (m.type === "preset") this.dsp.setPreset(m.id);
      else if (m.type === "valve") this.dsp.valveMode = m.mode;
      else if (m.type === "mute") this.dsp.muted = !!m.muted;
      else if (m.type === "perspective") this.dsp.perspective = m.perspective;
      else if (m.type === "driveMode") this.dsp.driveMode = m.mode;
    };
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    if (!out || !out[0]) return true;
    this.dsp.process(out[0], out[1] || out[0], out[0].length);
    return true;
  }
}

registerProcessor("a35-engine", EngineProcessor);
