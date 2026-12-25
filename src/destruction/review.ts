import { Run, type Step } from './run';
import { Studio, type Replay } from './studio';
import { cutSide, sides, type Side } from './targets';
import { cases } from './verify';

const pageSize = 4;
const element = (id: string) => document.getElementById('sheet-' + id)!;

// Keep the inspected lot and its history untouched. Render just the current page on the existing canvas.
export function reviewCuts(s: Studio, action: Step, open: (r: Replay) => void) {
  const dialog = document.getElementById('sheet') as HTMLDialogElement;
  const prev = element('prev') as HTMLButtonElement, next = element('next') as HTMLButtonElement;
  const kind = element('kind') as HTMLSelectElement, list = element('list');
  const { asset, setting, all } = s.run;
  const pieces = all.map(t => [t.index]);
  // Start on the two visible elevations, then work around the rear of the lot.
  const facing = (g: number[]) => sides.indexOf(cutSide(all, g));
  const groups = action.kind === 'hit' ? cases(all, true).filter(g => g.length > 1)
    .sort((a, b) => facing(a) - facing(b) || a.length - b.length || a[0] - b[0]) : [];
  let page = 0, request = 0;
  const pass = action.kind === 'pass';
  element('title').textContent = asset.name + '  /  ' + (pass ? 'Stock dozer' : 'Controlled hits');
  element('info').textContent = 'Each row starts intact. Select a frame to load that replay.';
  kind.replaceChildren(new Option('Single pieces', 'pieces'));
  if (groups.length) {
    kind.add(new Option('Wall cuts · 2+ pieces', 'cuts'));
    kind.value = 'cuts';
  }
  if (pass) {
    kind.replaceChildren(...sides.map(side => new Option('From ' + side, side)));
    kind.value = action.side;
  }

  function row(indices: number[]) {
    const sample = new Studio(s.view);
    sample.run = new Run(asset, setting);
    sample.selectCut(indices, pass ? kind.value as Side : undefined);
    sample.series(action.kind === 'pass' ? { ...action, index: sample.index, side: sample.side } :
      sample.hit(action.kind === 'hit' ? action.force : 25));
    const replay = sample.replay(), heading = document.createElement('div');
    const end = indices.length > 1 ? '  →  ' + all[indices[indices.length - 1]].label + '  ·  ' + indices.length + ' pieces' : '';
    heading.textContent = sample.target.label + end + '  ·  from ' + sample.side;
    const strip = document.createElement('div');
    strip.className = 'cuts';
    for (const mark of sample.strip) {
      const button = document.createElement('button'), img = new Image();
      img.src = mark.image;
      img.alt = '';
      button.append(img, mark.title);
      button.onclick = () => {
        dialog.close();
        open({ ...replay, time: mark.frame });
      };
      strip.append(button);
    }
    list.append(heading, strip);
  }

  function show(start: number) {
    cancelAnimationFrame(request);
    page = start;
    const items = kind.value === 'cuts' ? groups : pieces;
    const end = Math.min(items.length, page + pageSize);
    prev.disabled = !page;
    next.disabled = end === items.length;
    const total = element('total');
    const range = `${page + 1}–${end} of ${items.length}`;
    total.textContent = range + ' · Rendering…';
    list.replaceChildren();
    dialog.scrollTop = 0;
    let i = page;
    function render() {
      if (!dialog.open) return;
      row(items[i++]);
      if (i < end) request = requestAnimationFrame(render);
      else total.textContent = range;
    }
    request = requestAnimationFrame(render);
  }

  element('close').onclick = () => dialog.close();
  dialog.onclose = () => {
    cancelAnimationFrame(request);
    list.replaceChildren();
    s.draw(true);
  };
  prev.onclick = () => show(page - pageSize);
  next.onclick = () => show(page + pageSize);
  kind.onchange = () => show(0);
  dialog.showModal();
  show(0);
}
