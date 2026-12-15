// The hand-off into the game: today's opening, started from the one event the page column sends.
//
// The website's side (motion/column.ts) ends at `dex:enter` with which way the visitor came in
// ("continue" at the top, the corner ofuda, back up from the website, or the jetty at the bottom). This file
// is the opening's side of that seam (the opening director's): it plays the opening (src/tesu/opening/: the
// conductor, Track 1, the heard clock, the bars and the captions) in the game screen. Ways 1-3 play the fall from
// T 0 (the paper the press's gust took falls back down through the sky to her); way 4, which already drifted the
// ofuda into the jetty scene, starts on bar 6 at the jetty, the paper coming in from the right to her catch.
//
// It also owns the opening's audio before the press: the AudioContext is made once "dex" has written itself
// (motion/quiet.ts: nothing heavy while the mark draws), suspended and silent, so Track 1's first piece decodes while
// the world loads, and any gesture on the page wakes it quietly.

import { BEATS } from "../../tesu/opening/beats.ts";
import { startT } from "../../tesu/opening/timeline.ts";
import { Conductor, makeAudio, readOpeningNote, type OpeningLink, type PaperFrom } from "../../tesu/opening/conductor.ts";
import { Track1 } from "../../tesu/opening/track.ts";
import { afterMark, isScrolling, whenScrollIdle } from "./quiet.ts";

export type Way = "continue" | "corner" | "top" | "bottom";

export interface EnterDetail {
  way: Way;
  /** The page's ofuda at the press (ways 1-3: the world takes it over where it hangs; conductor.ts PaperFrom). */
  paper?: PaperFrom | null;
}

/** The event the website sends when the visitor goes into the game (on `document`). */
export const ENTER_EVENT = "dex:enter";

interface PlayableWorld {
  play?(link?: OpeningLink): void;
}

export interface OpeningHook {
  /** Inside any user gesture: wakes the audio, silently. */
  unlock(): void;
  /** The opening's own pieces are in (Track 1's first piece decoded, or no audio at all). */
  ready(): boolean;
  /** The website covers the game screen (the opening and its music hold until it is back in view). */
  covered(on: boolean): void;
  /** The opening is running (from the press to the hand-back). */
  running(): boolean;
}

export function initOpening(opts: { reduced: MediaQueryList; world: () => PlayableWorld | null }): OpeningHook {
  const root = document.documentElement;
  let audio: AudioContext | null = null;
  let track: Track1 | null = null;
  let trackIn = false;
  let breathTimer = 0;
  let repeatCached: boolean | null = null;
  const wakeNow = (): void => {
    clearTimeout(breathTimer);
    breathTimer = 0;
    if (repeatCached === null) repeatCached = readOpeningNote().seen > 0;
    if (audio || trackIn) return;
    audio = makeAudio();
    track = audio ? new Track1(audio, audio.destination) : null;
    trackIn = !track;
    void track?.aReady.then(() => { trackIn = true; }, () => { trackIn = true; });
  };
  const wakeWhenCalm = (): void => {
    if (audio || trackIn) return;
    if (root.hasAttribute("data-moving") || isScrolling(350)) {
      void whenScrollIdle(350).then(wakeWhenCalm);
      return;
    }
    wakeNow();
  };
  const wake = (): void => {
    if (audio || trackIn) return;
    // Always respect the calm breath window (never bypass it when landing on a fragment scroll like /#projects,
    // which otherwise stalls cold scroll on a synchronous AudioContext init); world mount/warm still wakes at once.
    const deepCovered = !!location.hash && location.hash !== "#world" && window.scrollY > 100;
    const breathMs = deepCovered ? 6500 : 2500;
    if (!breathTimer) {
      breathTimer = window.setTimeout(() => { breathTimer = 0; wakeWhenCalm(); }, breathMs);
    }
  };
  const wakeAfterIdle = (): void => {
    clearTimeout(breathTimer);
    breathTimer = 0;
    void whenScrollIdle(350).then(wakeWhenCalm);
  };
  document.addEventListener("dex:world", wakeAfterIdle);
  document.addEventListener("dex:warmworld", wakeAfterIdle);
  document.addEventListener("dex:loadworld", wakeAfterIdle);
  document.addEventListener("dex:jettywarm", (e) => { if ((e as CustomEvent<boolean>).detail) wakeAfterIdle(); });
  void afterMark().then(wake);
  let conductor: Conductor | null = null;

  document.addEventListener(ENTER_EVENT, (e) => {
    if (conductor) return;
    wakeNow();
    const way = (e as CustomEvent<EnterDetail>).detail?.way ?? "continue";
    const paperFrom = (e as CustomEvent<EnterDetail>).detail?.paper ?? null;
    if (audio && audio.state === "suspended") void audio.resume();
    const repeat = repeatCached ?? (readOpeningNote().seen > 0);
    const c = new Conductor(audio, track, { doc: document, reduced: opts.reduced.matches, repeat, way, paperFrom });
    conductor = c;
    // (tools and checks read the running opening and the way in here)
    Object.assign(window, { __dexOpening: c, __dexWay: way });
    root.classList.add("op-run", "op-cine");
    c.start();
    opts.world()?.play?.(c);
    c.onFrame = (T) => {
      if (T >= BEATS.her.drop1) root.classList.remove("op-cine");
    };
    void startT;
    // the keyboard goes into the world (motion/world.ts)
    document.dispatchEvent(new CustomEvent("dex:toworld"));
  });

  return {
    unlock: () => {
      wakeNow();
      if (audio && audio.state === "suspended") void audio.resume();
    },
    ready: () => trackIn,
    covered: (on) => conductor?.setCovered(on),
    running: () => !!conductor && !conductor.finished,
  };
}
