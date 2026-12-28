# spicetifyPCTV

A [Spicetify](https://spicetify.app) extension that adds a **TV button** to Spotify's player bar. It opens a now-playing
screen in the style of Spotify's TV app: the song's looping video or an artist photo in the background, a big title,
lyrics and the queue.

It fills the Spotify window at whatever size it is, with fullscreen as an option.

[![TV mode: switching panels, songs, video and photo](media/preview.webp)](media/demo.mp4)

[Watch the full demo](media/demo.mp4) (2:28, no sound)

## Screenshots

| Lyrics and queue | Lyrics only |
|---|---|
| ![Next 3 songs above the lyrics, with controls](media/lyrics-and-queue.jpg) | ![Timed lyrics beside an artist photo](media/lyrics.jpg) |

| Queue only | No panel |
|---|---|
| ![Current song and upcoming songs](media/queue.jpg) | ![Artist photo with controls](media/controls.jpg) |

After 3 seconds without input, only the cover, title and artist stay:

<img src="media/photo.jpg" width="50%" alt="Artist photo with the controls hidden">

## Features

Newest release first.

### 1.1 (2026-12-28)

- **Settings menu**: layout, sizes, background and behaviour, see [Settings](#settings).
- **Playlists**: browse and search all your playlists, including those in folders and Liked Songs, and click one to play it.
- **Volume**: slider, mute button, mouse wheel and keys.
- **Animations** throughout, which can be sped up or switched off. They start switched off if your system asks for reduced
  motion.
- **No lyrics, no gap**: when a song has no lyrics, the queue takes over the space.

### 1.0, the minimalist version (2026-12-27)

Just the TV screen, without settings, playlists, volume slider or most animations. Still available under
[Releases](https://github.com/BebekXDW/spicetifyPCTV/releases/tag/v1.0).

- **TV button** in the player bar, which opens the TV screen at the size of the Spotify window.
- **Fullscreen** as an option.
- **Video background**: plays the song's Canvas clip. It uses the VP9 version, so clips also work in Spotify's Linux
  build, which can't decode the usual H.264 files.
- **Mirrored edge**: with a side panel open, a narrow clip continues behind it as its own mirror image instead of black.
- **Photo background**: artist banner, then gallery, then profile picture, then the album cover. Used when there is no
  clip, or always if you switch to Photo.
- **Lyrics**: Spotify's own, then [LRCLIB](https://lrclib.net), then NetEase Music. Timed lyrics follow the song and you can
  click a line to jump to it. Untimed ones scroll at an approximate pace.
- **Queue**: the current song and the next 20, or the next 3 above the lyrics when both are on.
- **Player controls**: play, previous, next, shuffle, repeat, like, and a progress bar you can click.
- **Long titles** shrink to fit on one line.
- **Keyboard shortcuts**, see [Keys](#keys).
- **Auto-hide**: controls and cursor disappear after 3 seconds.
- **Remembers** your open panels, video or photo, and fullscreen choice.

## Settings

The settings button (or S) opens a menu:

| Group | What you can change |
|---|---|
| Panel | Left or right side, queue or lyrics on top, width, darkening |
| Queue | Alignment, number of songs shown with lyrics |
| Lyrics | Alignment, text size, scrolling with the song, searching other lyrics sites |
| Song title | Position, text size, album cover |
| Background | Mirror or zoom for narrow videos, dimming |
| Controls | When they hide, animation speed |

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
| M | Mute |
| L | Lyrics |
| Q | Queue |
| V | Video or artist photo |
| P | Playlists |
| S | Settings |
| F | Fullscreen |
| Esc | Close the playlists, the settings or the TV screen |

## Privacy

Lyrics are only looked up while the lyrics panel is open. If Spotify has no timed lyrics for a song:

- **LRCLIB** gets the title, artist, album and length.
- **NetEase Music** gets the title and artist, and only if LRCLIB has no timed lyrics either. The request goes through
  Spicetify's public CORS relay.

To stop both, switch off "Search other lyrics sites" in the settings.

Your Spotify login is only ever used for requests to Spotify itself.

## Limits

- Not every song has a clip. The button then says "No video" and you get a photo.
- Copy-protected videos aren't supported.
- Developed and used on Linux with Spotify 1.2.95 and Spicetify 2.46.4. Windows and macOS are untested.
- It relies on Spotify's internal APIs, so a Spotify update can break it.

## License

Free to use, change and share, based on the MIT License with two extra conditions:

- **Credit**: if you reupload it, modified or not, credit BebekXDW and link to this repository.
- **No selling**: you may not sell it, alone or as part of something else, without prior written approval from BebekXDW.

See [LICENSE](LICENSE) for the full terms. Photos, videos, cover art and lyrics in the previews belong to their owners.

Not affiliated with Spotify or Spicetify.
