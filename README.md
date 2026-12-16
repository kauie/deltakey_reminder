<h1 align="center"><img src="docs/clock.svg" width="34" alt=""> Delta Key Reminder</h1>

<p align="center">Send a link from Android to your PC. Get a Discord reminder before your timer runs out.</p>

<p align="center"><img src="docs/route.svg" width="800" alt="Copy the link, tap SEND, verify on your PC and get reminders"></p>

<p align="center">
  <strong><a href="#install">Install</a></strong> ·
  <a href="#chrome">Chrome</a> ·
  <a href="#cloudflare">Cloudflare</a> ·
  <a href="#daily-use">Daily use</a> ·
  <a href="https://github.com/kauie/deltakey_reminder/issues/new">Report a bug</a>
</p>

**This is not a bypass.** You copy the verification link, tap **SEND** in Termux and complete every verification step yourself on your PC. You enter the key on your phone. The extension reads the remaining time on the success page and registers an estimated deadline with Cloudflare.

Once Cloudflare confirms registration, you can turn off your PC. Discord gets a countdown, warnings at 1 hour and 15 minutes remaining, and a final expiry message. One installation tracks **one timer**. It cannot tell whether an existing session still works.

## Install

Download the [project ZIP](https://github.com/kauie/deltakey_reminder/archive/refs/heads/main.zip) and extract it to a permanent folder on your PC. Keep the folder there while Chrome uses it.

### 1. Make a private Discord channel

1. On Discord desktop, create a channel that only you and trusted administrators can read.
2. Open **Edit Channel → Integrations → Webhooks**. Create a webhook for that channel and click **Copy Webhook URL**.
3. Keep the URL private. You will use it in Termux and Cloudflare. Anyone with the URL can post through the webhook.

**The full verification link will appear in Discord.** Treat it as sensitive. Delete the message when finished. Never post your key, verification URL, webhook, private token or an unredacted screenshot in an issue.

### 2. Set up Android or UGPhone

1. Install [Termux](https://f-droid.org/packages/com.termux/) and [Termux:API](https://f-droid.org/packages/com.termux.api/) from the same source. You need both Android apps. No root, Float, Widget or Boot plugin is required.
2. Copy [sendlink.sh](sendlink.sh) from the extracted folder into the phone's **Download** folder. Check that the filename ends in `.sh`.
3. Open Termux and run the following. Allow storage access when prompted.

```bash
pkg update
pkg install termux-api curl coreutils util-linux
termux-setup-storage
```

4. Install the sender, run the offline checks and paste the webhook at the hidden prompt. Press Enter.

```bash
install -m 700 ~/storage/downloads/sendlink.sh "$PREFIX/bin/sendlink"
sendlink --test
sendlink --setup
```

### 3. Add the SEND button

Run this once in Termux. It backs up the current keyboard settings and adds a two-row layout. If you already have a custom layout, add just the SEND macro to your existing row instead.

```bash
mkdir -p ~/.termux
touch ~/.termux/termux.properties
cp -n ~/.termux/termux.properties ~/.termux/termux.properties.before-send
cat >> ~/.termux/termux.properties <<'EOF'

extra-keys = [['ESC','CTRL','ALT','UP',{macro:'sendlink SPACE --send ENTER',display:'SEND'}],['TAB','LEFT','DOWN','RIGHT','ENTER']]
EOF
termux-reload-settings
```

Copy the dummy text below. Return to an **empty shell prompt** and tap **SEND** without pasting. Check your private channel for the test message.

```text
https://auth.platorelay.com/a?d=TEST123456
```

The button reads the clipboard once per tap. The script accepts only the exact HTTPS host and path above with one `d` parameter made of letters, digits, underscores or hyphens. It stores the webhook in `~/.sendlink/hook` and hashes of sent links locally. It ignores duplicates. Run `sendlink` without arguments for manual paste and confirmation.

## Chrome

1. On your PC, open `chrome://extensions/`. Disable any older **Renewal reminder** extension to avoid duplicate messages.
2. Enable **Developer mode**, click **Load unpacked** and choose the [Extension](Extension) folder containing `manifest.json`.
3. Pin **UGPhone Cloud Timer**. Open it and click **Copy private API_TOKEN** when you reach the Cloudflare secrets step. The extension generates this token locally. You don't need a Cloudflare account API key.

## Cloudflare

### 1. Create the database and Worker

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/). Under **Storage & databases → D1**, create `ugphone-timers`. Leave location at its default.
2. Go to **Workers & Pages → Create application → Start with Hello World**. Name the Worker `ugphone-reminder` and deploy.
3. Open **Edit code**. Replace the sample with the complete contents of [worker.mjs](worker.mjs) and click **Deploy**.
4. Open the Worker's **Settings → Bindings → Add binding → D1 database**. Enter uppercase `DB` for the variable name, select `ugphone-timers` and save. The Worker creates its table automatically.

### 2. Add production secrets

In the Worker's **Settings → Runtime variables and secrets**, click **Add variable**. Select **Production**, tick **Secret** and save each entry with **Add variable and deploy**.

| Name | What to paste |
| --- | --- |
| `DISCORD_WEBHOOK` | The same private Discord webhook URL used in Termux |
| `API_TOKEN` | Click **Copy private API_TOKEN** in the Chrome extension, then paste here |
| `DISCORD_USER_ID` | Optional. Enable Discord Developer Mode and use **Copy User ID** on your profile. Paste digits only to get mentioned on both advance warnings. |

<details><summary>Where to enter a secret</summary>

![Blank Cloudflare production form. Check Secret on the right before saving.](docs/secret.png)

</details>

### 3. Connect and test

1. Copy the complete HTTPS address ending in `.workers.dev` from the Worker overview.
2. Paste it into **Cloudflare Worker URL** in the extension. Click **Save Worker URL** and allow access.
3. Click **Send test message** and check Discord. This checks delivery without creating a timer.
4. In the Worker, open **Settings → Trigger events → Cron triggers → Add**. Select **Every minute** or enter `* * * * *` and save. Allow [up to 15 minutes](https://developers.cloudflare.com/workers/configuration/cron-triggers/) for the change.

![Cloudflare Cron triggers showing Runs Every minute](docs/cron.png)

## Daily use

1. Copy the verification link on Android. Open Termux at an empty prompt and tap **SEND**.
2. Open the link from your private Discord channel on your PC. Complete verification manually.
3. On the fresh **Successfully whitelisted!** page, open the extension, check the domain and click **Watch this site**. Allow access once for that site.
4. Wait for **Saved on Cloudflare** and the Discord countdown. Copy the key yourself and paste it on your phone.

Later visits to the same site should register automatically. The extension sends the deadline to your Worker with an authentication token. It never sends the key or page URL to the Worker. A later deadline replaces the previous one. The estimate comes from the displayed time, so avoid reloading a stale success page.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Package size mismatch | Run `termux-change-repo`, choose a different main mirror and retry `pkg update`. |
| Clipboard unavailable | Check both the Termux:API app and the `termux-api` package. Keep Termux in the foreground. |
| No site selected | Click **Watch this site** on the success page. The detector expects the English success message and remaining time. |
| Test delivered but no warnings | Check for a registered deadline, then check the Worker's Cron trigger history. Failed sends retry after about two minutes. |
| Extension reinstalled | Copy its new token into the Worker's `API_TOKEN` secret and reselect the site. |
| New cloud phone | Repeat the Android steps with your existing webhook. Keep your PC and Cloudflare setup. |

To stop reminders, remove the Cron trigger and disable the extension. To restore your old keyboard, copy `~/.termux/termux.properties.before-send` back to `~/.termux/termux.properties` and run `termux-reload-settings`.

For offline checks, run `node test.mjs` with Node.js 24 or later and `bash sendlink.sh --test`. The tests use dummy data and simulated Discord replies.
