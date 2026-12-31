import type { HomeHost } from './homeController';
import type { PorvenirVisit } from './porvenirProgress';
import { notices, volumes } from './porvenirPress';
import { glyph } from '../render/glyph';
import './villaGuide.css';

export type Section = 'news' | 'museum' | 'board' | 'works';
type Action = Section | 'shop' | 'dispatch' | 'resume' | 'restore' | 'range';

/** A paper street plan. The yellow marker is the current rig position, never a teleport. */
export class Guide {
  readonly button = document.createElement('button');
  readonly map = document.createElement('dialog');
  music = true;

  constructor(host:HomeHost, open:()=>void, select:(action:Action)=>void) {
    this.button.id='villa-guide';
    this.button.type='button';
    this.button.title='Villa Porvenir · J';
    this.button.setAttribute('aria-label','Villa Porvenir town map');
    this.button.innerHTML=glyph('map')+'<span>Villa Porvenir</span>';
    this.button.onclick=open;
    this.button.hidden=true;
    host.hudRoot.append(this.button);
    this.map.id='villa-map';
    this.map.setAttribute('aria-label','Villa Porvenir town guide');
    this.map.innerHTML=`
      <div class="vg-top"><small>TAMAULIPAS · MÉXICO</small><button data-go="resume">Back to drive ×</button></div>
      <h2>Villa Porvenir</h2><strong></strong>
      <svg viewBox="-64 -49 332 248" role="img" aria-label="The loop links the workshops in the north, homes to the east and the stadium and plaza to the south.">
        <path fill="#b9c38d" d="M-64-49h332v248H-64z"/>
        <path fill="#edd2a0" d="M-13-44H228V166H-13z"/>
        <path fill="#daa97e" d="M-5-3h174v76H-5z"/>
        <path fill="#d5c7a1" d="M0 38h165v31H0z"/>
        <path fill="#97b789" d="M0 90h42v39H0zM77 101h33v19H77zM183 0h36v73h-36z"/>
        <path fill="none" stroke="#478e90" stroke-width="12" d="M-66 179Q-34 194 28 185T129 184T272 182"/>
        <path fill="none" stroke="#fff5d8" stroke-width="8" d="M-12-10H226V140H-12Z M-12 82H226M177-10V140M67 82V140M120 82V140M177 21H226M177 49H226"/>
        <g fill="#283b32" font-size="8" text-anchor="middle" font-weight="bold">
          <text x="12" y="-23">Rafa</text><text x="110" y="-23">Zona industrial</text>
          <text x="16" y="10">Shop</text><text x="44" y="10">Museo</text><text id="vg-ramp" y="18">Moose</text>
          <text x="70" y="30" font-size="11">HOME YARD</text><text x="72" y="56">Proving ground</text>
          <text x="202" y="37">Jacaranda</text><text x="-38" y="56">La Noria</text>
          <text x="26" y="110">Bandidos</text><text x="94" y="113">Plaza</text>
          <text x="148" y="125">Panadería</text><text x="199" y="125">Asador</text>
          <text x="102" y="159">Paseo del Agua</text>
        </g>
        <circle id="vg-rig" r="5.2" fill="#ffd732" stroke="#282c24" stroke-width="2"/>
      </svg>
      <p></p><nav>
        <button data-go="shop">Heavy Shop</button><button data-go="dispatch">Dispatch</button>
        <button data-go="news">Newspaper</button><button data-go="museum">Collection</button>
        <button data-go="board">Bulletin board</button><button data-go="radio">Plaza music · on</button>
        <button data-go="works">Public works</button><button data-go="range">Reset range</button>
        <button data-go="restore">Restore entire town · free</button>
      </nav><small>Returns you to the shop. Keeps your career, trophies and reconstruction history.</small>`;
    document.body.append(this.map);
    this.map.oncancel=e=>{e.preventDefault();select('resume');};
    this.map.onkeydown=e=>e.stopPropagation();
    this.map.onclick=e=>{
      const btn=(e.target as Element).closest('button');
      const target=btn?.dataset.go;
      if (!target || !btn) return;
      if(target==='radio'){
        this.music=!this.music;
        btn.textContent='Plaza music · '+(this.music?'on':'off');
        return;
      }
      select(target as Action);
    };
  }

  show(host:HomeHost, visit:PorvenirVisit) {
    const d=host.dozer(), rig=this.map.querySelector('#vg-rig')!;
    rig.setAttribute('cx',String(d.x));
    rig.setAttribute('cy',String(d.y));
    this.map.querySelector('#vg-ramp')!.setAttribute('x',String(host.town().home!.lowboy.x+2));
    this.map.querySelector('strong')!.textContent=visit.stage+' / 5 · '+volumes[visit.stage-1].title;
    this.map.querySelector('p')!.textContent=notices[visit.event] ?? notices.market;
    const state=host.options().renewal;
    const pending=Object.keys(state?.pending??{}).length;
    if(pending) this.map.querySelector('p')!.textContent=pending+' work orders filed. Elena has already made copies.';
    this.map.showModal();
    this.map.scrollTop=0;
  }
}
