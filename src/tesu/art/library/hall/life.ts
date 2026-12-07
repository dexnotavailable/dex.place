// The hall's life overhead (the hall loop, round 1; Dex 10-12 "a little more chaotic than usual but
// still absolutely readable"): strings of folded paper cranes hung from the Long Gallery's underside,
// and cloth streamers let down from its beam at different lengths, all high over the walk line and
// the services (their lowest points stay well above her head and every service's top), so the
// room is busy where the eye rests and quiet where she walks.

import { definePainter } from "../../painter.ts";
import { P } from "../../palette.ts";
import { HALL_LIGHT } from "./lights.ts";
import { M, LitField, clamp, cord, face, hash, mt, poly, rect, tn, vnoise, type At, type Ramp } from "./kit.ts";

export interface LifeP {
  /** Width (px) of the stretch; the anchor is its west end at the gallery's underside. */
  w: number;
  /** What hangs: [local x, "cranes" | "streamer", length (px), seed]. */
  hang: [number, "cranes" | "streamer", number, number][];
  at?: At;
  /** Animation frame (0..7) for live swaying paper cranes & billowing silk streamers (Round 25 P4). */
  frame?: number;
}

const CLOTH: Ramp[] = [M.verm, P.blue, M.gold, P.jade, P.paper];

export const life = definePainter<LifeP>("hall.life", {
  bounds(p) {
    let low = 0;
    for (const h of p.hang) low = Math.max(low, h[2]);
    return [-34, -4, p.w + 34, low + 26];
  },
  paint(c, p) {
    const lf = new LitField(HALL_LIGHT, p.at, 14);
    const f = (p.frame ?? 0) % 8;
    const phase = (f / 8) * Math.PI * 2;
    for (const [x, kind, len, sd] of p.hang) {
      if (kind === "cranes") {
        // a string of cranes swaying gently in room drafts, each folded bird turning softly
        const n = Math.max(4, Math.round(len / 13));
        const endSway = Math.sin(phase + sd * 0.7) * 3.8;
        cord(c, x, 0, x + 2 + endSway, len, 0, P.umber[2]!);
        for (let i = 0; i < n; i++) {
          const frac = i / n;
          const y = 8 + (i * (len - 8)) / n;
          const tw = Math.sin(sd * 3 + i * 1.7 + phase);
          const cx = x + 1 + frac * (2 + endSway) + Math.sin(phase + i * 0.9 + sd) * 1.1;
          const col: Ramp = hash(i, 1, sd) > 0.7 ? M.verm : hash(i, 2, sd) > 0.6 ? P.blue : M.paper;
          const k = clamp(lf.get(cx, y).k, 0.3, 1.1);
          const wing = 4 + Math.abs(tw) * 2.4;
          poly(c, [cx - 5, y + 1, cx + 5, y - 1, cx + 7, y - 4, cx + 3, y + 1, cx - 1, y + 3], (X, Y) => mt(col, face(k, -1) * 0.95, X, Y, 0.0, 0.85));
          poly(c, [cx - 2, y, cx + 2, y, cx + tw * 2.2, y - wing], (X, Y) => mt(col, face(k, -1, 0, -0.6) * 1.05, X, Y, 0.0, 0.85));
        }
        // small swaying tassel at the bottom
        rect(c, x + 1 + endSway, len, x + 3 + endSway, len + 6, (X, Y) => tn(M.verm, 0.4, X, Y, 0));
      } else {
        // a streamer: a long narrow strip of silk rippling & curling smoothly in the hall drafts
        const col = CLOTH[Math.floor(hash(sd, 1, 7) * CLOTH.length)]!;
        const w = 8 + Math.round(hash(sd, 2, 7) * 7);
        rect(c, x - w - 12, 0, x + w + 14, len + 8, (X, Y, lx, ly) => {
          const t = ly / len;
          if (t > 1.05) return 0;
          const sway = Math.sin(t * 4.2 - phase + sd) * 5.2 * t + t * t * (3.5 + Math.sin(phase + sd) * 2.2);
          const u = (lx - x - sway) / w;
          const twist = Math.cos(t * 2.6 - phase * 0.5 + sd * 2);
          const hw = 0.6 + 0.4 * Math.abs(twist);
          if (Math.abs(u) > hw) return 0;
          if (t > 0.94 && Math.abs(u) < (t - 0.94) * 8 * hw) return 0;
          const k = clamp(lf.get(lx, ly).k, 0.25, 1.1);
          const back = twist < 0 ? 0.28 : 0;
          const edge = Math.abs(u) > hw - 0.18 ? 0.1 : 0;
          const band = Math.abs(((t * 5) % 1) - 0.5) < 0.04 ? -0.15 : 0;
          return mt(col, face(k, -1, u * 0.5, 0) * (0.85 - back) - edge - band + vnoise(lx * 0.3, ly * 0.1, sd) * 0.05, X, Y, 0.05, 0.9);
        });
        rect(c, x - w - 1, -2, x + w + 1, 3, (X, Y) => tn(M.gold, 0.45, X, Y, 0));
      }
    }
  },
});
