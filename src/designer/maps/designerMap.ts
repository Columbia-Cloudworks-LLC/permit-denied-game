import { MapView } from '../../maps/view';
import { openBundledMap, blank } from '../../maps/document';
import { Editor } from './editor';
import { loadLibrary, recover } from './storage';
import { mount, node } from './ui';
import './style.css';
import './gallery.css';
import './timeline.css';
import './changes.css';

let editor: Editor | undefined;
const root = node('main', 'map-editor');
export async function showMap(back: () => void) {
  document.body.append(root);
  const local = await loadLibrary().catch(() => ({}));
  if (editor) {
    editor.resume(local);
    return;
  }
  const stage = node('section', 'map-stage');
  root.append(stage);
  const view = await MapView.boot(stage);
  const slug = new URLSearchParams(location.search).get('map') || 'mill-creek';
  const initial = await openBundledMap(slug).catch(() => blank(32));
  editor = new Editor(view, initial, local);
  const e = editor;
  e.recovery = await recover().catch(() => undefined);
  if (e.recovery && !e.recovery.changed) e.drawer = 'recover';
  mount(e, root, () => {
    root.remove();
    back();
  });
  root.ondragover = (ev) => {
    if (ev.dataTransfer?.types.includes('Files')) ev.preventDefault();
  };
  root.ondrop = async (ev) => {
    if (!ev.dataTransfer?.files[0]) return;
    ev.preventDefault();
    if (!e.playing && !e.inLibrary) await e.importFile(ev.dataTransfer.files[0]);
  };
}
