import type { AudioBus } from '../audio/synth';
import { gags, leaving, type Line } from '../game/divineDialogue';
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

function message() {
  const row = document.createElement('div');
  row.className = 'divine-message';
  row.setAttribute('role', 'status');
  const avatar = document.createElement('img');
  const words = document.createElement('div');
  row.append(avatar, words);
  let current: Line | undefined;
  function show(line?: Line, fading = false) {
    if (current !== line) {
      current = line;
      row.hidden = !line;
      if (line) {
        row.dataset.voice = avatar.alt = line.speaker;
        avatar.src = '/messenger/' + line.speaker.toLowerCase() + '.webp';
        words.textContent = line.text;
        // Consecutive replies can arrive without an empty frame.
        for (const animation of row.getAnimations({ subtree: true })) animation.currentTime = 0;
      }
    }
    row.classList.toggle('fading', fading);
  }
  row.hidden = true;
  return { row, show };
}

export class DivineHud {
  private readonly panel = document.createElement('div');
  private readonly chat = message();
  private readonly tip = document.createElement('div');
  private readonly farewell = message();
  private readonly parting = document.createElement('div');
  private timeout?: number;
  private readonly resize: ResizeObserver;
  markerTop = 0;

  constructor(root: HTMLElement) {
    this.panel.className = 'divine';
    this.parting.className = 'divine divine-exit';
    this.tip.className = 'divine-tip';
    this.tip.setAttribute('role', 'status');
    this.panel.append(this.chat.row, this.tip);
    this.parting.append(this.farewell.row);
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
    window.clearTimeout(this.timeout);
    this.resize.disconnect();
    this.panel.remove();
    this.parting.remove();
  }

  sound(state: Retribution, audio: AudioBus) {
    const cue = state.sound;
    state.sound = undefined;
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
    this.farewell.show({ speaker, text: leaving[speaker], origin: '' });
    this.parting.hidden = false;
    this.timeout = window.setTimeout(() => {
      this.parting.hidden = true;
    }, 2850);
  }

  hide() {
    if (!this.panel.hidden) this.panel.hidden = true;
  }

  render(state: Retribution | undefined, top: number) {
    if (!state) return this.hide();
    const { line, active, warning } = state;
    const notice = state.noticeTime > 0 ? state.notice : undefined;
    const dialogue = line ?? notice;
    const hint = active?.hint ?? (warning ? gags[warning][1] : '');
    const tip = hint || (state.noticeTime > 0 ? state.miracle : '');
    if (!dialogue && !tip) return this.hide();
    this.chat.show(dialogue, (line ? state.lineTime : state.noticeTime) < 0.16);
    if (this.tip.textContent !== tip) this.tip.textContent = tip;
    const y = Math.ceil(top + 12) + 'px';
    if (this.panel.style.top !== y) this.panel.style.top = y;
    if (this.panel.hidden) this.panel.hidden = false;
  }
}
