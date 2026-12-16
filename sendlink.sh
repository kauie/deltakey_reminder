#!/data/data/com.termux/files/usr/bin/bash
set -eu
umask 077
export LC_ALL=C
allowed() {
  [[ $1 =~ ^https://auth\.platorelay\.com/a\?d=[A-Za-z0-9_-]+$ && ${#1} -le 1998 ]]
}
if [[ ${1:-} == --test ]]; then
  sample='https://auth.platorelay.com/a?d=test123'
  allowed "$sample" || exit 1
  for bad in "${sample/https/http}" "${sample/.com/.com.example}" "$sample&x=1" "plain text" "${sample%test123}"; do
    if allowed "$bad"; then exit 1; fi
  done
  echo 'Offline checks passed.'
  exit
fi
dir="$HOME/.sendlink"
mkdir -p "$dir"
if [[ ${1:-} == --setup ]]; then
  IFS= read -rs -p 'Paste private Discord webhook and press Enter: ' hook
  echo
  [[ $hook =~ ^https://discord\.com/api/webhooks/[0-9]+/[A-Za-z0-9._-]+$ ]] || { echo 'Invalid webhook URL.'; exit 1; }
  printf '%s\n' "$hook" > "$dir/hook"
  echo 'Saved. Run sendlink to share a link.'
  exit
fi
notice() {
  echo "$1"
  if [[ $mode == --send ]]; then
    timeout 4 termux-toast "$1" 2>/dev/null || sleep 2
  fi
}
fail() { notice "$1"; exit 1; }
mode=${1:-manual}
[[ -s $dir/hook ]] || fail 'Run sendlink --setup first.'
hook=$(<"$dir/hook")
[[ $hook =~ ^https://discord\.com/api/webhooks/[0-9]+/[A-Za-z0-9._-]+$ ]] || fail 'Invalid webhook. Run sendlink --setup.'
if [[ $mode == --send ]]; then
  # Let the foreground terminal gain focus before the single clipboard read.
  sleep 1
  link=$(timeout 6 termux-clipboard-get 2>/dev/null) || fail 'Clipboard unavailable. Check Termux:API.'
  [[ -n $link ]] || fail 'Clipboard empty or blocked. Open Termux and run sendlink.'
else
  IFS= read -rs -p 'Paste one link and press Enter: ' link
  echo
fi
allowed "$link" || fail 'Wrong link format. Nothing sent.'
if [[ $mode != --send ]]; then
  read -r -p 'Send the full auth.platorelay.com link to Discord? [y/N] ' answer
  [[ $answer == [yY] ]] || exit 0
fi
exec 9>"$dir/lock"
flock -n 9 || fail 'Another send is in progress or flock is missing.'
hash=$(printf '%s' "$link" | sha256sum)
if [[ -f $dir/sent ]] && grep -Fxq -- "$hash" "$dir/sent"; then
  notice 'Already sent.'
  exit
fi
# Pass the webhook and link over stdin so neither appears in curl's arguments.
code=$(printf 'url = "%s?wait=true"\ndata = "{\\"content\\":\\"<%s>\\",\\"allowed_mentions\\":{\\"parse\\":[]},\\"flags\\":4}"\n' "$hook" "$link" |
  curl -q -s --max-time 20 --config - -H 'Content-Type: application/json' -o /dev/null -w '%{http_code}') ||
  fail 'Delivery uncertain. Check Discord before retrying.'
[[ $code == 200 ]] || fail "Discord returned HTTP $code. Check the channel."
printf '%s\n' "$hash" >> "$dir/sent"
notice 'Sent to Discord.'
