---
title: YUKI overview
summary: What YUKI is, what it can do on your PC, and where your chats go.
group: yuki
order: 1
placeholder: false
---

YUKI is a local-first AI workspace for Windows. You talk to Yuki in a chat, and she can work directly on your PC or hand long jobs to helper agents while she stays responsive in the conversation.

YUKI replaces dexCode and dexClient. Both are retired, and YUKI installs on its own with a single setup file — there is no separate launcher to install first. Its main home is [yukiai.app](https://yukiai.app).

> [!IMPORTANT]
> YUKI can work with full access to your PC when you ask: opening apps, reading and editing files, automating the browser, and running commands.

## Getting it

YUKI's installer, auto-updates, and setup live directly on [yukiai.app](https://yukiai.app). Visit [yukiai.app](https://yukiai.app) to download YUKI for Windows or use it on the web. [Installing YUKI](/docs/installing-yuki/) summarizes Windows install notes and uninstall locations.

## What it includes

| Part | What it means |
|---|---|
| Built-in creative studios | Dex Browser, Paint, Video Editor, 3D/VRM, and a DAW live alongside chat in the same workspace. |
| Library and Flows | An Eagle-style Library with Undo keeps generated files and references organized, and Flows chains repeatable steps together. |
| Any task on your PC | Files, the shell, desktop apps, and the built-in browser, with helper agents handling longer background jobs. |
| Local and cloud models | Run local models on your own PC for free forever, or use cloud models when you want extra speed or reach. |
| Folders, search and voice | Organize chats into folders, search across past conversations, talk by voice, or connect from the Android companion and [YUKI on the web](/yuki/app/). |

## Credit packs

Running models on your own PC is free forever. For cloud usage, [yukiai.app/#packs](https://yukiai.app/#packs) offers pay-once credit packs via PayPal with no subscriptions:

| Pack | First purchase | Top-up | Credits | Typical agent work |
|---|---|---|---|---|
| Standard | $10 once | $5 | 5,000 | ~6 h |
| Pro | $25 once | $20 | 23,000 (+15%) | ~26 h |
| Ultra | $55 once | $50 | 65,000 (+30%) | ~75 h |

Your first purchase includes YUKI for PC. Credits last 12 months from purchase. Sales are final; this doesn't take away a right that the law of your country gives you and that can't be excluded. Questions about orders or billing go to [dex@yukiai.app](mailto:dex@yukiai.app).

## Where your chats go

YUKI runs on your PC, and your chats stay there unless you pick a cloud model. When you use a cloud model, the request leaves your PC for processing; local chats and files stay on your machine.

## Where things go

| What | Where |
|---|---|
| The YUKI app | `%LOCALAPPDATA%\Programs\YUKI` |
| Your chats, memory and settings | `%LOCALAPPDATA%\YUKI` |
| A note of where that folder is | `%APPDATA%\YUKI` |

Your chats and settings aren't kept in the app's folder, so updating or removing the app leaves them in place. [Uninstalling](/docs/installing-yuki/#uninstalling) says how to remove them too.
