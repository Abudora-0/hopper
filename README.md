<div align="center">

<img src="public/hopper.svg" alt="Hopper logo" width="112" height="112">

# Hopper

When one AI account hits its limit, hop to the next one.

[![Website](https://img.shields.io/badge/website-hopperr.vercel.app-16111F?style=for-the-badge)](https://hopperr.vercel.app)
[![Download for Windows](https://img.shields.io/badge/download-Windows_setup-FF7A3D?style=for-the-badge)](https://hopperr.vercel.app/downloads/Hopper_0.2.2_x64-setup.exe)

[![Release](https://img.shields.io/badge/release-v0.2.2-2EE59D)](https://github.com/Abudora-0/hopper/releases)
![Platform](https://img.shields.io/badge/platform-Windows_10_%7C_11-6EA8FF)
![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-stable-B7410E?logo=rust&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![MIT license](https://img.shields.io/badge/license-MIT-FF7A3D)

[Website](https://hopperr.vercel.app) | [Docs](https://hopperr.vercel.app/docs) | [Build from source](#building-from-source)

<img src="site/img/app-claude.webp" alt="Hopper's main window showing four Claude accounts, two ready and two counting down" width="860">

</div>

<p align="center">
  <b>English</b> |
  <a href="docs/i18n/README.ur.md">اردو</a> |
  <a href="docs/i18n/README.hi.md">हिन्दी</a> |
  <a href="docs/i18n/README.es.md">Español</a> |
  <a href="docs/i18n/README.zh-CN.md">简体中文</a> |
  <a href="docs/i18n/README.ar.md">العربية</a> |
  <a href="docs/i18n/README.fr.md">Français</a> |
  <a href="docs/i18n/README.pt-BR.md">Português</a>
</p>

## What it does

Sometimes a chat stops with "you've reached your limit" while another of your accounts sits unused in a different browser profile. Hopper keeps a list of your Claude, ChatGPT and Gemini accounts. When one runs out, you mark it as resting, and Hopper opens the next ready account, already signed in. A desktop notification tells you when the resting one is back.

It can also help you move a piece of work from one assistant to another, using handoff packs, project briefs and a clipboard shortcut.

## Features

- A countdown on every resting account, saved as a clock time so it survives restarts
- Private spaces in Brave and Edge notice the limit message on Claude, ChatGPT and Gemini and start the cooldown for you
- Paste a limit message into **Limit hit** and Hopper reads the reset time from it
- A tray switcher and three global shortcuts you can change
- Each account can get its own private browser space, so you never log out and back in, and your browser's profile list stays clean
- Brave, Edge, Chrome and Firefox profiles are detected too, if you'd rather use your own
- Tags such as Study, Work and Personal, with filtering
- Your own providers, for any assistant that has a web address
- Handoff packs with routes, so long material can go to one assistant and code to another
- A markdown brief per project that goes at the top of every pack
- An optional browser view on `127.0.0.1` that installs as a PWA
- Export and import of your account list
- Light and dark themes, following Windows by default
- Updates itself from the website, automatically or after asking
- A short intro on first start
- A small sign-in window for a new account
- Private spaces can live on any drive, and can be trimmed without signing out

## How it works

<p align="center">
  <img src="docs/how-it-works.svg" alt="Each account lives in its own browser space. When one hits a limit, Hopper reads the reset time, opens the next ready account, and tells you when the first is ready again.">
</p>

1. Each account gets its own browser data folder, called a private space. Hopper opens your browser with that folder, on the provider's own site, so the account is already signed in.
2. In Brave and Edge spaces, a small extension watches the page for the limit message. When it sees one, it sends the reset time to Hopper on `127.0.0.1`. You can also press Limit hit and type or paste the time.
3. Hopper saves the reset as a clock time and sleeps until the next one is due. Then it sends the "ready again" notification, even if every window is closed.
4. Hop opens the next account that is not resting.
5. For a handoff, Hopper joins the project brief, the summary you copied and your next request into one prompt, copies it and opens the account you picked.

## Privacy

Hopper never reads, stores or automates passwords, cookies or tokens. You sign in once in each account's private space or browser profile, and the login stays there. Your data is one JSON file plus a folder of markdown briefs on your own computer.

The limit watcher in private spaces runs only on the provider's own site. It looks for the limit message, and the only thing it sends, to Hopper on `127.0.0.1`, is the reset time. Turn it off in **Settings > General**.

## Install

[Download the setup](https://hopperr.vercel.app/downloads/Hopper_0.2.2_x64-setup.exe) and run it. It installs for your user only, so it doesn't ask for admin rights.

The installer isn't code signed yet. If Windows SmartScreen stops it, choose **More info** and then **Run anyway**.

Hopper runs in the tray. Closing the window leaves it running, and you quit it from the tray menu.

From 0.2.0 on, Hopper checks [hopperr.vercel.app](https://hopperr.vercel.app) for a new version a little after it starts, then every few hours. By default it installs the update once Hopper's window is closed. Turn off **Install updates automatically** under **Settings > About** to be asked first. Updates are signed, and Hopper installs only ones signed with its own key. Version 0.1.0 can't update itself, so install 0.2.0 over it once.

## Using it

1. Add an account. Pick the provider and the browser, and keep **Private space for this account** selected. Hopper opens the sign-in page in a fresh space; sign in once and the space stays signed in.
2. Click an account's stone to open it, already signed in. Several accounts can be open at the same time.
3. When the provider says you've hit your limit, press **Limit hit** and choose when it resets, or paste the message. In a Brave or Edge private space, Hopper usually notices on its own.
4. Press **Hop**, or the global shortcut, to open the next ready account.

### Private spaces

A private space is a separate browser data folder Hopper keeps for one account, in `%LOCALAPPDATA%\app.hopper.desktop\spaces`. It opens as its own browser window, without your usual extensions and bookmarks, and never shows up in the browser's profile list. Deleting the account in Hopper deletes its space. Switching the account to another browser starts a new space, so you sign in again.

A new space doesn't have your saved passwords. Turn on Brave Sync (or your browser's own sync) in it, or add your password manager's extension once, and autofill works there too.

### Using your own browser profiles

You can pick one of your own profiles instead. A profile holds one login per site, so each account needs its own, with two exceptions:

- **Gemini**: Google lets one profile hold several Google accounts. Sign in to each of them once in the same profile, then give each Hopper account its place in Google's account list (1st, 2nd, and so on). Hopper opens `gemini.google.com/u/N/app` for it.
- **Firefox**: install the free [Open external links in a container](https://addons.mozilla.org/firefox/addon/open-url-in-container/) add-on, then give each account a container name. Hopper opens the account in that container, which keeps its own login, so one Firefox profile can hold many accounts.

### Handoff

Open **Handoff** from the left bar or the tray switcher.

1. Copy the summary request into the chat you're leaving.
2. Paste its reply back into Hopper.
3. Pick a route.
4. Say what the next assistant should do, if you want to.
5. Press **Hand off**.

Hopper copies the finished prompt and opens the right account. If you picked a project, its brief (goals, decisions and open questions) goes at the top.

### Global shortcuts

| Action | Default |
| --- | --- |
| Hop to next available | Ctrl + Alt + H |
| Open the switcher | Ctrl + Shift + H |
| Wrap copied reply as context | Ctrl + Alt + Shift + C |

You can change them in Settings. If another app already owns one, Settings marks it and asks for a different one. On Linux, global shortcuts don't work in Wayland sessions, so use the tray menu there.

### Browser view

Turn on **Settings > Browser view** to use Hopper in a browser tab or install it as a PWA. It is served only on `127.0.0.1` and needs a pairing link that Hopper opens for you.

## Where your data lives

| System | Path |
| --- | --- |
| Windows | `%APPDATA%\app.hopper.desktop` |
| Linux | `~/.local/share/app.hopper.desktop` |

`hopper.json` holds accounts and settings, and `briefs/` has one markdown file per project. To move your account list to another computer, use **Export accounts** and **Import accounts** in Settings.

## Why accounts don't open inside Hopper

Embedded webviews were looked at and dropped. Google blocks sign-in inside embedded app browsers, which would break Gemini and "Continue with Google". Logins would also move into Hopper's data folder, and each open account would add about 160 MB of memory.

## Building from source

You need Node.js with pnpm, stable Rust, and the [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your system.

```sh
pnpm install
pnpm tauri dev      # run with hot reload
pnpm test           # front-end tests
pnpm release        # builds the installer into releases/ and deletes the release build output
pnpm clean          # deletes all Rust build output
pnpm site:deploy    # copies the installer into site/ and deploys the landing page to Vercel
```

Rust build output grows quickly, so run `pnpm clean` when you're done for a while.

`pnpm release` signs the update with the key in `%USERPROFILE%\.tauri\hopper-updater.key` (or `TAURI_SIGNING_PRIVATE_KEY`) and writes `releases/latest.json`, which `pnpm site:deploy` publishes for installed copies to find. Keep a backup of that key: without it, installed copies can't update anymore. Make one with `pnpm tauri signer generate -w <path>`, and put its public key in `src-tauri/tauri.conf.json`.

The limit watcher's source is in `extension/`. Hopper builds it into the app and writes it into each Brave or Edge private space when it opens one.

`pnpm dev` on its own runs the UI in a browser with sample data and no desktop backend.

Windows builds an NSIS installer. Linux builds `.deb`, `.rpm` and AppImage packages, though there are no published Linux downloads yet.

The landing page is plain HTML, CSS and JavaScript in `site/`.

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to send one, and the [code of conduct](CODE_OF_CONDUCT.md) applies to everyone taking part. Please report security problems the way [SECURITY.md](SECURITY.md) describes.

## Disclaimer

Hopper is an independent project. It isn't affiliated with Anthropic, OpenAI or Google.

## License

Hopper is released under the [MIT License](LICENSE).
