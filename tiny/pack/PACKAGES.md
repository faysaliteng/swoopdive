# What a package of SwoopDive has to look like

The versions with Electron that people have (0.12.4 and 0.12.5) bring themselves to the newest release of GitHub. Their part of that cannot be changed any more, so a release has to fit them. This is what they look for. `tiny/pack` makes packages that fit, `tiny/pack/test` proves it, and `tiny/crates/update` asks for the same things, so the next version can come the same way.

## The release

- Its tag is `v` and the version (`v0.13.0`), and it is GitHub's "latest": no draft and no prerelease. The version is higher than the one that runs.
- Each file has exactly this name, and is smaller than 1.5 GB:

| For | File |
|---|---|
| Mac | `SwoopDive-<version>-mac-arm64.dmg`, `SwoopDive-<version>-mac-x64.dmg` |
| Windows | `SwoopDive-<version>-win-x64.exe`. **Windows on ARM takes this one too.** Versions without Electron ask for `SwoopDive-<version>-win-arm64.exe` there |
| Linux | `SwoopDive-<version>-linux-amd64.deb`, `-linux-arm64.deb`, `-linux-x86_64.AppImage`, `-linux-arm64.AppImage` |

- `SHA256SUMS.txt` has one line for each: 64 hex digits, two blanks, the name. Without it, or when it differs from the checksum that GitHub itself gives for the file, nothing is fetched. So it is made last, after every file is signed.

## Mac

- The disk image has one real `.app` at its top, and no second one. A link to `/Applications` may be there.
- `CFBundleIdentifier` is `com.akronlogic.swoopdive`, `CFBundleShortVersionString` is the version, and `LSMinimumSystemVersion` (13.3) is not above the user's macOS. On an older one 0.12.4 says "needs macOS 13.3 or later" and stays as it is.
- `codesign --verify --deep --strict` accepts it. Is the version that runs signed with a certificate, the new one has to have the same team.
- The old version swaps the two apps and opens the new one without any words behind it (`open -n`). **Within 40 seconds the new one writes the file `~/Library/Application Support/SwoopDive/update/started`.** If it does not, and does not run any more either, the old one is put back. **A new version that hangs is left alone by the versions that are out**, for as long as its process runs. So the new one sees to that itself: it writes the file only when its web view, its engine and the app in it have come up (`update::call("settle")`), and when the engine has not come up 28 seconds after the start, it ends itself (`swap::end_unless`), and the old one is back.

## Windows

- The installer is started with `--updated` and nothing else, without administrator rights, and the old version ends itself right after that. The installer waits for the programs in its folder and closes what is left.
- It finds the folder in `HKCU\Software\27462281-67bd-5daf-9228-d21950d06588`, `InstallLocation`. The program is `SwoopDive.exe` in it, as before.
- The entry in "Apps", the shortcuts with their id for the taskbar, and the value `com.akronlogic.swoopdive` for the start at login (`"<program>" --hidden`) are those of the old version, not second ones.
- When the new version ends without having said that it runs, the installer itself puts the old one back. One that hangs ends itself, as on the Mac.
- What the installer did, step by step and with times, is in `%TEMP%\swoopdive-setup.log`. After an update it asks and tells nothing in windows of its own before the version that was there is open again.
- WebView2 is looked for before anything is changed. If it is missing, the installer fetches it from Microsoft. If that fails, it ends with 3, and the version that was there is opened again. The other ends: 4 it is still in use, 5 the files could not be written, 6 the new version did not start.
- The package for the Store cannot do that. There the app looks for WebView2 itself at its start (`setup::before_start`).

## Linux

- The AppImage is one file. The old version renames the new one into its place and starts it with its own words (`--ozone-platform=x11`, `--no-sandbox` and `--hidden` can be among them). **An old version does not take it back when it does not start**, so `AppRun` looks for the system's libraries first and says which line installs them.
- The `.deb` is only shown to the user, with the line `sudo apt install '<file>'`. Its package is `swoopdive-app`, and it lies in `/opt/SwoopDive`.

## What users have in other places

- The data of the version with Electron is in `~/Library/Application Support/SwoopDive`, `%APPDATA%\SwoopDive`, `$XDG_CONFIG_HOME/SwoopDive` or `~/.config/SwoopDive`. The new version takes it over once into `SwoopDive App` beside it (`tiny/crates/seal`) and leaves the old folder as it is. The first `started` is written into the old folder, because the old version looks there, and the note of that update (`swap.json`) is taken away there, so that somebody who goes back later does not read that it failed. From then on the updates are noted in the new one.
- Claude's settings hold the program with `<resources>/app/core/bin/swoopdive.js mcp` behind it and `ELECTRON_RUN_AS_NODE=1`, and for an AppImage `--mcp`. Both have to go on working (`started_for`), even though that file does not exist any more.
- `resources` is `Contents/Resources` on a Mac, and beside the program elsewhere.

## Making them

`tiny/pack/build.sh app` builds the programs, `tiny/pack/pack.js` the packages. The three workflows `tiny-mac`, `tiny-windows` and `tiny-linux` do both, and try every package on a real system on which 0.12.4 lies as its installer laid it (with the made-up app: made up as well, with the real updater of that version; with the real app: the published 0.12.4, only on GitHub's machines). `scripts/mac-sign-notarize.sh <dmg>` signs the Mac's for Apple. After that `SHA256SUMS.txt` is made.

What each package may weigh is in `tiny/pack/limits.json`. `node tiny/pack/sizes.js --write <sizes-….json …>` makes new limits, and the commit says why.
