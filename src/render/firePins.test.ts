import { expect, it } from 'vitest';
import { firePins } from './firePins';

const viewport = (width: number, height:number) => ({width,height,left:0,right:width,top:0,bottom:height});

it('preserves the world target through a fractional camera movement',()=>{
  const pin = firePins([{ x:95.9, y:548.4 }],viewport(390,844),604,{x:195,y:380})[0];
  expect(pin).toMatchObject({x:96,y:548,off:false});
});
it('keeps a nearby tap on an actual fixture ahead of edge shortcuts',()=>{
  const pins = firePins([{x:78,y:774},{x:76,y:555},{x:68,y:877}],viewport(390,844),604,{x:195,y:380});
  expect(pins[1]).toMatchObject({x:76,y:555,off:false});
  for(const [i,a] of pins.entries()){
    expect(a).toBeDefined();
    for(const b of pins.slice(i+1)) expect(Math.abs(b!.x-a!.x)).toBeGreaterThanOrEqual(48);
  }
});
it.each([[320,568,336],[390,844,605],[568,320,216],[844,390,322],[1024,768,699]])(
  'keeps edge targets off the blade controls and operator at %i × %i',(width,height,top)=>{
    const cab = {x:width/2,y:(top+56)/2};
    const box = viewport(width,height);
    for(const p of [{x:cab.x,y:-50},{x:cab.x,y:height+50},{x:-60,y:cab.y},{x:width+70,y:cab.y}]){
      const pin=firePins([p],box,top,cab)[0]!;
      expect(pin.off).toBe(true);
      expect(pin.y+38).toBeLessThan(top);
      expect(Math.abs(pin.x-cab.x)>=71 || Math.abs(pin.y-cab.y)>=55).toBe(true);
      expect(pin.bearing).toBeCloseTo(Math.atan2(p.y-pin.y,p.x-pin.x));
    }
  });
