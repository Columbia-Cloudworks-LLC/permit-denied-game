// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import type { CountyWorks } from '../game/countyWorks';
import { Input } from '../game/input';
import type { Point } from '../game/worksSites';
import { CommandDesk } from './commandDesk';

function setup(aims: Point[] = [{x:0,y:0},{x:8,y:3}]) {
  const canvas = document.createElement('canvas') as HTMLCanvasElement & {fireMark?: Point};
  const root = document.createElement('div');
  canvas.getBoundingClientRect = () => new DOMRect(0,0,390,844);
  const fire = vi.fn(() => true);
  let cooling = false;
  const w = {
    sites: [],
    town: { minX:-100, minY:-100, maxX:100, maxY:100 },
    command: {
      authorized: () => true,
      liveBlock: () => cooling ? 'cooling' : '',
      remaining: () => 3,
      aims: () => aims,
      impacts: ({x,y}:Point) => [{x,y,radius:2,z:0}],
    },
  } as unknown as CountyWorks;
  const view = () => ({canvas, width:390, height:844, left:195, top:380, zoom:1, ground:()=>0});
  const desk = new CommandDesk(root,w,{x:0,y:0},view,fire,()=>true,()=>true,()=>true);
  root.querySelector<HTMLElement>('.fire-dock')!.getBoundingClientRect = () => new DOMRect(16,605,356,100);
  desk.draw(true);
  const button = (selector: string) => root.querySelector<HTMLButtonElement>(selector)!;
  const marine = button('[data-weapon="marine"]');
  const sight = root.querySelector<HTMLElement>('.fire-sight')!;
  const send = (name:string, x:number, pointerId=3) => canvas.dispatchEvent(
    new PointerEvent(name,{clientX:x,clientY:380,button:0,pointerId,pointerType:'touch'})
  );
  return {canvas, desk, marine, button, sight, send, fire, cool:()=>{cooling=true;desk.draw(true);}};
}

it('shows the true footprint immediately, warns at the cab and transfers aim to a single touch',()=>{
  const {canvas, desk, marine, button, sight, send, fire} = setup();
  marine.click();
  expect(canvas.fireMark).toEqual({x:195,y:380});
  expect(sight.hidden).toBe(false);
  expect(sight.classList.contains('unsafe')).toBe(true);
  expect(sight.querySelector('.fire-rim')!.getAttribute('d')).toContain('M');
  expect(button('.fire-pin').hidden).toBe(false);
  expect(fire).not.toHaveBeenCalled();
  send('pointerdown',275);
  send('pointermove',288);
  send('pointermove',20,4);
  send('pointerup',20,4);
  desk.draw(true);
  expect(canvas.fireMark).toEqual({x:288,y:380});
  expect(sight.classList.contains('unsafe')).toBe(false);
  expect(button('.fire-pin').hidden).toBe(true);
  send('pointerup',288);
  expect(fire).toHaveBeenCalledTimes(1);
  expect(fire).toHaveBeenCalledWith(expect.objectContaining({kind:'marine',live:true}));
  expect(canvas.fireMark).toBeUndefined();
  expect(sight.hidden).toBe(true);
  desk.destroy();
});

it('keeps cancel on a second tap or Escape and clears stale aim on cooldown',()=>{
  const {canvas, desk, marine, cool, fire} = setup();
  marine.click();
  marine.click();
  expect(canvas.fireMark).toBeUndefined();
  marine.click();
  const keyboard = new Input();
  keyboard.pressed.add('Escape');
  expect(desk.keys(keyboard)).toBe(true);
  expect(keyboard.pressed.size).toBe(0);
  expect(canvas.fireMark).toBeUndefined();
  marine.click();
  cool();
  expect(canvas.fireMark).toBeUndefined();
  expect(marine.disabled).toBe(true);
  expect(marine.textContent).toBe('3');
  expect(fire).not.toHaveBeenCalled();
  desk.destroy();
});

it('queues two national orders only when the player opts into pairing',()=>{
  const {desk, button, marine, send, fire} = setup();
  marine.click();
  button('[data-adjust="link"]').click();
  send('pointerdown',155);
  send('pointerup',155);
  expect(fire).not.toHaveBeenCalled();
  send('pointerdown',270);
  send('pointerup',270);
  expect(fire).toHaveBeenCalledWith(
    expect.objectContaining({kind:'marine',live:true,partner:expect.any(Object)})
  );
  desk.destroy();
});

it('allows free aim with no suggested target and cancels a drag without firing',()=>{
  const {desk, marine, canvas, sight, send, fire} = setup([]);
  marine.click();
  expect(canvas.classList.contains('aim-active')).toBe(true);
  expect(sight.hidden).toBe(true);
  send('pointerdown',280);
  send('pointermove',197);
  desk.draw(true);
  expect(canvas.fireMark).toEqual({x:197,y:380});
  expect(sight.classList.contains('unsafe')).toBe(true);
  send('pointercancel',197);
  send('pointerup',197);
  desk.draw(true);
  expect(canvas.fireMark).toBeUndefined();
  expect(sight.hidden).toBe(true);
  expect(fire).not.toHaveBeenCalled();
  send('pointerdown',280);
  send('pointerup',280);
  expect(fire).toHaveBeenCalledTimes(1);
  desk.destroy();
});

it('an edge shortcut and its range label fire at the true position, never the clamped glass coordinate',()=>{
  const {desk, marine, canvas, button, fire} = setup([{x:15,y:15}]);
  marine.click();
  expect(canvas.fireMark!.y).toBeLessThan(560);
  const pin = button('.fire-pin.off');
  expect(pin.hidden).toBe(false);
  const distance = pin.querySelector('small')!;
  expect(distance.textContent).toBe('21m');
  distance.click();
  expect(fire).toHaveBeenCalledWith(expect.objectContaining({x:15,y:15,live:true}));
  desk.destroy();
});
