import { hashSeed, Rng } from '../game/rng';
import { lookSeason, snowOnGround, type ClimateEnvelope } from '../world/climate';
import { weatherPresetFor, type SeasonId, type WeatherConditionId, type WeatherDetail } from '../world/season';
import { sunlightFor } from './lighting';
import type { TripLight } from './tripLight';

type Exposure = {
  climate: ClimateEnvelope;
  season: SeasonId;
  condition: WeatherConditionId;
  light: TripLight;
  detail: WeatherDetail;
};

const wrap = (x: number, period: number) => x - Math.floor(x / period) * period;

/** One renderer per selected print. Move its canvas into the loupe so the weather never restarts. */
export function exposePrint(img: HTMLImageElement, exposure: Exposure): void {
  const { climate, season, condition, light, detail } = exposure;
  const weather = weatherPresetFor(season, condition, climate);
  const look = lookSeason(season, climate);
  const sun = sunlightFor(climate, weather, look, light);
  const snowy = snowOnGround(season, climate);
  const wet = weather.kind === 'rain' || weather.kind === 'downpour';
  const night = light === 'night';
  const seed = hashSeed(img.getAttribute('src') ?? '');
  const start = () => {
    if (!img.isConnected || !img.naturalWidth || img.parentElement?.querySelector('canvas')) return;
    const plate = document.createElement('canvas');
    const canvas = document.createElement('canvas');
    const w = canvas.width = plate.width = Math.min(800, img.naturalWidth);
    const h = canvas.height = plate.height = Math.round(w * img.naturalHeight / img.naturalWidth);
    const base = plate.getContext('2d');
    const ctx = canvas.getContext('2d');
    if (!base || !ctx) return;
    base.drawImage(img, 0, 0, w, h);
    // Prints are summer captures. Recover foliage, pavement and exposed light surfaces
    // from their palette once, before applying the same climate and sunlight as play.
    const pixels = base.getImageData(0, 0, w, h);
    const data = pixels.data;
    const street: number[] = [];
    const smooth = (v: number) => {
      const x = Math.max(0, Math.min(1, v));
      return x*x*(3-2*x);
    };
    // Only isolated, high-contrast highlights should emit light. Wide expanses
    // of sunlit sand and roofs can share the palette of incandescent windows.
    const original = night ? data.slice() : undefined;
    const tint = [sun.tint >> 16, (sun.tint >> 8) & 255, sun.tint & 255];
    for (let i = 0; i < data.length; i += 4) {
      let red = data[i], green = data[i+1], blue = data[i+2];
      const value = (red + green * 2 + blue) / 4;
      const spread = Math.max(red,green,blue) - Math.min(red,green,blue);
      const grass = smooth((green-blue-8)/24) * smooth((green-red+24)/24);
      const neutral = 1 - smooth((spread-18)/42);
      const road = spread < 23 && value > 43 && value < 105;
      if (look === 'autumn') {
        red += (value * 1.47-red)*grass;
        green += (value * .91-green)*grass;
        blue += (value * .49-blue)*grass;
      } else if (look === 'spring') {
        green *= 1 + .16*grass;
      }
      if (snowy) {
        const lawn = smooth((green-blue-7)/19) * smooth((green-red+48)/28);
        const snow = Math.max(lawn,neutral * smooth((value-82)/50)) * smooth((value-44)/56);
        const ice = Math.min(240, 90 + value * .88);
        red += (ice-red)*snow;
        green += (ice+6-green)*snow;
        blue += (ice+12-blue)*snow;
      } else if (wet && road) {
        red *= .68; green *= .78; blue *= .93;
        if (i % 12 === 0) street.push(i / 4);
      }
      const daylight = night ? .82 : 1;
      const warm = original && red > 170 && red > green * 1.12 && green > blue * 1.42 && green > 120 &&
        red - Math.min(original[i-12], original[i+12]) > 67;
      data[i] = warm ? 255 : red * tint[0] / 255 * daylight;
      data[i+1] = warm ? green : green * tint[1] / 255 * daylight;
      data[i+2] = blue * tint[2] / 255 * (night ? .96 : 1);
    }
    base.putImageData(pixels,0,0);
    const random = new Rng(seed);
    const particles = Array.from({length: Math.round(150 * weather.intensity * (detail === 'reduced' ? .5 : 1))}, () => ({
      x: random.next() * w, y: random.next() * h, z: random.range(.35,1.35), phase: random.next() * 6.28,
      splash: street.length ? random.pick(street) : -1,
    }));
    const haze = '#' + (weather.hazeTint ?? (night ? 0x809bc0 : 0xe7eff7)).toString(16).padStart(6,'0');
    const fog = condition === 'fog' || condition === 'dust';
    const gradient = base.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, haze); gradient.addColorStop(1, haze + '33');
    base.globalAlpha = Math.min(.82, weather.haze * 1.9);
    base.fillStyle = gradient;
    base.fillRect(0,0,w,h);
    if (light === 'golden-hour' || light === 'early-morning') {
      const x = light === 'golden-hour' ? w : 0;
      const glow = base.createRadialGradient(x,0,0,x,0,w * .85);
      glow.addColorStop(0,'#ffbc58aa'); glow.addColorStop(1,'#ffdfaa00');
      base.globalAlpha = weather.condition === 'clear' ? .8 : .38;
      base.fillStyle = glow; base.fillRect(0,0,w,h);
    }
    canvas.className = 'weather-print';
    canvas.setAttribute('aria-hidden','true');
    img.after(canvas);
    const draw = (t: number) => {
      ctx.globalAlpha = 1;
      ctx.drawImage(plate,0,0);
      if (detail === 'off') return;
      if (weather.kind === 'shimmer') {
        for (let y=0; y<h; y+=3) {
          const shift = Math.sin(y * .22 + t * 4) * 1.8 * (1-y/h);
          ctx.drawImage(plate,0,y,w,3,shift,y,w,3);
        }
      }
      if (fog) {
        for (const p of particles.slice(0,14)) {
          const radius = w * .27;
          const x = wrap(p.x + t * p.z * (condition === 'dust' ? 60 : 11), w + radius*2) - radius;
          ctx.save();
          ctx.translate(x,p.y); ctx.scale(1,.38);
          const cloud = ctx.createRadialGradient(0,0,0,0,0,radius);
          cloud.addColorStop(0,haze); cloud.addColorStop(1,haze + '00');
          ctx.globalAlpha = weather.haze * .78;
          ctx.fillStyle = cloud; ctx.fillRect(-radius,-radius,2*radius,2*radius);
          ctx.restore();
        }
      }
      if (weather.kind === 'clear' || weather.kind === 'shimmer') return;
      for (const p of particles) {
        const z = p.z;
        const wind = weather.hazard === 'squall' ? 2 : weather.intensity;
        const x = wrap(p.x + z*t*(wet ? -92*wind : weather.kind === 'dust' ? 160 : 37*wind) + Math.sin(p.phase+t*2)*4,w);
        const y = wrap(p.y + z*t*(wet ? 385 : weather.kind === 'dust' ? 6 : 41),h);
        ctx.globalAlpha = z * .62;
        if (wet) {
          ctx.strokeStyle = '#d6ebff'; ctx.lineWidth = .55 + z*.46;
          ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+2.4*z*wind,y-10*z); ctx.stroke();
          if (p.splash >= 0) {
            const age = wrap(p.phase + t*1.9,1);
            ctx.globalAlpha = .45*(1-age);
            ctx.beginPath(); ctx.ellipse(p.splash%w,Math.floor(p.splash/w),4*age,1.65*age,0,0,Math.PI*2); ctx.stroke();
          }
        } else if (weather.kind === 'flurries') {
          ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.arc(x,y,1.55*z,0,Math.PI*2); ctx.fill();
        } else if (weather.kind === 'dust') {
          ctx.fillStyle = p.z > 1 ? '#fbd397' : '#976034';
          ctx.fillRect(x,y,3*z,z);
        } else if (p.z > 1.03) {
          ctx.fillStyle = p.phase > 3 ? '#ffad42' : '#dc6731';
          ctx.fillRect(x,y,4*z,1.5+Math.sin(p.phase+t*5));
        }
      }
    };
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const moving = detail !== 'off' && (fog || weather.kind !== 'clear');
    let last = 0;
    const frame = (ms: number) => {
      if (!canvas.isConnected || motion.matches) return;
      if (ms - last > (detail === 'reduced' ? 100 : 50) && canvas.getClientRects().length) {
        draw(ms/1000);
        last = ms;
      }
      requestAnimationFrame(frame);
    };
    draw(0);
    if (moving && !motion.matches) requestAnimationFrame(frame);
  };
  if (img.complete && img.naturalWidth) start();
  else img.addEventListener('load',start,{once:true});
}
