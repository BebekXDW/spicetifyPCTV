# spicetifyPCTV

A [Spicetify](https://spicetify.app) extension that adds a **TV button** to Spotify's player bar. It opens a now-playing
screen in the style of Spotify's TV app: the song's looping video or an artist photo in the background, a big title,
lyrics and the queue.

It fills the Spotify window at whatever size it is, with fullscreen as an option.

## Features

- **Video background**: plays the song's Canvas clip. It uses the VP9 version, so clips also work in Spotify's Linux
  build, which can't decode the usual H.264 files.
- **Photo fallback**: artist banner, then gallery, then profile picture, then the album cover.
- **Lyrics**: Spotify's own, then [LRCLIB](https://lrclib.net), then NetEase Music. Timed lyrics follow the song and you can
  click a line to jump to it. Untimed ones scroll at an approximate pace.
- **Queue**: the full list, or the next 3 songs above the lyrics when both are on.
- Controls and cursor hide after 3 seconds. Your choices are remembered.

## Install

You need a working Spicetify setup. Copy `pc-tv.js` into Spicetify's `Extensions` folder, then enable it.

Linux and macOS:

```sh
curl -fsSL https://raw.githubusercontent.com/BebekXDW/spicetifyPCTV/main/pc-tv.js \
  -o "$(dirname "$(spicetify -c)")/Extensions/pc-tv.js"
spicetify config extensions pc-tv.js
spicetify apply
```

Windows (PowerShell):

```powershell
iwr https://raw.githubusercontent.com/BebekXDW/spicetifyPCTV/main/pc-tv.js -OutFile "$(Split-Path (spicetify -c))\Extensions\pc-tv.js"
spicetify config extensions pc-tv.js
spicetify apply
```

To remove it, run `spicetify config extensions pc-tv.js-` and `spicetify apply`.

## Keys

These work while the TV screen is open.

| Key | Action |
|---|---|
| Space | Play or pause |
| Left / Right | Previous or next song |
| Up / Down | Volume |
| L | Lyrics |
| Q | Queue |
| V | Video or artist photo |
| F | Fullscreen |
| Esc | Close |

## Privacy

Lyrics are only looked up while the lyrics panel is open. If Spotify has no timed lyrics for a song:

- **LRCLIB** gets the title, artist, album and length.
- **NetEase Music** gets the title and artist, and only if LRCLIB has no timed lyrics either. The request goes through
  Spicetify's public CORS relay.

Your Spotify login is only ever used for requests to Spotify itself.

## Limits

- Not every song has a clip. The button then says "No video" and you get a photo.
- Copy-protected videos aren't supported.
- Developed and used on Linux with Spotify 1.2.95 and Spicetify 2.46.4. Windows and macOS are untested.
- It relies on Spotify's internal APIs, so a Spotify update can break it.

Not affiliated with Spotify or Spicetify.
