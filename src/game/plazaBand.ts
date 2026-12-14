import type { AudioBus } from '../audio/synth';
import type { Dozer } from '../vehicle/dozer';

// Original two-step, alternating bass and double reeds with two bars of breathing room.
const air=[64,66,68,71,73,71,68,64,66,68,69,66,64,61,59,0,64,68,71,76,75,71,68,66,64,63,61,59,64,0,0,0];
const roots=[40,47,45,47,40,44,47,40];
const hz=(n:number)=>440*2**((n-69)/12);

export class PlazaBand {
  private tick=0;
  step(audio:AudioBus,d:Dozer,event:string,music:boolean) {
    if(this.tick++%15 || audio.muted) return;
    const beat=Math.floor(this.tick/15), n=beat%48;
    const plaza=Math.hypot(d.x-94,d.y-111);
    const volume=Math.max(0,1-plaza/(event==='music'?54:30));
    if(volume && music && n<air.length){
      const note=air[n], root=roots[Math.floor(n/4)];
      if(note) {
        audio.blip(hz(note),.34,.09*volume,'triangle');
        audio.blip(hz(note)*1.006,.22,.022*volume,'sawtooth');
      }
      if(n%2===0) audio.blip(hz(root+(n%4?7:0)),.33,.11*volume,'sine');
      else audio.blip(hz(root+19),.12,.04*volume,'triangle');
    } else if (d.y<18 && d.x<160 && n%32===3) {
      audio.noiseBurst(.45,.055,1250);
      audio.blip(817,.19,.024,'sine');
    } else if (d.x<42 && d.y>90 && d.y<134 && n===14) {
      audio.noiseBurst(.08,.19,1200);
      audio.blip(234,.13,.17,'triangle');
    } else if ((d.x< -13 || d.y>147) && (n===7 || n===8 || n===19)){
      audio.blip(n===8?2600:2170,.14,.04,'sine');
    }
  }
}
