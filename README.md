# V60 Toolkit

Partition backup and flashing for the LG V60 ThinQ 5G, by Dark. [www.lgv60.dev](https://www.lgv60.dev)

## What it does

- Backs up the crossflash partitions to `Internal storage/V60-Backup`:
  `abl_a abl_b ftm op_a op_b modem_a modem_b sid_a sid_b`, and on LUN 5
  `ALIGN_TO_128K_2 modemst1 modemst2 fsg fsc mdm1m9kefs1 mdm1m9kefs2 mdm1m9kefs3 last_parti`.
  Any other partition can be added.
- Checks every saved file by reading it again, and writes `SHA256SUMS.txt` next to it.
- Restores a backup, only to the phone it came from.
- Flashes boot, recovery, dtbo and vbmeta images and AnyKernel3 ZIPs, with a backup first. A failed write is undone.
- Loads an `img`, a `bin` or the right image out of a ROM into any partition of the backup page (Backup, Load img / bin), one
  or several at once. The file must begin like the partition it goes to and fit into it. The old contents are saved first,
  every write is read back, and a bad one is undone. `modemst1`, `modemst2`, `fsg`, `fsc`, `mdm1m9kefs*` and `frp` hold the
  identity of one phone and take no file: they come back only from this phone's own backup.
- Has a list of every place in the ROM by name: Boot, Recovery, Kernel ZIP, Modem, DRM, DTBO, VBMeta, the firmware and all
  the rest. Pick slot A, slot B or both, and give it a file or the other slot's contents. A partition that Android keeps
  mounted for writing, such as `drm`, is made read-only first, or it is not written at all.
- Asks one more question before every flash: which file, which place, which phone. Only holding the button is a yes.
- Has a terminal for the other phone: `adb devices`, `adb sideload`, `adb reboot`, `adb shell`, `adb install`, `adb push`,
  `fastboot devices`, `fastboot flash`, `fastboot boot`, `getvar`, `oem`, `set_active`, `erase`, `-w` and `reboot`, over a USB-C to C
  cable and without root on either phone. A command that needs a file opens the file list; what writes or erases is asked about.
- Runs a script on this phone, typed in or from a `.sh` file, shows what it says while it runs, and can stop it.
- Drives another phone over a USB-C cable, without a PC (see below): whole ROMs, single images, sideload, partition backup,
  EDL backup, start slot, erase, files, commands and logs.
- Takes images such as `boot.img` out of a ROM (`payload.bin` or a ZIP with images), checked, on this phone alone.
- Backs up apps with their data (root), so they come back signed in, or the app and its big files over Shizuku: one `.v60app` file per app in `V60-Backup/Apps`.
- Backs up contacts, SMS and the call log (root or Shizuku) and saved Wi-Fi networks (root) as `.v60data` files in the same folder. A restore adds only
  what is missing: it goes through Android's own SMS and call log providers and `cmd wifi add-network` (Android 11+).
  MMS pictures, drafts, voicemail and networks with a user name are left out.
- Sends a backup to Google Drive or any other storage app as one password-locked `.v60safe` file, and brings it back.
- Makes a backup by itself every day, week or month, and removes old automatic ones. Backups made by hand always stay.
- Compares two backups and names the partitions that changed.
- Checks root, bootloader, battery, backup, storage and the file before a flash, and compares a download's SHA-256.
- Finds out whether the modem, the IMEI or the SIM is the trouble, and leads to the right partitions of the phone's own
  backup. It never changes an IMEI.
- Opens the ROM library of www.lgv60.dev, shows news as notifications, and has a home screen widget.
- Restarts to recovery, sideload, bootloader, fastbootd and EDL.
- Has a PC tool for Windows, Linux and macOS in `assets/pctool`.

## The phone on the cable

One phone runs the app and gives power (USB OTG); the other hangs on it. The app names the mode the other phone is in and
offers what works there.

| Mode of the other phone | What the app can do |
|---|---|
| Android or recovery, ADB | Backup and boot image (root there), kernel ZIP, whole ROM through FastbootD, files, commands, logs |
| Recovery, sideload | Sends a ROM ZIP |
| Bootloader | boot, dtbo and vbmeta images, start slot, erase data, change to FastbootD |
| FastbootD | Whole ROMs, and system, vendor, product, system_ext and odm images too |
| EDL (Qualcomm 9008) | Reads partitions. No root, and Android need not start |

**Whole ROMs.** A full `payload.bin` (raw, bzip2 and xz pieces), alone or in a ZIP, or a ZIP with images. Nothing is unpacked
to the storage. Before the first byte is written the app checks every piece of the file, the phone's name, its lock, an
unfinished update, the size of each partition and the room in `super`. Firmware in the package (`abl`, `xbl`, `modem` and
so on) is left alone. System partitions are resized, big images go over in sparse pieces, `vbmeta` comes last, and only
then the start slot is set. Incremental updates, zstd pieces and ROMs whose system is a `.new.dat` file are not
supported; recovery sideload installs those.

**EDL.** `core/Edl.java` speaks Sahara and firehose with LG's own signed loader for the V60 (SM8250, timelm), kept in
`assets/edl`. Any other loader is refused by its SHA-256. It knows four commands: configure, getstorageinfo, read with its
check value, and power. There is no command in it that writes or erases. `userdata` is never offered. The result is an ordinary
backup folder, and the app recognises its own phone's backup by the chip. The loader is LG's property, not part of this
project's own code.

The idea of a phone-to-phone flasher comes from [LeafFlasher](https://github.com/devvsid/LeafFlasher); this is a separate
implementation and holds none of its code.

## What needs root

| Access | Backup, restore, flash | Restart options |
|---|---|---|
| Root (Magisk, KernelSU, APatch) | Yes | Yes |
| Shizuku started with root | Yes | Yes |
| Shizuku started over ADB | No, Android blocks ADB from these partitions | Yes |
| PC with ADB | With root, or in a custom recovery | Yes |

| What is saved from other apps | Root, or Shizuku started with root | Shizuku started over ADB |
| --- | --- | --- |
| The app itself, OBB, `Android/data`, `Android/media` | Yes | Yes |
| Private data with the login | Yes | No, Android opens it only to root |
| Contacts | Yes | Yes |
| SMS and call log | Yes | Yes, messages that came in or went out |
| Wi-Fi networks with passwords | Yes | No |

### Installing a saved app again

A restore installs an app through `pm install-create`, `-write` and `-commit`, without a question. Play Protect can refuse
that (`INSTALL_FAILED_VERIFICATION_FAILURE`). The app then hands the same APK parts to Android's own install screen, where
the person sees the warning and decides, and goes on with the data after a yes. Only when the person holds a button that
says so, one install runs without the check for ADB installs (`verifier_verify_adb_installs`); the setting is put back right
after, and at the next start if the app was closed in between. See `core/AppPack.java` and `Engine.Ask`.

An app whose files have the same names, sizes and times as in its last backup is not saved again (`AppPack.mark`).
Contacts, the list of recent work, restoring several apps at once and leaving out unchanged ones are ideas from
[Restoid](https://github.com/hddq/restoid); none of its code is used.

From Android 11 on even a root shell started by an app sees no other apps in `/data/user/0`. The app tries the view of the
first process, of `system_server`, `/proc/1/root`, `/data_mirror` and `su -M` in turn (`core/GlobalShell.java`). When none
works, `V60-Backup/last-access.txt` lists every step.

## App backups

- A `.v60app` file is a ZIP: the APK files, the app's private data and, if you choose so, its big files. The cache is
  left out. The app is closed while it is saved, and the file is read again and compared before it counts as saved.
- A restore unpacks next to the old data and swaps the two only when everything is complete. If a step fails, the app
  is as it was before.
- Some apps lock their login with a key inside the phone's chip (Android Keystore). Nobody can copy such a key. The app
  marks these with a key. They stay signed in when their data is put back on the same installation, but may ask to sign
  in again after the app was removed, the ROM was changed or the phone is another one.
- With a password, files are locked with AES-256-GCM (key from PBKDF2-HMAC-SHA256, 210,000 rounds). A forgotten password
  cannot be replaced.

## Admin panel

About, then tap the version number at the bottom five times. The first time it helps you make a GitHub token
for `shakeel277/V60-Toolkit`, checks it, and asks for a password. The repository must stay public: phones read it without
signing in. Its name is `REPO` in `core/Cloud.java`.

- The panel edits the owner profile and picture, links, the links behind buttons, news, a notice, policies, donation accounts, the look for new users, which
  features are on, and the app update. Preview shows a draft on your phone only; Publish makes it live.
- Publishing writes `toolkit/app.json` (and an APK, when you add one) to that repository. Every app reads it from
  `raw.githubusercontent.com` when it opens and every three minutes while it is open; GitHub can keep an old copy for
  about five minutes. Data on `https://www.lgv60.dev/toolkit/app.json` works too; the newer of the two counts.
- The panel can open with the fingerprint or screen lock of the phone. The token is then also kept behind a key in the
  phone's secure hardware, which works only after the phone has recognised its owner.
- The token stays on the owner's phone, encrypted with the password (PBKDF2, AES-256-GCM). It is sent to
  `api.github.com` only. Anyone can open the set-up screen, but without a token for the repository it can
  change nothing.
- The online number comes from Abacus, the same free counter the website uses.

## Release a new version

1. Raise `versionCode` and `versionName` in `AndroidManifest.xml` and build with your own signing key.
2. Install it on your own phone, open the admin panel and tap "Send to everybody" (or App update, and choose an APK).
   Every user is offered the new version when the app opens, and as a notification if they want that. An important
   update is offered at every start. The app checks the file's SHA-256 and Android checks that the key is the same.
3. What is new comes from `WHATSNEW` in `assets/ui/data.js`; it can be changed in the panel before it goes out.

## Source on GitHub

Upload this folder, `.github` included, to a repository. It can be the one the app reads; keep its `toolkit` folder. For signed builds add two secrets:
`KEYSTORE_B64` (`base64 -w0 v60-toolkit.jks`) and `KEYSTORE_PASS` (plus `KEY_ALIAS` and `KEY_PASS` if your key needs them). Never upload the key itself.
It must be the key that signed 5.4; the workflow refuses any other. Run it from Actions, Build, Run workflow. A tag such as
`v2.1` makes GitHub test and build the APK and put it on the Releases page.

## Build it yourself

`stubs` holds the shape of one Android class that is newer than the SDK used here; it does not go into the app.
`./build.sh` on Ubuntu 24.04; the packages it needs are listed at its top.
`./test/run.sh` tests the engine on a fake V60, with Google's own adb and fastboot as the reference, and holds the calls
in the source against the permissions in the manifest.
`node test/ui/test.js` tests the screens in Chromium (needs Playwright); `test/ui/contrast.js` and `.py` measure text contrast in all twelve designs.

## Risk

Flashing is at your own risk. A backup holds the IMEI data of the phone: keep it private, and keep a copy off the phone.

Uses Shizuku-API (MIT), XZ for Java (public domain), Archivo (OFL), Lucide (ISC) and Simple Icons (CC0); see `licenses`.
