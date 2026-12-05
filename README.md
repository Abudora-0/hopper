# Hopper

Hopper keeps track of your Claude, ChatGPT and Gemini accounts. When one hits its usage limit, you mark it as resting and Hopper opens the next ready account in its own browser profile. It tells you when a resting account is ready again.

It also helps you carry work from one assistant to another with handoff packs, project briefs and a clipboard shortcut.

## Privacy

- Hopper never reads, stores or automates passwords, cookies or tokens.
- You sign in once inside each browser profile, and your logins stay there.
- Nothing leaves your computer. Your data is one JSON file plus a folder of markdown briefs.

## Install

On Windows, run `Hopper_<version>_x64-setup.exe`. It installs for your user only, so it doesn't need admin rights.

Hopper runs in the tray. Close the window and it keeps running; quit it from the tray menu.

## Using it

1. **Add an account:** pick the provider and the browser, then a browser profile. Every account needs its own profile, because a profile holds one login per site. Pick a profile you're already signed in to, or choose **New profile for this account**: Hopper makes an empty profile and opens the provider in it, and you sign in there once with that account's email. Brave, Edge, Chrome and Firefox profiles are detected automatically.
2. **Open an account:** click its stone to open the provider's site in that profile.
3. **Mark a limit:** when a provider says you've hit your limit, press **Limit hit** and choose when the account resets. It shows as resting with a countdown.
4. **Hop:** press **Hop** or the global shortcut to open the next ready account.

### Handoff

Open **Handoff** from the left bar or the tray switcher.

1. Copy the summary request into the chat you're leaving.
2. Paste its reply back into Hopper.
3. Pick a route, for example long material goes to Gemini.
4. Optionally, say what the next assistant should do.
5. Press **Hand off**.

Hopper copies the finished prompt and opens the right account. Each project's brief (goals, decisions, open questions) goes at the top of every pack.

### Global shortcuts

| Action | Default |
| --- | --- |
| Hop to next available | Ctrl + Alt + H |
| Open the switcher | Ctrl + Shift + H |
| Wrap copied reply as context | Ctrl + Alt + Shift + C |

To change a shortcut, go to Settings. If another app already uses one, Settings marks it and asks you to pick a different one. On Linux, global shortcuts don't work in Wayland sessions; use the tray menu instead.

### Browser view

Turn on **Settings > Browser view** to use Hopper in a browser tab or install it as a PWA. It is served only on `127.0.0.1` and needs a pairing link that Hopper opens for you.

## Where your data lives

| | Path |
| --- | --- |
| Windows | `%APPDATA%\app.hopper.desktop` |
| Linux | `~/.local/share/app.hopper.desktop` |

`hopper.json` holds accounts and settings, and `briefs/` holds one markdown file per project. To move your account list between computers, use **Export accounts** and **Import accounts** in Settings.

## Not planned

**Opening accounts inside Hopper** (embedded webviews) was looked at and dropped:

- Google blocks sign-in inside embedded app browsers, so Gemini and "Continue with Google" logins would fail.
- Logins would live in Hopper's data folder instead of your own browser profiles.
- Each open account would add about 160 MB of memory.

## Building from source

You need Node.js with pnpm, Rust (stable), and the [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your system.

```sh
pnpm install
pnpm tauri dev      # run with hot reload
pnpm test           # front-end tests
pnpm release        # builds the installer into releases/ and deletes the release build output
pnpm clean          # deletes all Rust build output
```

Rust build output grows quickly, so run `pnpm clean` when you're not actively working on Hopper.

`pnpm dev` alone runs the UI in a browser with sample data, without the desktop backend.

Windows builds an NSIS installer. Linux builds `.deb`, `.rpm` and AppImage packages.
