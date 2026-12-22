import type { AudioBus } from '../audio/synth';
import { gags, leaving, type Line } from '../game/divineDialogue';
import { speakers } from '../game/retribution';
import type { Retribution } from '../sim/retribution';
import './divine.css';

const notes = {
  Jesus: [392, 494, 587, 784],
  Yahweh: [148, 111, 128, 96],
  Allah: [330, 494, 660, 622, 494],
  bell: [740, 988],
  split: [186, 124, 93],
  trio: [392, 494, 587, 784, 988],
};

export class DivineHud {
  private readonly panel = document.createElement('div');
  private readonly label = document.createElement('div');
  private readonly words = document.createElement('div');
  private readonly tip = document.createElement('div');
  private readonly parting = document.createElement('div');
  private timeout?: number;
  private readonly resize: ResizeObserver;
  private lastLine?: Line;
  private speaking?: SpeechSynthesisUtterance;
  markerTop = 0;

  constructor(root: HTMLElement) {
    this.panel.className = 'divine';
    this.parting.className = 'divine divine-exit';
    this.label.className = 'divine-label';
    this.tip.className = 'divine-tip';
    this.words.setAttribute('role', 'status');
    this.parting.setAttribute('role', 'status');
    this.panel.append(this.label, this.words, this.tip);
    this.panel.hidden = this.parting.hidden = true;
    root.append(this.panel, this.parting);
    this.resize = new ResizeObserver(() => {
      this.markerTop =
        this.panel.hidden || this.panel.offsetTop > innerHeight / 2
          ? 0
          : this.panel.offsetTop + this.panel.offsetHeight;
    });
    this.resize.observe(this.panel);
  }

  destroy() {
    this.stopVoice();
    window.clearTimeout(this.timeout);
    this.resize.disconnect();
    this.panel.remove();
    this.parting.remove();
  }

  private stopVoice() {
    if (this.speaking) window.speechSynthesis?.cancel();
    this.speaking = undefined;
  }

  /** Only on-device voices. The synth cues and captions work on their own too. */
  private say(line: Line) {
    const speech = window.speechSynthesis;
    if (!speech || !window.SpeechSynthesisUtterance || !navigator.userActivation?.hasBeenActive) return;
    const voices = speech.getVoices().filter((v) => v.localService && /^en(-|_|$)/i.test(v.lang));
    if (!voices.length) return;
    this.stopVoice();
    if (speech.speaking || speech.pending) return;
    const i = speakers.indexOf(line.speaker);
    const utterance = new SpeechSynthesisUtterance(line.text);
    utterance.voice = voices[i % voices.length];
    utterance.lang = utterance.voice.lang;
    utterance.pitch = [1.08, 0.74, 0.92][i];
    utterance.rate = 1.1;
    utterance.volume = 0.7;
    utterance.onend = utterance.onerror = () => {
      if (this.speaking === utterance) this.speaking = undefined;
    };
    this.speaking = utterance;
    speech.speak(utterance);
  }

  sound(state: Retribution, audio: AudioBus) {
    const cue = state.sound;
    state.sound = undefined;
    const fresh = state.line && state.line !== this.lastLine;
    this.lastLine = state.line;
    if (audio.muted) this.stopVoice();
    else if (fresh && state.line) this.say(state.line);
    if (!cue || audio.muted) return;
    const croak = cue === 'Yahweh' || cue === 'split',
      choir = cue === 'Jesus' || cue === 'trio';
    notes[cue].forEach((hz, i) =>
      audio.blip(
        hz,
        choir ? 0.78 : croak ? 0.12 : 0.24,
        choir ? 0.13 : 0.18,
        croak ? 'sawtooth' : choir ? 'sine' : 'triangle',
        i * (choir ? 0.058 : 0.083),
      ),
    );
  }

  leave(state: Retribution) {
    const speaker = state.run.last;
    if (!speaker || state.run.won) return;
    window.clearTimeout(this.timeout);
    this.parting.textContent = speaker + '  ·  ' + leaving[speaker];
    this.parting.dataset.voice = speaker;
    this.parting.hidden = false;
    this.timeout = window.setTimeout(() => {
      this.parting.hidden = true;
    }, 2850);
  }

  hide() {
    this.stopVoice();
    if (!this.panel.hidden) this.panel.hidden = true;
  }

  render(state: Retribution | undefined, top: number) {
    if (!state) return this.hide();
    const { line, active, warning } = state;
    const notice = state.noticeTime > 0 ? state.notice : '';
    if (!line && !active && !warning && !notice) return this.hide();
    const act = active?.kind ?? warning;
    const label = line ? [line.speaker, line.origin].filter(Boolean).join('  ·  ') : act ? gags[act][0] : notice;
    const tip = active?.hint ?? (warning ? gags[warning][1] : '');
    const info = [line && act ? gags[act][0] : '', tip, notice !== label ? notice : ''].filter(Boolean).join('  ·  ');
    const voice = line?.speaker ?? active?.strike.point.speaker ?? '';
    if (this.panel.dataset.voice !== voice) this.panel.dataset.voice = voice;
    const y = Math.ceil(top + 8) + 'px';
    if (this.panel.style.top !== y) this.panel.style.top = y;
    if (this.label.textContent !== label) this.label.textContent = label;
    if (this.words.textContent !== (line?.text ?? '')) this.words.textContent = line?.text ?? '';
    if (this.tip.textContent !== info) this.tip.textContent = info;
    if (this.panel.hidden) this.panel.hidden = false;
  }
}
