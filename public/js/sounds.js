// Replace these oscillator effects with audio files later if desired.
export function playSound(type){
  try{
    const ctx=playSound.ctx||(playSound.ctx=new (window.AudioContext||window.webkitAudioContext)());
    const osc=ctx.createOscillator(), gain=ctx.createGain();
    const presets={shot:[520,.07],jump:[340,.12],hook:[180,.18],hit:[110,.12]};
    const [freq,duration]=presets[type]||[300,.08];
    osc.type="sawtooth";osc.frequency.value=freq;gain.gain.setValueAtTime(.05,ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+duration);
    osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+duration);
  }catch(e){}
}