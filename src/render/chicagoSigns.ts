

// The checklist owns the active pin. Keep Chicago's radio without revealing later stops.
export class ChicagoSigns {
  private readonly radio = document.createElement('div');

  private readonly gps?: HTMLElement;
  constructor(root: HTMLElement, private readonly mission: { notices: string[]; standby?: string; gps?: number }) {
    if (mission.gps !== undefined) {
      const inset = document.createElement('div');
      inset.style.cssText = 'position:absolute;left:3%;top:36%;width:min(31vw,180px);pointer-events:none';
      inset.innerHTML = '<svg viewBox="0 0 180 110" aria-label="Old drive-through at Florida and New York" role="img"><rect width="180" height="110" rx="8" fill="#efe3bf"/><path d="M0 15L170 101M0 96L180 17M91 0V106" stroke="#83978b" stroke-width="9"/><path d="M57 31Q19 57 57 77H108Q133 50 108 31Z" stroke="#b3472a" fill="none" stroke-dasharray="5 3" stroke-width="3"/><rect x="49" y="41" width="67" height="25" fill="#863428"/><text x="82" y="58" fill="white" font-size="12" text-anchor="middle">Wendy’s</text><text x="10" y="104" font-size="11">GPS · Drive-through</text></svg>';
      inset.hidden = true;
      root.append(this.gps=inset);
    }
    this.radio.className = 'chi-radio';
    this.radio.setAttribute('role', 'status');
    this.radio.hidden = true;
    root.append(this.radio);
  }

  remove() { this.gps?.remove(); this.radio.remove(); }

  render(top: number, playing: boolean) {
    if (this.gps) {
      this.gps.hidden = !playing || !this.mission.gps;
      this.gps.style.opacity = String(this.mission.gps);
    }
    const message = this.mission.notices[0] ?? this.mission.standby;
    this.radio.hidden = !playing || !message;
    if (this.radio.hidden) return;
    this.radio.style.top = top + 4 + 'px';
    if (this.radio.textContent !== message) this.radio.textContent = message;
  }
}
