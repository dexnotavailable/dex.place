---
title: How the world moves and breathes
summary: A plain-English look at Tesu's six depth layers, razor-sharp pixel art, live water reflections, swaying lanterns, drifting fog, and staying at 60 FPS in a browser.
date: 2026-12-12
sequence: 3
---

The hardest part of making a side-scrolling pixel world is stopping it from looking like a flat sticker sheet. You can paint nice buildings and nice rocks, put them on a screen, and still end up with something that feels dead the second the camera starts scrolling.

Most of the visual work in [Tesu](/tesu/) goes into the spaces *between* the buildings (depth, air, light, water, and motion), while keeping the whole thing crisp and light enough to run smoothly inside a normal browser tab.

## Six layers of depth

Instead of painting one flat background, Tesu splits the world into **six depth planes** stacked from horizon to foreground:

- **Sky:** Slow-drifting cloud banks and distant floating islands that barely budge as you run.
- **Far mountains:** Pale, mist-faded silhouettes sitting way back in the haze.
- **Mid-distance ridges and towers:** Moving at a gentle pace with softer contrast so they frame the skyline without competing with the ground.
- **Near backdrop:** Arches, distant pavilions, and cliff faces right behind the road.
- **The play plane:** The ground under Zhusha's feet, the characters, the doors, and the props you can hit or use, painted at full crisp contrast.
- **Foreground silhouettes:** Dark inked branches, posts, and stone rails that glide slightly faster than the camera, framing the edges of the lens like a film camera tracking through a real street.

As you walk from left to right, each layer scrolls at its own speed and picks up a little more sky haze the farther back it sits. Your eye reads distance instantly without needing heavy 3D geometry.

<img src="/art/parts/sky-cumulus-hero/00.webp" width="946" height="498" alt="Layered pixel-art cumulus clouds painted in warm sunlight cream and cool shadow blue." loading="lazy" decoding="async">

*Sky-plane cumulus clouds: painted in flat pixel steps so they stay bright and readable behind the darker foreground silhouettes.*

## Keeping every pixel razor sharp

Nothing ruins pixel art faster than soft browser blurring. When a canvas stretches unevenly across different screen sizes, crisp edges turn mushy, rooflines shimmer while moving, and thin lines blink in and out.

Tesu keeps its art locked to clean whole-pixel steps so stonework, roof tiles, and character outlines stay sharp whether you are on a laptop, a wide desktop monitor, or a phone. Even when the camera zooms way out for a big vista (like the wide pull-back over Kagami's lake or riding the ropeway up into Shanshui), the world scales carefully so tiny details hold their shape instead of dissolving into noisy speckles.

## Water, lanterns, and living weather

Once the layers sit cleanly, the small moving pieces bring the world to life:

- **Real-time water reflections.** Stand on Kagami's jetty or cross Hoài Phố's harbour and the lake reflects the sky, cliffs, lanterns, and Zhusha herself, broken gently by moving ripples and foam rings that tuck cleanly behind rocks at the waterline.
- **Swaying lanterns and drifting motes.** Warm paper lanterns swing lightly in the harbour breeze, dust motes float inside sunlit shafts in the Hall of Works, and white spray rolls continuously off Shiraito's waterfalls.
- **Shifting atmosphere.** As you travel from western lake to palace hall to lantern harbour to misty mountain pass, the sky tint, fog density, and ambient sound crossfade smoothly with where you are standing. There are no abrupt switches; the air simply warms or cools as you walk.

<img src="/art/parts/palace-terrace-m/00.webp" width="1008" height="356" alt="Pixel-art moss-draped stone terrace wall and carved balustrade from Tesu's palace cliffs." loading="lazy" decoding="async">

*Stonework and moss from the palace terrace: bold dark-and-light shapes keep the playable ground instantly separate from the softer mist behind it.*

## Staying smooth at 60 FPS in a browser

A portfolio world only works if anyone can open a link and play right away: no giant download, no spinning fan, and no stutter on a mid-range laptop or phone.

To hold a steady **60 frames per second**, Tesu pre-bakes its painted scenery chunks in background workers as you approach them instead of repainting thousands of tiny strokes every frame. The foreground only animates what actually needs to move right now: Zhusha, nearby characters, water ripples, mist bands, sparks, and lanterns. And if your device has **Reduced Motion** turned on, the world automatically calms down screen shakes and heavy camera swings so it stays comfortable to watch.

That balance of painted atmosphere on top and frugal frame budgets underneath is what lets the world feel big without ever feeling sluggish.
