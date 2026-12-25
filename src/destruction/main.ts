import { catalog, Studio } from './studio';
import { setup } from './controls';
import { cases } from './verify';
import { applyDamageStage, DAMAGE_LABELS, DAMAGE_STAGES, type DamageStage } from '../designer/damage';

async function start() {
  const studio = new Studio();
  await studio.view.mount(document.getElementById('viewport')!);
  // Capture jobs use the exact same canvas and replay path, without clicking through the controls.
  Object.assign(window, { __destruction: {
    catalog: catalog.map(({ id, name, variants }) => ({ id, name, variants })), studio,
    stages: DAMAGE_STAGES,
    preset(id: string, stage: DamageStage, width: number) {
      studio.load(id);
      const { run } = studio;
      applyDamageStage(run.lot, stage, run.fx);
      studio.draw(true);
      const { standing, rubble, notes } = run.snapshot();
      return { title: DAMAGE_LABELS[stage], stage, standing, rubble, notes, image: studio.image(width) };
    },
    cases: (spans = false) => cases(studio.run.all, spans), snapshot: () => studio.run.snapshot(),
  } });
  if (location.search !== '?capture') setup(studio);
}

start().catch(error => {
  document.getElementById('loading')!.textContent = 'Could not start the inspector. ' + String(error);
  console.error(error);
});
