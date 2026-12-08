// Drifting particles at three depths (A.1): motes of mist and pollen in the light, petals
// where blossom grows. Each depth wraps in a box around the camera in its own plane
// coordinates, so they parallax with their plane and never run out.

import type { WorldRenderer } from "../../world/render/renderer.ts";
import { planeXfInto, type CamState, type PlaneXf } from "./view.ts";

export interface MoteKind {
  /** Colours to pick from (0..1 rgb). */
  colours: [number, number, number][];
  /** Particles per depth. */
  count: number;
  /** Drift in plane px per second (x, y) and a sway. */
  drift: [number, number];
  sway: number;
  /** Size in px at play zoom: 1 for motes, 2 for petals. */
  size: number;
}

interface Mote {
  x: number;
  y: number;
  ph: number;
  c: number;
}

const BOX_W = 2400, BOX_H = 1300;
const HALF_W = BOX_W * 0.5, HALF_H = BOX_H * 0.5;
const WRAP_W = BOX_W * 1.5, WRAP_H = BOX_H * 1.5;

export class Motes {
  private layers: { rate: number; motes: Mote[] }[];
  private layerByRate = new Map<number, { rate: number; motes: Mote[] }>();
  private xfBuf: PlaneXf = { s: 1, g: 1, offX: 0, offY: 0 };
  kind: MoteKind;
  constructor(kind: MoteKind, rates: number[] = [0.6, 1, 1.3]) {
    this.kind = kind;
    let seed = 1234567;
    const rnd = (): number => {
      seed = (seed * 1103515245 + 12345) >>> 0;
      return seed / 4294967296;
    };
    this.layers = rates.map((rate) => ({
      rate,
      motes: Array.from({ length: kind.count }, () => ({ x: rnd() * BOX_W, y: rnd() * BOX_H, ph: rnd() * 6.28, c: Math.floor(rnd() * 8) })),
    }));
    for (const l of this.layers) this.layerByRate.set(l.rate, l);
  }

  update(dt: number): void {
    const k = this.kind;
    const dx0 = k.drift[0], dy0 = k.drift[1], sway = k.sway, swayHalf = sway * 0.5;
    const layers = this.layers;
    for (let li = 0; li < layers.length; li++) {
      const motes = layers[li]!.motes;
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i]!;
        const ph = m.ph + dt * (0.6 + (m.c % 3) * 0.2);
        m.ph = ph;
        m.x += (dx0 + Math.sin(ph) * sway) * dt;
        m.y += (dy0 + Math.cos(ph * 0.7) * swayHalf) * dt;
      }
    }
  }

  /** Draws the depth with this rate (screen-space quads through the sprite renderer's rect path). */
  draw(r: WorldRenderer, cam: CamState, rate: number): void {
    const l = this.layerByRate.get(rate);
    if (!l) return;
    const xf = planeXfInto(cam, rate, this.xfBuf);
    // the box is centred on the camera in plane px
    const cx = cam.cx * rate, cy = cam.cy * rate;
    const g = xf.g, offX = xf.offX, offY = xf.offY;
    const size = Math.max(1, Math.round(this.kind.size * Math.min(1.5, g)));
    const colours = this.kind.colours, nCols = colours.length;
    const camW4 = cam.W + 4, camH4 = cam.H + 4;
    const near = rate > 1;
    const yCut0 = cam.H * 0.56, yCut1 = cam.H * 0.68, invCut = 1 / (yCut1 - yCut0);
    const motes = l.motes;
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i]!;
      const px = cx + ((((m.x - cx) % BOX_W) + WRAP_W) % BOX_W) - HALF_W;
      const py = cy + ((((m.y - cy) % BOX_H) + WRAP_H) % BOX_H) - HALF_H;
      const fx = Math.round(px * g + offX), fy = Math.round(py * g + offY);
      if (fx < -4 || fy < -4 || fx > camW4 || fy > camH4) continue;
      // Keep foreground ("near", rate > 1) motes softly in the upper sunlit air so zero stray 1px specks
      // ever stamp onto dark foreground foliage mounds & shadowed shore banks along the bottom edge.
      let shoreFade = 1;
      if (near) {
        if (fy >= yCut1) continue;
        if (fy > yCut0) shoreFade = (yCut1 - fy) * invCut;
      }
      const tw = (0.28 + 0.26 * Math.sin(m.ph * 1.7)) * shoreFade;
      if (tw < 0.04) continue;
      const col = colours[m.c % nCols]!;
      r.rect(fx, fy, size, size, col, 1, tw, true);
    }
  }
}
