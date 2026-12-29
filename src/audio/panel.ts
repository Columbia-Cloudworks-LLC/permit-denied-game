import { channels, defaults, type Channel, type Mixer } from './mix';
import { cues, type Cue } from './cues';
import './panel.css';

const labels: Record<Channel, string> = {
  machine: 'Dozer',
  wreck: 'Demolition',
  world: 'Environment',
  traffic: 'Vehicles',
  desk: 'Interface',
  voice: 'Dispatch voice',
};

const samples: [string, Cue, Channel, number][] = [
  ['Diesel ignition', 'start', 'machine', 0.92],
  ['Working diesel', 'load', 'machine', 0.98],
  ['Crawler tracks', 'shoe', 'machine', 0.77],
  ['Blade drop', 'blade', 'machine', 1.2],
  ['Timber roof', 'roof', 'wreck', 1.72],
  ['Concrete floor', 'tower', 'wreck', 1.7],
  ['Steel buckle', 'girder', 'wreck', 0.84],
  ['Storefront glass', 'glass', 'wreck', 1.24],
  ['Gas explosion', 'boom', 'wreck', 2.2],
  ['Water surge', 'water', 'world', 0.75],
  ['Songbirds', 'bird', 'world', 0.47],
  ['Rain on steel', 'rain', 'world', 0.68],
  ['Ferry horn', 'ferry', 'world', 0.56],
  ['Patrol siren', 'siren', 'traffic', 0.74],
  ['Permit stamp', 'stamp', 'desk', 2.1],
  ['Dispatch voice', 'call0', 'voice', 2],
];

export function mount(host: HTMLElement, stage: Mixer, muted: () => boolean) {
  host.innerHTML = `
    <label>Output<select data-speaker><option value="full">Full range</option><option value="small">Small speakers</option></select></label>
    <label>Dispatch radio<select data-dispatch><option value="on">On</option><option value="off">Off</option></select></label>
    ${channels.map((k) => `<label class="fader">${labels[k]}<input type="range" min="0" max="100" data-bus="${k}" aria-label="${labels[k]}"><output></output></label>`).join('')}
    <label>Sound check<select data-sample>${samples.map(([label]) => `<option>${label}</option>`).join('')}</select></label>
    <div class="mix-controls"><button type="button" data-test-sound>Play sample</button><button type="button" data-reset-sound>Reset mix</button></div>
    <span class="mix-note" role="status"></span>`;
  const speaker = host.querySelector<HTMLSelectElement>('[data-speaker]')!;
  const dispatch = host.querySelector<HTMLSelectElement>('[data-dispatch]')!;
  const menu = host.querySelector<HTMLSelectElement>('[data-sample]')!;
  const play = host.querySelector<HTMLButtonElement>('[data-test-sound]')!;
  const status = host.querySelector<HTMLElement>('.mix-note')!;
  const controls = channels.map((k) => host.querySelector<HTMLInputElement>('[data-bus="' + k + '"]')!);
  const refresh = () => {
    speaker.value = stage.mix.small ? 'small' : 'full';
    dispatch.value = stage.mix.dispatch ? 'on' : 'off';
    controls.forEach((el, i) => {
      const v = stage.mix[channels[i]];
      el.disabled = channels[i] === 'voice' && !stage.mix.dispatch;
      el.value = String(v);
      el.nextElementSibling!.textContent = !el.disabled && v ? v + '%' : 'Off';
    });
    status.textContent = muted()
      ? 'Turn on sound to listen.'
      : !stage.mix.dispatch || stage.mix.voice
        ? ''
        : 'Raise Dispatch voice to hear radio calls.';
  };
  refresh();
  speaker.onchange = () => {
    stage.mix.small = speaker.value === 'small';
    stage.apply(true);
  };
  controls.forEach((el, i) => {
    el.oninput = () => {
      stage.mix[channels[i]] = el.valueAsNumber;
      stage.apply(true);
      refresh();
    };
  });
  let serial = 0;
  const cancel = () => {
    serial++;
    stage.stopPreview();
    play.textContent = 'Play sample';
  };
  host.closest('details')?.addEventListener('toggle', cancel);
  // Settings shares a persistent menu body with the other pages.
  const desk = host.closest('.desk-settings');
  const observer = new MutationObserver(() => {
    if (!host.isConnected) {
      cancel();
      observer.disconnect();
    } else {
      if (muted()) cancel();
      refresh();
    }
  });
  if (desk?.parentElement) observer.observe(desk.parentElement, { childList: true });
  const sound = desk?.querySelector('[data-menu-action="mute"]');
  if (sound) observer.observe(sound, { attributes: true, attributeFilter: ['aria-pressed'] });
  dispatch.onchange = () => {
    if (samples[menu.selectedIndex][2] === 'voice') cancel();
    stage.mix.dispatch = dispatch.value === 'on';
    if (stage.mix.dispatch && !stage.mix.voice) stage.mix.voice = defaults.voice;
    stage.apply(true);
    refresh();
  };
  menu.onchange = cancel;
  host.querySelector<HTMLButtonElement>('[data-reset-sound]')!.onclick = () => {
    cancel();
    Object.assign(stage.mix, defaults);
    stage.apply(true);
    refresh();
  };
  play.onclick = async () => {
    if (play.textContent === 'Stop sample') {
      cancel();
      return;
    }
    const [, id, k, level] = samples[menu.selectedIndex];
    if (muted()) {
      refresh();
      return;
    }
    if (k === 'voice' && !stage.mix.dispatch) {
      status.textContent = 'Turn on Dispatch radio to listen.';
      return;
    }
    if (!stage.mix[k]) {
      status.textContent = 'Raise ' + labels[k] + ' to listen.';
      return;
    }
    cancel();
    const ticket = serial;
    play.textContent = 'Stop sample';
    status.textContent = '';
    const loaded = await stage.load(cues[id][0]);
    if (ticket !== serial || !host.isConnected || muted()) {
      if (ticket === serial) cancel();
      return;
    }
    if (!loaded || !stage.play(id, k, level, 1, undefined, 0, true)) {
      cancel();
      status.textContent = 'Sample unavailable.';
      return;
    }
    setTimeout(
      () => {
        if (ticket === serial) cancel();
      },
      cues[id][2] * 1000 + 60,
    );
  };
}
