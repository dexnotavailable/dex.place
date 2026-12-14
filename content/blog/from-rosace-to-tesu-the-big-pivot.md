---
title: From Rosace to Tesu: the big pivot
summary: Starting with a 21-room Blender-to-pixel prototype, why I threw out the room transitions to build one continuous world, and the pixel craft lessons that survived the rebuild.
date: 2026-12-10
sequence: 1
---

`dex.place` did not start as Tesu. Like most creative projects that end up looking tidy from the outside, the current world only exists because I built a completely different version first, hit its walls, and decided to start fresh with what I had learned.

## Where it began: the 21-room Rosace prototype

The first interactive version of the site was **Rosace** (still up and playable at [/world/](/world/)).

Rosace was built around a **21-room** layout powered by a Blender 3D-to-pixel rendering pipeline. On paper, the idea sounded clean: model spaces in 3D, bake stylized pixel backdrops out of Blender, stitch 21 rooms together with doors and transitions, and let visitors walk through the portfolio room by room.

Building it taught me a lot of the groundwork the site still relies on: how browser saves should behave, how to pair touch controls with keyboard play, how to pause the canvas smoothly when someone scrolls down to read the website, and how to wire real portfolio panels straight into interactive objects in the world.

<img src="/tesu/art/storr-crags/00.webp" width="456" height="256" alt="Pixel-art jagged moss-covered mountain spires from Tesu's upper crags." loading="lazy" decoding="async">

*Hand-tuned pixel crags in Tesu: trading rigid room cuts for one unbroken skyline.*

## Why I pivoted to Tesu

Once the 21 rooms started filling up, the seams began fighting the exact feeling I wanted the site to have:

- **Room transitions broke the spell.** Walking ten seconds and hitting a door cut made the world feel like a slideshow of boxes instead of a place with a real horizon.
- **The 3D-to-pixel pipeline was heavy to iterate on.** Changing the mood of one street meant re-lighting, re-baking, and re-exporting whole room passes in Blender instead of tuning silhouettes, colour ramps, and timing directly in the world.
- **Scale felt boxed in.** You could not stand on a cliff and actually look down at the harbour you were about to visit, or follow a paper talisman all the way from the clouds down to a lakeside jetty in one continuous shot.

So I made the call to pivot. Instead of patching 21 separate rooms forever, I built **Tesu** ([/tesu/](/tesu/)) from the ground up as **one continuous, hand-tuned pixel world**. One unbroken coordinate space connects Kagami's mirror lake to Gate Road, opens into the Ink Palace and Prize Court, drops past Shiraito's falls into Hoài Phố's lantern harbour, and rides a ropeway up into the cloud pillars of Shanshui.

Throwing away working code always hurts for a day. Keeping a prototype that fights your own vision hurts for months. Moving from Rosace to Tesu immediately made every new hour of work pay off twice as hard.

<img src="/art/parts/sky-hoaipho-tower/00.webp" width="791" height="404" alt="Pixel-art towering sunlit cloud bank painted for Tesu's harbour horizon." loading="lazy" decoding="async">

*Towering sunlit clouds over the eastern coast: the kind of open horizon a room-by-room layout never quite let breathe.*

## What the rebuild taught me about pixel craft

Starting over forced a much stricter set of rules for how every piece of art and UI on `dex.place` gets built:

- **One shared palette beats clever post-processing.** Giving the entire land a single set of curated ink, stone, paper, jade, vermilion, and gold ramps makes distant mountains, palace roofs, and lakeside piers feel like they belong to the same painting automatically.
- **Silhouettes carry readability.** Locking the canvas to crisp whole-pixel steps and separating foreground ink from mist-faded backdrops lets a visitor read where they can stand and where they can climb in half a second, with zero glowing tutorial arrows.
- **The world and the website belong to the same hand.** Keeping Rosace live at [/world/](/world/) beside Tesu at [/tesu/](/tesu/) is part of the point: a personal site does not have to pretend everything arrived finished on the first try. Showing the earlier prototype next to the continuous rebuild makes the craft behind the jump obvious the moment you step through both.
