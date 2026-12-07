// The Prize Court's panels (GDK 5.1): the Prize Board (one plaque per real product, from the
// website's own downloads data, the same list /downloads/ shows), the phone warning asked in
// the board's own panel, and the note after a bout, "it's in your downloads", drawn as a slip
// of Bao's paper with the product, version, size, checksum, the docs and a plain link.

import { downloads, formatBytes, type DownloadEntry } from "../../site/data/downloads.ts";
import { boutFor, type Prize } from "../court.ts";
import { el, type PanelSpec, type Panels } from "./panels.ts";

/**
 * Whether this is a Windows PC, from the platform (never the pointer), so iPads with a
 * trackpad and Samsung DeX still count as not-a-PC.
 */
export function isWindowsPC(): boolean {
  const uad = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  if (uad?.platform) return uad.platform === "Windows";
  const ua = navigator.userAgent;
  return /Windows NT/.test(ua) && !/Windows Phone|Xbox/.test(ua);
}

/** Starts a file download. Call it synchronously inside the input event that earned it. */
export function startDownload(href: string): void {
  const a = document.createElement("a");
  a.href = href;
  a.download = href.split("/").pop() ?? "";
  a.rel = "noopener";
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
}

const link = (href: string, text: string, cls = ""): HTMLAnchorElement => {
  const a = el("a", cls, text);
  a.href = href;
  return a;
};

function facts(e: DownloadEntry): HTMLElement | null {
  const f = e.file;
  if (!f) return null;
  return el("p", "meta", `Version ${f.version} · ${formatBytes(f.bytes)} · ${f.platform}`);
}

/** The Prize Board: pick a prize, and Bao strikes the gong. */
export function prizeBoard(summon: (p: Prize) => void): PanelSpec {
  return {
    title: "The Prize Board",
    look: "board",
    body(b, panels) {
      b.append(el("p", "lede", "Pick a prize. Bao strikes the gong, its champion comes out, and your last hit brings the prize home."));
      const list = el("ul", downloads.length === 1 ? "notices plaques single" : "notices plaques");
      for (const e of downloads) {
        const bout = boutFor(e.id);
        const li = el("li", "notice plaque");
        li.append(el("h3", "", e.name));
        // the main action first, so it shows without scrolling on a short screen
        if (bout) {
          const label = bout.file
            ? (e.installedBy ? `Install (through ${bout.owner.name})` : "Install")
            : "Challenge champion";
          const go = el("button", "btn big", label);
          go.type = "button";
          go.addEventListener("click", () => {
            if (bout.file) pick(bout, b, panels, summon);
            else {
              panels.close();
              summon(bout);
            }
          });
          li.append(go);
        }
        const meta = facts(e);
        if (meta) li.append(meta);
        if (!e.installedBy) for (const n of e.notes) li.append(el("p", "meta", n));
        list.append(li);
      }
      b.append(list);
      b.append(el("p", "foot", "Every file is also on the website below: ", link("/downloads/", "Downloads", "plain")));
    },
  };
}

/** A pick: on anything but a Windows PC, ask first, in the board's own panel. */
function pick(prize: Prize, b: HTMLElement, panels: Panels, summon: (p: Prize) => void): void {
  const go = (): void => {
    panels.close();
    summon(prize);
  };
  const f = prize.file;
  if (!f || isWindowsPC()) return go();
  b.replaceChildren();
  b.append(el("p", "lede", "This download is PC only, continue to boss?"));
  b.append(el("p", "", `${prize.owner.name} is a ${f.platform} program. The file will land in this device's downloads; open dex.place on your PC to install it.`));
  const yes = el("button", "btn big", "Yes, to the boss");
  yes.type = "button";
  yes.addEventListener("click", go);
  const no = el("button", "btn", "No");
  no.type = "button";
  no.addEventListener("click", () => panels.close());
  b.append(yes, no);
  yes.focus();
}

/** Floating imperial YUKI snow-seal crest for the box-free celebration card. */
function victoryCrest(label: string): HTMLElement {
  const wrap = el("div", "victory-crest");
  wrap.setAttribute("aria-hidden", "true");
  wrap.innerHTML = `<svg viewBox="0 0 48 48" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="24" cy="24" r="19" stroke="#f3bd41" stroke-width="1.5" stroke-opacity="0.72"/><path d="M24 7L28.5 19.5L41 24L28.5 28.5L24 41L19.5 28.5L7 24L19.5 19.5L24 7Z" fill="#f3bd41" fill-opacity="0.92"/><circle cx="24" cy="24" r="4.5" fill="#18121f"/></svg>`;
  wrap.append(el("span", "victory-tag", label));
  return wrap;
}

/** The note after the bow: a sleek, box-free floating celebration card. */
export function celebrationNote(prize: Prize): PanelSpec {
  const f = prize.file;
  if (!f) {
    const href = prize.website ?? prize.owner.guide ?? "/downloads/";
    const host = (() => { try { return new URL(href).host; } catch { return href; } })();
    return {
      title: "Champion bested",
      look: "slip",
      body(b) {
        b.classList.add("victory-body");
        b.append(victoryCrest(`${prize.owner.name} · Victory`));
        b.append(el("p", "lede", `Bao strikes the victory gong. ${prize.owner.name} awaits at its official home — ready for Windows or web.`));
        const visit = link(href, `Open ${host}`, "btn big victory-cta");
        visit.target = "_blank";
        visit.rel = "noopener noreferrer";
        b.append(visit);
        b.append(el("p", "foot", link("/downloads/", "Downloads", "plain"), " · ", link(`/${prize.owner.id}/`, `About ${prize.owner.name}`, "plain")));
      },
    };
  }
  return {
    title: "It's in your downloads",
    look: "slip",
    body(b) {
      b.classList.add("victory-body");
      b.append(victoryCrest(`${prize.owner.name} ${f.version}`));
      b.append(el("p", "lede", `${prize.owner.name} ${f.version} · ${formatBytes(f.bytes)} · ${f.platform}`));
      if (prize.picked.id !== prize.owner.id) {
        b.append(el("p", "", `${prize.picked.name} installs through ${prize.owner.name}: run it and pick ${prize.picked.name}.`));
      }
      if (!isWindowsPC()) b.append(el("p", "", `This file is for a ${f.platform} PC. Open dex.place on your PC to install it.`));
      const again = link(f.href, "Download again", "btn big victory-cta");
      again.download = f.href.split("/").pop() ?? "";
      b.append(again);
      const steps = prize.owner.steps ?? [];
      if (steps.length) {
        const ol = el("ol", "steps");
        for (const s of steps) ol.append(el("li", "", el("strong", "", `${s.title}:`), ` ${s.text}`));
        b.append(ol);
      }
      if (prize.owner.caveat) b.append(el("p", "meta", prize.owner.caveat));
      const sum = el("code", "sum", f.sha256);
      b.append(el("p", "meta", "SHA-256: ", sum));
      // a product with its own page carries its install guide there (YUKI: /yuki/#install), else the site's docs
      const docs = prize.owner.guide ? [link(`${prize.owner.guide}#install`, "Install guide", "plain")] : [link("/docs/", "Docs", "plain")];
      b.append(el("p", "foot", ...docs, " · ", link("/downloads/", "Downloads", "plain")));
    },
  };
}
