

// The checklist owns the active pin. Keep Chicago's radio without revealing later stops.
export class ChicagoSigns {
  private readonly radio = document.createElement('div');

  constructor(root: HTMLElement, private readonly mission: { notices: string[]; standby?: string }) {
    this.radio.className = 'chi-radio';
    this.radio.setAttribute('role', 'status');
    this.radio.hidden = true;
    root.append(this.radio);
  }

  remove() { this.radio.remove(); }

  render(top: number, playing: boolean) {
    const message = this.mission.notices[0] ?? this.mission.standby;
    this.radio.hidden = !playing || !message;
    if (this.radio.hidden) return;
    this.radio.style.top = top + 4 + 'px';
    if (this.radio.textContent !== message) this.radio.textContent = message;
  }
}
