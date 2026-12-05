---
title: Installing YUKI
summary: Where to download YUKI, what Windows may show on first install, and how to uninstall it cleanly.
group: yuki
order: 2
placeholder: false
---

YUKI's installer, setup flow, and automatic updates live directly on [yukiai.app](https://yukiai.app).

## Download

Download YUKI straight from [yukiai.app](https://yukiai.app). The Windows installer is built for Windows 10 or 11 (64-bit) on a personal PC, installs per user with no admin prompt, and keeps itself up to date after first install.

If your browser holds the download because the installer isn't code-signed yet, choose the browser's keep/allow option from its downloads list.

## Run the setup

On first install, Windows SmartScreen may show a blue box saying **Windows protected your PC**. That happens for unsigned Windows apps and only appears the first time you install:

1. Click **More info**.
2. Confirm the file name and **Publisher: Unknown publisher**.
3. Click **Run anyway**.

If Windows Security has **Smart App Control** set to **On**, Windows blocks unsigned installers until a build is signed — don't disable your security settings; email [dex@yukiai.app](mailto:dex@yukiai.app).

## Uninstalling

Open Windows Settings, then **Apps**, then **Installed apps**. Find **YUKI** and choose **Uninstall**.

This removes the app from `%LOCALAPPDATA%\Programs\YUKI` while keeping your chats and settings intact. To remove your local data as well, delete these folders after uninstalling:

| What | Where |
|---|---|
| Your chats, memory and settings | `%LOCALAPPDATA%\YUKI` |
| A note of where that folder is | `%APPDATA%\YUKI` |

## Questions

If Windows Security flags a false positive or you run into an install snag, send a screenshot to [dex@yukiai.app](mailto:dex@yukiai.app).
