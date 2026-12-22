<h1 align="center"><img src="docs/clock.svg" width="34" alt=""> Delta Key Reminder</h1>

<p align="center">Send a link from Android to your PC. Get a Discord reminder before your timer runs out.</p>

<p align="center"><img src="docs/route.svg" width="800" alt="Copy the link, tap SEND, verify on your PC and get reminders"></p>

<p align="center">
  <strong><a href="https://github.com/kauie/deltakey_reminder/releases/latest">Downloads</a></strong> ·
  <a href="#install">Install</a> ·
  <a href="#chrome-and-brave">Chrome and Brave</a> ·
  <a href="#cloudflare">Cloudflare</a> ·
  <a href="#daily-use">Daily use</a>
</p>

I use this on UGPhone so I can open the link on my PC and get a heads-up before the key expires. **This is not a bypass.** You still tap SEND, finish verification yourself and paste the key back on your phone.

Once the extension saves the timer to Cloudflare, you can shut down your PC. Discord shows a countdown and sends two warnings, one an hour before expiry and another 15 minutes before. The last message tells you when the timer ends. Your current session may keep running until you rejoin.

## Install

Open the [latest release](https://github.com/kauie/deltakey_reminder/releases/latest) for all downloads and setup links. Extract `DeltaKey-Reminder.zip` somewhere you can leave it. Your browser loads the extension from that folder each time it starts.

### 1. Make a private Discord channel

1. On Discord desktop, create a channel that only you and trusted administrators can read.
2. Open **Edit Channel → Integrations → Webhooks**. Create a webhook for that channel and click **Copy Webhook URL**.
3. Keep the URL private. You will use it in Termux and Cloudflare. Anyone with the URL can post through the webhook.

**The full verification link will appear in Discord.** Treat it as sensitive. Delete the message when finished. Never post your key, verification URL, webhook, private token or an unredacted screenshot in an issue.

### 2. Set up Android or UGPhone

1. Install both Termux and Termux:API from F-Droid using the links in Releases. You can skip root, Float, Widget and Boot.
2. Copy `sendlink.sh` from the extracted folder into the phone's **Download** folder. Check that the filename ends in `.sh`.
3. Open Termux and run the following. Allow storage access when prompted.

```bash
pkg update
pkg install termux-api curl coreutils util-linux
termux-setup-storage
```

4. Run these commands. When the last one asks for the webhook, paste it and press Enter. The URL stays hidden.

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

Copy this sample link. Leave the Termux prompt empty and tap **SEND**. The link should appear in your private channel.

```text
https://auth.platorelay.com/a?d=TEST123456
```

Each tap reads the clipboard once. Only links matching the example above go through. The single `d` value can contain letters, digits, underscores and hyphens.

Termux keeps the webhook in `~/.sendlink/hook` and saves a hash of each sent link to skip duplicates. Prefer to paste and confirm each link? Run `sendlink` without arguments.

## Chrome and Brave

1. On your PC, open `brave://extensions/` in Brave or `chrome://extensions/` in Chrome. Disable any older **Renewal reminder** extension to avoid duplicate messages.
2. Enable **Developer mode**, click **Load unpacked** and choose the `Extension` folder containing `manifest.json`.
3. Pin **UGPhone Cloud Timer**. Open it and click **Copy private API_TOKEN** when you reach the Cloudflare secrets step. The extension generates this token locally. You don't need a Cloudflare account API key.

### Using the same timer in both browsers

If you already use Chrome, keep your current Worker and Discord settings. Install the extension in Brave, then follow these steps.

1. In Chrome, click **Copy private API_TOKEN**. In Brave, expand **Already set up in another browser?**, paste the token and click **Use existing token**.
2. Save the same Worker URL in Brave and allow access. Only use your own Worker URL. Click **Send test message** to check Discord delivery.
3. Follow [Daily use](#daily-use) in Brave the next time you verify. Each browser needs its own site permission. The popup shows registrations made in that browser. Both browsers update the same Cloudflare timer.

You can also move from Brave to Chrome this way. Skip the Cloudflare setup below if your Worker is already running.

## Cloudflare

### 1. Create the database and Worker

1. Sign in to the Cloudflare dashboard. Under **Storage & databases → D1**, create `ugphone-timers`. Leave location at its default.
2. Go to **Workers & Pages → Create application → Start with Hello World**. Name the Worker `ugphone-reminder` and deploy.
3. Open **Edit code**. Replace the sample with the complete contents of `worker.mjs` and click **Deploy**.
4. Open the Worker's **Settings → Bindings → Add binding → D1 database**. Enter uppercase `DB` for the variable name, select `ugphone-timers` and save. The Worker creates its table automatically.

### 2. Add production secrets

In the Worker's **Settings → Runtime variables and secrets**, click **Add variable**. Select **Production**, tick **Secret** and save each entry with **Add variable and deploy**.

| Name | What to paste |
| --- | --- |
| `DISCORD_WEBHOOK` | The same private Discord webhook URL used in Termux |
| `API_TOKEN` | Click **Copy private API_TOKEN** in the extension, then paste here |
| `DISCORD_USER_ID` | Optional. Enable Discord Developer Mode and use **Copy User ID** on your profile. Paste digits only to get mentioned on both advance warnings. |

### 3. Connect and test

1. Copy the complete HTTPS address ending in `.workers.dev` from the Worker overview.
2. Paste it into **Cloudflare Worker URL** in the extension. Click **Save Worker URL** and allow access.
3. Click **Send test message** and check Discord. This checks delivery without creating a timer.
4. In the Worker, open **Settings → Trigger events → Cron triggers → Add**. Select **Every minute** or enter `* * * * *` and save. The schedule can take up to 15 minutes to start.

## Daily use

1. Copy the verification link on Android. Open Termux at an empty prompt and tap **SEND**.
2. Open the link from your private Discord channel on your PC. Complete verification manually.
3. On the fresh **Successfully whitelisted!** page, open the extension, check the domain and click **Watch this site**. Allow access once for that site.
4. Wait for **Saved on Cloudflare** and the Discord countdown. Copy the key yourself and paste it on your phone.

On your next renewal, the extension should recognize the same site automatically. It sends your Worker the estimated deadline and an authentication token. The key and page URL stay out of that request.

Cloudflare tracks one timer. A later deadline replaces the old one. Use a fresh success page each time because an old tab can show an outdated countdown.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Package size mismatch | Run `termux-change-repo`, choose a different main mirror and retry `pkg update`. |
| Clipboard unavailable | Check that you installed both the Termux:API app and the `termux-api` package. Keep Termux open on screen. |
| No site selected | Click **Watch this site** on the success page. The detector expects the English success message and remaining time. |
| Test delivered but no warnings | Check for a registered deadline, then check the Worker's Cron trigger history. The Worker retries failed messages after about two minutes. |
| Extension reinstalled | Import the token from your other browser, or copy the new token into the Worker's `API_TOKEN` secret and reselect the site. |
| New cloud phone | Repeat the Android steps with your existing webhook. Keep your PC and Cloudflare setup. |

To stop reminders, remove the Cron trigger and disable the extension. To restore your old keyboard, copy `~/.termux/termux.properties.before-send` back to `~/.termux/termux.properties` and run `termux-reload-settings`.

For offline checks, run `node test.mjs` with Node.js 24 or later and `bash sendlink.sh --test`. The tests use dummy data and simulated Discord replies.

## Credits

Created by [@kauie](https://github.com/kauie).
