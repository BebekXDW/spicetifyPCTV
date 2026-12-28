// pc-tv: Spotify's TV-style now-playing screen, opened with the TV button in the player bar.
// Backdrop: the track's Canvas (looping video) -> an artist photo (header, gallery, profile picture) -> cover art.
// In photo mode the artist photo comes first.
// Lyrics: Spotify's own, and lrclib.net (gets title, artist, album, length) when those are missing or not
// synced, then NetEase Music (title and artist, through Spicetify's CORS relay) if there are still no timings.
// Lyrics and Queue are separate toggles; with both on, the next few songs sit above (or below) the lyrics.
// Keys while open: Space play/pause, Left/Right previous/next, Up/Down volume, M mute, L lyrics, Q queue,
// V video/photo, F fullscreen, P playlists, S settings, Esc close. Fills the window unless fullscreen is switched on. Controls and cursor hide after 3 s without input.
// The settings button changes the layout, sizes and behaviour (see SETTINGS).
(function pcTv() {
    const S = window.Spicetify;
    if (!S?.Player || !S.Playbar?.Button || !S.Platform || !S.GraphQL?.Definitions || !S.CosmosAsync || !document.body)
        return setTimeout(pcTv, 300);

    const svg = (d, size = 24) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor"
        stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const ICON = {
        tv: '<rect x="2.5" y="4.5" width="19" height="13" rx="1.5"/><path d="M8 21h8"/>',
        play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
        pause: '<path d="M8 5v14M16 5v14" stroke-width="4" stroke-linecap="butt"/>',
        prev: '<path d="M19 6v12l-10-6z" fill="currentColor"/><path d="M6 6v12"/>',
        next: '<path d="M5 6v12l10-6z" fill="currentColor"/><path d="M18 6v12"/>',
        shuffle: '<path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c2 0 3.5-1.5 4.8-3.5M13.5 9.5C14.8 8 16 7 18 7h3M18.500 4.500 21 7l-2.500 2.500M18.500 14.500 21 17l-2.500 2.500"/>',
        repeat: '<path d="M4 12V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 12v3a3 3 0 0 1-3 3H4M7 21l-3-3 3-3"/>',
        heart: '<path d="M12 20S4 15 4 9.500A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.500C20 15 12 20 12 20z"/>',
        full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
        close: '<path d="M6 6l12 12M18 6 6 18"/>',
        lists: '<path d="M4 6h16M4 11h9M4 16h6"/><path d="M17.5 18V10.5l3 1.5"/><circle cx="15.5" cy="18" r="2"/>',
        sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
        muted: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
        settings: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.7"/><circle cx="8" cy="17" r="2.7"/>',
    };

    const css = document.createElement("style");
    css.textContent = `
#pc-tv { position: fixed; inset: 0; z-index: 99999; overflow: hidden; background: #000; color: #fff;
    --w: calc(min(34em, 46%) * var(--panel)); --u: clamp(9px, min(1.05vw, 1.5vh), 26px); font-size: var(--u); -webkit-app-region: no-drag; user-select: none; }
#pc-tv.idle { cursor: none; }
#pc-tv .bg, #pc-tv .layer, #pc-tv .layer > * { position: absolute; inset: 0; width: 100%; height: 100%; }
#pc-tv .layer { opacity: 0; transition: opacity calc(.9s * var(--speed)) ease; }
#pc-tv .layer.on { opacity: 1; }
#pc-tv .layer > * { transition: left calc(.5s * var(--speed)) cubic-bezier(.33,1,.68,1), width calc(.5s * var(--speed)) cubic-bezier(.33,1,.68,1); }
#pc-tv .layer > .pic { object-fit: cover; object-position: 50% 30%; }
#pc-tv .layer.cover > .pic { filter: brightness(.75); }
#pc-tv .layer > canvas { display: none; }
#pc-tv .shade { --pc-tv-dimmed: var(--dimmed); transition: --pc-tv-dimmed calc(.4s * var(--speed));
    position: absolute; inset: 0; background: linear-gradient(rgba(0,0,0,var(--pc-tv-dimmed)), rgba(0,0,0,var(--pc-tv-dimmed))),
    linear-gradient(to top, rgba(0,0,0,.85), rgba(0,0,0,.35) 32%, transparent 60%); }
#pc-tv .side { position: absolute; top: 0; right: 0; bottom: 0; width: var(--w); padding: 4em 5em 22em 4em;
    box-sizing: border-box; display: flex; flex-direction: column;
    -webkit-mask-image: linear-gradient(to top, transparent 22em, #000 26em);
    opacity: 0; translate: 2em 0; pointer-events: none; transition: opacity calc(.3s * var(--speed)), translate calc(.4s * var(--speed)) cubic-bezier(.33,1,.68,1), visibility calc(.3s * var(--speed)); }
#pc-tv .dim { position: absolute; top: 0; right: 0; bottom: 0; width: var(--w); opacity: 0; --pc-tv-dark: var(--dark);
    transition: opacity calc(.3s * var(--speed)), --pc-tv-dark calc(.4s * var(--speed));
    background: linear-gradient(to left, rgba(0,0,0,var(--pc-tv-dark)) 60%, transparent); }
#pc-tv.panel .dim { opacity: 1; }
#pc-tv .side.on { opacity: 1; translate: none; pointer-events: auto; }
#pc-tv[data-side="left"] .side:not(.on) { translate: -2em 0; }
#pc-tv .side h3 { font-size: 1.15em; font-weight: 700; margin: 0 0 1em; }
#pc-tv .side h3:not(:first-child) { margin-top: 1.8em; }
#pc-tv .row { display: flex; align-items: center; gap: 1em; margin-bottom: 1.1em; }
#pc-tv .row img { width: 3.4em; height: 3.4em; object-fit: cover; border-radius: 3px; flex: none; background: #222; }
#pc-tv .row div { min-width: 0; }
#pc-tv .row b, #pc-tv .row span { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#pc-tv .row b { font-size: 1.15em; font-weight: 600; }
#pc-tv .row span { opacity: .65; }
#pc-tv .side > div { position: relative; flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; padding-bottom: 6em; }
#pc-tv .side > div::-webkit-scrollbar { display: none; }
#pc-tv .side > div[hidden] { display: none; }
#pc-tv .side > .lyrics { padding-bottom: 0; }
#pc-tv .side > .lyrics::after { content: ""; display: block; height: 20em; }   /* room to scroll the last lines up; as padding it would be a minimum height */
#pc-tv .side.both > .queue { flex: 0 1 auto; padding-bottom: 1em; }
#pc-tv .side.both > .lyrics { min-height: 10em; padding-top: 1.5em; -webkit-mask-image: linear-gradient(to bottom, transparent, #000 2em); }
#pc-tv[data-side="left"] .side { left: 0; right: auto; padding-left: 5em; padding-right: 4em; }
#pc-tv[data-side="left"] .dim { left: 0; right: auto; transform: scaleX(-1); }
#pc-tv[data-side="right"]:is([data-queue="right"], [data-lyrics="right"]) .side { padding-top: 5.5em; }   /* clear of the close button */
#pc-tv[data-queue="right"] .queue { text-align: right; }
#pc-tv[data-queue="right"] .queue .row { flex-direction: row-reverse; }
#pc-tv .lyrics { text-align: left; }
#pc-tv[data-lyrics="center"] .lyrics { text-align: center; }
#pc-tv[data-lyrics="right"] .lyrics { text-align: right; }
#pc-tv[data-order="lyrics"] .side.both > .queue { order: 1; padding: 1.5em 0 4em; }
#pc-tv[data-order="lyrics"] .side.both > .lyrics { padding-top: 0; -webkit-mask-image: linear-gradient(to top, transparent, #000 3em); }
/* Nothing to scroll (no lyrics, or just "Instrumental"): only as high as the text, the queue gets the rest. */
#pc-tv .side.both > .lyrics.none { flex: none; min-height: 0; padding: .5em 0 4em; -webkit-mask-image: none; }
#pc-tv[data-order="lyrics"] .side.both > .lyrics.none { padding: 0; }
#pc-tv[data-order="queue"] .side.both:has(> .lyrics.none) > .queue { padding-bottom: 2.5em; -webkit-mask-image: linear-gradient(to top, transparent, #000 2.5em); }
#pc-tv .side > .lyrics.none::after { display: none; }
#pc-tv .lyrics.none > * { margin-bottom: 0; }
#pc-tv .lyrics p { font-size: calc(1.9em * var(--lyric)); line-height: 1.3; font-weight: 700; margin: 0 0 .7em; opacity: .4; transition: opacity calc(.3s * var(--speed)); }
#pc-tv .lyrics small { display: block; font-size: 1em; opacity: .6; margin-bottom: 1.6em; }
#pc-tv .lyrics p.now, #pc-tv .lyrics.plain p { opacity: .9; }
#pc-tv .lyrics.synced p { cursor: pointer; }
#pc-tv .bottom { position: absolute; left: 4em; right: 4em; bottom: 3.5em; transition: opacity calc(.25s * var(--speed)), visibility calc(.25s * var(--speed)); }
#pc-tv .meta { position: relative; display: flex; align-items: flex-end; gap: 1.8em; transition: transform calc(.45s * var(--speed)) cubic-bezier(.33,1,.68,1); max-width: 100%; }
#pc-tv .meta img { width: 8.5em; height: 8.5em; object-fit: cover; border-radius: 4px; flex: none; }
#pc-tv .meta div { min-width: 0; }
#pc-tv[data-info="center"] .meta { justify-content: center; }
#pc-tv[data-info="right"] .meta { flex-direction: row-reverse; text-align: right; }
#pc-tv[data-cover="off"] .meta img { display: none; }
#pc-tv .title { font-size: calc(3.6em * var(--title) * var(--fit, 1)); line-height: 1.15; font-weight: 700; margin: 0; padding-bottom: .12em;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#pc-tv .artist { font-size: 1.5em; opacity: .8; margin: .05em 0 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#pc-tv .ctl { position: relative; transition: opacity calc(.35s * var(--speed)); padding-top: 2em; }
#pc-tv .time { display: flex; justify-content: space-between; opacity: .8; margin-top: .5em; font-variant-numeric: tabular-nums; }
#pc-tv .bar { height: 1.4em; display: flex; align-items: center; cursor: pointer; }
#pc-tv .bar i { display: block; width: 100%; height: 3px; border-radius: 2px; background: rgba(255,255,255,.3); overflow: hidden; transition: height calc(.2s * var(--speed)); }
#pc-tv .bar:hover i { height: 6px; border-radius: 3px; }
#pc-tv .bar i::after { content: ""; display: block; height: 100%; background: var(--spice-button, #fff);
    transform: translateX(calc(var(--p, 0%) - 100%)); transition: transform calc(.25s * var(--speed)) linear; }   /* as long as one progress() step, so it glides */
#pc-tv .btns { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; margin-top: 1em; }
#pc-tv .btns > div { display: flex; align-items: center; gap: .8em; }
#pc-tv .btns > div:first-child { min-width: 0; }   /* the volume slider gives way first */
#pc-tv .btns button { flex: none; white-space: nowrap; }
#pc-tv .btns > div:last-child { justify-content: flex-end; }
#pc-tv button { font: inherit; color: #fff; background: transparent; border: 1px solid transparent; border-radius: 6px;
    padding: .6em; display: flex; align-items: center; justify-content: center; cursor: pointer; opacity: .85;
    transition: opacity calc(.2s * var(--speed)), visibility calc(.25s * var(--speed)), color calc(.2s * var(--speed)), background-color calc(.2s * var(--speed)),
        border-color calc(.2s * var(--speed)), scale calc(.2s * var(--speed)) cubic-bezier(.33,1,.68,1); }
#pc-tv button:active:not(:disabled) { scale: .92; }
#pc-tv button.play:hover { scale: 1.06; }
#pc-tv button.play:active { scale: .95; }
@keyframes pc-tv-pop { from { scale: .6; opacity: 0; } }
@keyframes pc-tv-beat { 40% { scale: 1.3; } }
#pc-tv [data-icon] svg, #pc-tv .one.on::after { animation: pc-tv-pop calc(.25s * var(--speed)) cubic-bezier(.33,1,.68,1); }
#pc-tv .heart.on svg { animation: pc-tv-beat calc(.4s * var(--speed)) ease; }
#pc-tv button svg { width: 1.8em; height: 1.8em; }
#pc-tv button:hover, #pc-tv button:focus-visible { opacity: 1; background: rgba(255,255,255,.12); outline: none; }
#pc-tv button.text { padding: .6em 1.1em; border-color: rgba(255,255,255,.22); }
#pc-tv button.on { color: var(--spice-button, #fff); opacity: 1; }
#pc-tv button.text.on { border-color: currentColor; }
#pc-tv button.play { background: #fff; color: #000; border-radius: 50%; padding: .9em; opacity: 1; }
#pc-tv .vol { -webkit-appearance: none; appearance: none; flex: 0 1 8em; width: 8em; min-width: 3em; height: 1.4em; margin: 0 0 0 -.4em; padding: 0;
    background: transparent; border: 0; cursor: pointer; outline: none; }
#pc-tv .vol::-webkit-slider-runnable-track { height: 3px; border-radius: 2px;
    background: linear-gradient(to right, var(--spice-button, #fff) var(--p, 0%), rgba(255,255,255,.3) var(--p, 0%)); }
#pc-tv .vol::-webkit-slider-thumb { -webkit-appearance: none; width: 11px; height: 11px; margin-top: -4px; border: 0; border-radius: 50%; background: #fff; transition: scale calc(.2s * var(--speed)); }
#pc-tv .vol:hover::-webkit-slider-thumb { scale: 1.25; }
#pc-tv .vol:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 3px rgba(255,255,255,.35); }
#pc-tv button:disabled { opacity: .35; cursor: default; }
#pc-tv .menu { position: absolute; left: 4em; top: 6em; max-height: calc(100% - 29em); width: 34em; max-width: calc(100% - 8em); overflow-y: auto;
    padding: 0 1.4em 1em; box-sizing: border-box; background: #181818; border: 1px solid rgba(255,255,255,.14); border-radius: 8px;
    scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.3) transparent;
    transition: opacity calc(.2s * var(--speed)), translate calc(.25s * var(--speed)) cubic-bezier(.33,1,.68,1), display calc(.25s * var(--speed)) allow-discrete; }
#pc-tv[data-side="left"] .menu { left: auto; right: 4em; }
#pc-tv .menu[hidden] { display: none; opacity: 0; translate: 0 -.8em; pointer-events: none; }
@starting-style { #pc-tv .menu:not([hidden]) { opacity: 0; translate: 0 -.8em; } }
#pc-tv .menu h3 { font-size: 1.15em; font-weight: 700; margin: 1.3em 0 .4em; }
#pc-tv .menu .set { display: flex; align-items: center; justify-content: space-between; gap: 1em; min-height: 2.9em; }
#pc-tv .menu .set > div { display: flex; flex: none; border-radius: 6px; background: rgba(255,255,255,.08); }
#pc-tv .menu button { padding: .45em .8em; }
#pc-tv .menu button[aria-checked="true"] { background: var(--spice-button, #fff); color: #000; opacity: 1; }
#pc-tv .menu .reset { margin-top: 1.2em; border-color: rgba(255,255,255,.22); }
#pc-tv .lists { position: absolute; inset: 0; background: rgba(0,0,0,.8); padding: 3.5em 4em 0; box-sizing: border-box; display: flex; flex-direction: column;
    transition: opacity calc(.25s * var(--speed)), translate calc(.3s * var(--speed)) cubic-bezier(.33,1,.68,1), display calc(.3s * var(--speed)) allow-discrete; }
#pc-tv .lists[hidden] { display: none; opacity: 0; translate: 0 1.5em; pointer-events: none; }
@starting-style { #pc-tv .lists:not([hidden]) { opacity: 0; translate: 0 1.5em; } }
#pc-tv.browse :is(.side, .bottom, .x) { visibility: hidden; opacity: 0; }   /* only the picture stays behind the list */
#pc-tv .lists header { display: flex; align-items: center; gap: 1.6em; margin-bottom: 1.6em; }
#pc-tv .lists h2 { font-size: 2.2em; font-weight: 700; margin: 0; }
#pc-tv .lists input { font: inherit; font-size: 1.15em; color: #fff; background: rgba(255,255,255,.1); border: 1px solid transparent; border-radius: 6px;
    padding: .6em .9em; flex: 0 1 20em; min-width: 0; margin-left: auto; outline: none; user-select: text; transition: border-color calc(.2s * var(--speed)); }
#pc-tv .lists input::placeholder { color: rgba(255,255,255,.6); }
#pc-tv .lists input:focus { border-color: var(--spice-button, #fff); }
#pc-tv .lists .grid { position: relative; flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(13em, 1fr)); gap: .8em;
    align-content: start; margin: 0 -.9em; padding-bottom: 4em; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.3) transparent; }
#pc-tv .lists .grid > p { grid-column: 1 / -1; font-size: 1.15em; margin: .8em; }
#pc-tv .grid button { display: block; min-width: 0; padding: .9em; text-align: left; opacity: 1; }
#pc-tv .grid .art { display: flex; align-items: center; justify-content: center; aspect-ratio: 1; border-radius: 4px; overflow: hidden; background: #282828; margin-bottom: .8em; }
#pc-tv .grid .art img { width: 100%; height: 100%; object-fit: cover; transition: scale calc(.35s * var(--speed)) cubic-bezier(.33,1,.68,1); }
#pc-tv .grid button:hover .art img { scale: 1.05; }
#pc-tv .grid .art svg { width: 4em; height: 4em; opacity: .7; }
#pc-tv .grid b, #pc-tv .grid span { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#pc-tv .grid b { font-size: 1.15em; font-weight: 600; }
#pc-tv .grid span { opacity: .65; margin-top: .2em; }
#pc-tv .grid .on b { color: var(--spice-button, #fff); }
#pc-tv .one { position: relative; }
#pc-tv .one.on::after { content: "1"; position: absolute; top: .1em; right: .3em; font-size: .85em; font-weight: 700; }
#pc-tv .x { position: absolute; top: 2em; right: 2em; }
#pc-tv .ghost { position: absolute; margin: 0; box-sizing: border-box; pointer-events: none; }   /* a copy of something that left, fading out */
#pc-tv.idle .ctl, #pc-tv.idle .x { opacity: 0; pointer-events: none; }
#pc-tv.idle .meta { transform: translateY(var(--drop, 0px)); }
/* Side panel open: centre the backdrop in the free space left of its text. Wide pictures (.wide, see fitBackdrop) still
   reach the right edge. Narrow clips end 6em past the free space and go on as their own mirror image, drawn on a
   canvas for every video frame; the canvas also has the unmirrored side, to blend over at the seam. (A CSS box reflection stutters on screen: its changes don't seem to be reported to the compositor.) */
@media (min-aspect-ratio: 1001/1000) {
    #pc-tv.panel .bg { --free: calc(100% - var(--w) + 3em); }
    #pc-tv.panel .layer > .pic { left: -6em; width: calc(var(--free) + 12em);
        -webkit-mask-image: linear-gradient(to left, transparent, #000 2em); }
    #pc-tv.panel .layer > canvas { display: block; left: -6em; width: calc(2 * (var(--free) + 12em)); }
    #pc-tv.panel .layer.wide > .pic { left: calc(var(--free) - 100%); width: calc(200% - var(--free)); -webkit-mask-image: none; }
    #pc-tv.panel .layer.wide > canvas { display: none; }
    #pc-tv.panel[data-side="left"] .layer > .pic { left: calc(100% - var(--free) - 6em); -webkit-mask-image: linear-gradient(to right, transparent, #000 2em); }
    #pc-tv.panel[data-side="left"] .layer > canvas { left: calc(100% + 6em - 2 * (var(--free) + 12em)); }
    #pc-tv.panel[data-side="left"] .layer.wide > .pic { left: 0; -webkit-mask-image: none; }
}
@media (max-width: 760px), (max-aspect-ratio: 1/1) {
    #pc-tv .btns > div { gap: .3em; }
    #pc-tv .btns button.text { padding: .6em .8em; }
}
@media (max-width: 1300px) { #pc-tv { --u: clamp(10px, min(1.3vw, 1.7vh), 16px); } }
@media (max-aspect-ratio: 1/1) {
    #pc-tv { --u: clamp(10px, 1.6vw, 26px); }
    #pc-tv { --w: calc(60% * var(--panel)); }
    #pc-tv .menu { top: auto; bottom: 23em; max-height: 45%; }
    #pc-tv .side { padding-bottom: 25em;
        -webkit-mask-image: linear-gradient(to top, transparent 25em, #000 33em); }
}`;
    document.head.appendChild(css);
    // Registered as numbers, so the two darkness settings can fade instead of jump.
    for (const name of ["--pc-tv-dimmed", "--pc-tv-dark"])
        try { CSS.registerProperty({ name, syntax: "<number>", inherits: true, initialValue: "0" }) } catch {}

    const PREF = "pc-tv:photo", FULL = "pc-tv:fullscreen";
    let photoOnly = localStorage.getItem(PREF) === "1";
    let ui = null;          // DOM references while open, null while closed
    let track = null;       // uri currently shown
    const PANELS = "pc-tv:panels";
    const shown = { queue: false, lyrics: false };   // side panel parts, remembered between openings
    for (const k of (localStorage.getItem(PANELS) || "").split(",")) if (k in shown) shown[k] = true;
    // Settings menu: [group, [key, label, { value: name }, default], ...]. A key starting with "--" is set as a CSS variable
    // on the root element, any other as a data attribute.
    const ONOFF = { on: "On", off: "Off" };
    const SETTINGS = [
        ["Panel",
            ["side", "Side", { left: "Left", right: "Right" }, "right"],
            ["order", "On top", { queue: "Queue", lyrics: "Lyrics" }, "queue"],
            ["--panel", "Width", { ".8": "Narrow", "1": "Normal", "1.2": "Wide" }, "1"],
            ["--dark", "Darkening", { "0": "Off", ".45": "Light", ".78": "Normal", ".92": "Strong" }, ".78"]],
        ["Queue",
            ["queue", "Align", { left: "Left", right: "Right" }, "left"],
            ["songs", "Songs shown with lyrics", { "1": "1", "2": "2", "3": "3", "5": "5" }, "3"]],
        ["Lyrics",
            ["lyrics", "Align", { left: "Left", center: "Centre", right: "Right" }, "left"],
            ["--lyric", "Text size", { ".8": "Small", "1": "Normal", "1.3": "Large" }, "1"],
            ["follow", "Scroll with the song", ONOFF, "on"],
            ["online", "Search other lyrics sites", ONOFF, "on"]],
        ["Song title",
            ["info", "Position", { left: "Left", center: "Centre", right: "Right" }, "left"],
            ["--title", "Text size", { ".75": "Small", "1": "Normal", "1.3": "Large" }, "1"],
            ["cover", "Album cover", ONOFF, "on"]],
        ["Background",
            ["mirror", "Beside narrow videos", { on: "Mirror", off: "Zoom in" }, "on"],
            ["--dimmed", "Dim the picture", { "0": "Off", ".25": "A bit", ".5": "More" }, "0"]],
        ["Controls",
            ["hide", "Hide after", { "3": "3 s", "10": "10 s", "0": "Never" }, "3"],
            ["--speed", "Animations", { "0": "Off", ".6": "Fast", "1": "Normal" }, matchMedia("(prefers-reduced-motion: reduce)").matches ? "0" : "1"]],
    ];
    const CHOSEN = "pc-tv:settings";
    const DEFAULTS = Object.fromEntries(SETTINGS.flatMap(([, ...items]) => items.map(([key, , , def]) => [key, def])));
    const set = { ...DEFAULTS };
    try {
        const saved = JSON.parse(localStorage.getItem(CHOSEN)) || {};
        for (const [, ...items] of SETTINGS) for (const [key, , options] of items) if (saved[key] in options) set[key] = saved[key];
    } catch { set.queue = "right" }   // the first version stored just "queue-right"
    let lyrics = null;      // [{ t, el }] when time-synced
    let plain = null;       // the <p> elements when not: scrolled along at an even pace, which is only a guess
    let handsOff = 0;       // no automatic scrolling before this time (the user scrolled)
    let lyricsRun = 0;
    let idleTimer, tick;

    const el = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    };
    // ── animation (what CSS transitions can't do) ──
    const wait = ms => new Promise(done => setTimeout(done, ms * set["--speed"]));   // not animation.finished: that stalls while the window is hidden
    function animate(e, frames, ms, { delay = 0, ...more } = {}) {
        const speed = +set["--speed"];
        if (speed) return e.animate(frames, { duration: ms * speed, delay: delay * speed, easing: "cubic-bezier(.33,1,.68,1)", fill: "backwards", ...more });
    }
    const appear = (e, delay = 0, from = "0 .8em") => animate(e, [{ offset: 0, opacity: 0, translate: from }], 350, { delay });
    const vanish = (e, ms = 160) => animate(e, [{ offset: 1, opacity: 0 }], ms, { fill: "forwards" });
    // A copy of e, in the same place, for fading out after e itself has changed or gone.
    function ghost(e, parent, left = e.offsetLeft, top = e.offsetTop, width = e.offsetWidth) {
        const g = e.cloneNode(true);
        g.classList.add("ghost");
        g.setAttribute("aria-hidden", "true");
        Object.assign(g.style, { left: left + "px", top: top + "px", width: width + "px" });
        parent.append(g);
        return g;
    }
    const fadeGhost = (g, ms = 200) => { vanish(g, ms); wait(ms).then(() => g.remove()) };
    // Where the children of a list are, as seen on screen; empty while it is hidden.
    const place = (e, box) => [e.offsetLeft + box.offsetLeft, e.offsetTop + box.offsetTop - box.scrollTop];
    const places = box => new Map(box.offsetParent ? [...box.children].filter(c => !c.classList.contains("ghost")).map(c => [c, place(c, box)]) : []);
    // Replaces the children of a list: those that stay slide to their new place, new ones fade in, the rest fade out.
    function morph(box, items, before = places(box)) {
        const now = [...box.children].filter(c => !c.classList.contains("ghost")), stay = new Set(items);
        const same = now.length === items.length && now.every((c, i) => c === items[i]);
        const gone = same ? [] : now.filter(c => !stay.has(c) && before.has(c)).map(c => [c, before.get(c), c.offsetWidth]);
        if (!same) box.replaceChildren(...items);
        if (!+set["--speed"] || !box.offsetParent) return;
        const high = box.clientHeight, seen = at => at[1] > box.offsetTop - 100 && at[1] < box.offsetTop + high;
        const moves = items.map(e => [e, before.get(e), place(e, box)]);   // measure all first, then animate
        let fresh = 0;
        for (const [e, from, to] of moves) {
            if (!seen(to)) continue;
            const x = from && from[0] - to[0], y = from && from[1] - to[1];
            if (!from || Math.abs(y) > high) appear(e, Math.min(fresh++, 14) * 25);
            else if (x || y) animate(e, [{ offset: 0, translate: `${x}px ${y}px` }], 400);
        }
        for (const [e, at, width] of gone)
            if (seen(at)) fadeGhost(ghost(e, box, at[0] - box.offsetLeft, at[1] - box.offsetTop + box.scrollTop, width));
    }
    const setIcon = (b, icon) => { if (b.dataset.icon !== icon) { b.dataset.icon = icon; b.innerHTML = svg(ICON[icon]) } };   // only a change plays the animation

    const button = (label, icon, onClick, cls = "") => {
        const b = el("button", cls);
        b.title = label;
        b.setAttribute("aria-label", label);
        if (icon) b.innerHTML = svg(ICON[icon]); else b.textContent = label;
        b.onclick = () => { onClick(); b.blur(); setTimeout(syncState, 150); };
        return b;
    };
    const imageUrl = u => u?.startsWith("spotify:image:") ? "https://i.scdn.co/image/" + u.slice(14)
        : u?.startsWith("spotify:mosaic:") ? "https://mosaic.scdn.co/300/" + u.slice(15).replaceAll(":", "") : u || "";
    const clock = ms => {
        const s = Math.max(0, Math.floor(ms / 1000));
        return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    };
    const cover = m => imageUrl(m.image_xlarge_url || m.image_large_url || m.image_url);
    const artists = m => Object.keys(m).filter(k => /^artist_name(:\d+)?$/.test(k))
        .sort((a, b) => (+a.split(":")[1] || 0) - (+b.split(":")[1] || 0)).map(k => m[k]).join(", ");

    // ── backdrop ──
    async function query(name, vars) {
        const def = S.GraphQL.Definitions[name];
        if (!def) return null;
        try { return (await S.GraphQL.Request(def, vars))?.data ?? null } catch { return null }
    }
    async function findCanvas(item) {
        const m = item.metadata || {};
        let c = { url: m["canvas.url"], type: m["canvas.type"], fileId: m["canvas.fileId"] };
        if (!c.url && !c.fileId) c = (await query("canvas", { trackUri: item.uri }))?.trackUnion?.canvas;
        return c?.url || c?.fileId ? { url: c.url, fileId: c.fileId, image: /IMAGE|GIF/i.test(c.type || "") } : null;
    }
    // The .mp4 behind canvas.url is H.264, which Spotify's Linux build can't decode. Its manifest also lists
    // VP9 versions, cut into segments: download those and play them through a MediaSource.
    async function vp9Clip(fileId) {
        const man = await S.CosmosAsync.get(`https://spclient.wg.spotify.com/manifests/v9/json/sources/${fileId}/options/supports_drm`);
        const c = man?.contents?.[0];
        if (!c) throw "no manifest";
        if (c.encryption_infos?.length) throw "encrypted";
        const sizes = c.profiles.filter(p => p.file_type === "webm" && p.video_codec === "vp9").sort((x, y) => x.video_width - y.video_width);
        const need = innerWidth * devicePixelRatio, size = sizes.find(p => p.video_width >= need) || sizes.at(-1);
        if (!size) throw "no vp9";
        const start = c.start_time_millis / 1000, end = Math.min(c.end_time_millis / 1000, start + 30);
        const paths = [man.initialization_template];
        for (let s = start; s < end; s += c.segment_length) paths.push(man.segment_template.replace("{{segment_timestamp}}", s));
        const load = async path => {
            for (const base of man.base_urls) {
                try {
                    const res = await fetch(base + path.replace("{{profile_id}}", size.id).replace("{{file_type}}", "webm"), { signal: AbortSignal.timeout(15000) });
                    if (res.ok) return await res.arrayBuffer();
                } catch {}
            }
            throw "segment failed";
        };
        const parts = await Promise.all(paths.map(load));
        const media = new MediaSource(), url = URL.createObjectURL(media);
        media.addEventListener("sourceopen", async () => {
            URL.revokeObjectURL(url);
            try {
                const buf = media.addSourceBuffer('video/webm; codecs="vp9"');
                for (const part of parts) {
                    buf.appendBuffer(part);
                    await new Promise((ok, bad) => { buf.onupdateend = ok; buf.onerror = bad });
                }
                media.endOfStream();   // gives it an end, so it can loop
            } catch { if (media.readyState === "open") media.endOfStream("decode") }
        }, { once: true });
        return url;
    }
    // Last result, readable from Spotify's storage when a clip doesn't show up.
    const note = text => localStorage.setItem("pc-tv:video", text);
    const photos = new Map();
    // Best first. Many artists have no header photo, some no gallery; nearly all have a profile picture.
    async function artistPhotos(uri) {
        if (!uri) return [];
        if (photos.has(uri)) return photos.get(uri);
        const a = (await query("queryArtistOverview", { uri, locale: "", preReleaseV2: false }))?.artistUnion;
        if (!a) return [];
        const widest = s => [...(s || [])].sort((x, y) => (y.maxWidth || y.width || 0) - (x.maxWidth || x.width || 0))[0]?.url;
        const urls = [a.headerImage?.data?.sources, a.headerImage?.sources, a.visuals?.gallery?.items?.[0]?.sources,
            a.visuals?.avatarImage?.sources].map(widest).filter(Boolean);
        photos.set(uri, urls);
        return urls;
    }
    // Is the picture wide enough to be centred in the free space and still reach the right edge?
    function fitBackdrop() {
        const free = innerWidth - ui.side.offsetWidth + 3 * parseFloat(getComputedStyle(ui.root).fontSize);
        for (const layer of ui.bg.children) {
            const [w, h] = mediaSize(layer.querySelector(".pic"));
            layer.classList.toggle("wide", set.mirror === "off" || w / h * innerHeight >= 2 * innerWidth - free);
            drawMirror(layer);
        }
    }
    const mediaSize = e => [e.videoWidth || e.naturalWidth || 1, e.videoHeight || e.naturalHeight || 1];
    // The picture as it is cropped on screen, and next to it, on the panel's side, the same again mirrored.
    function drawMirror(layer) {
        const canvas = layer.querySelector("canvas"), pic = layer.querySelector(".pic");
        if (!canvas.offsetWidth) return;   // hidden: no panel, or wide
        const [w, h] = mediaSize(pic), box = canvas.offsetWidth / 2 / canvas.offsetHeight;
        const half = Math.round(canvas.offsetWidth / 2 * devicePixelRatio), high = Math.round(canvas.offsetHeight * devicePixelRatio);
        if (canvas.width !== 2 * half || canvas.height !== high) Object.assign(canvas, { width: 2 * half, height: high });
        const sw = Math.min(w, h * box), sh = Math.min(h, w / box), ctx = canvas.getContext("2d");
        for (const i of [0, 1]) {
            const flip = i === (set.side === "left" ? 0 : 1);
            ctx.setTransform(flip ? -1 : 1, 0, 0, 1, (flip ? i + 1 : i) * half, 0);
            ctx.drawImage(pic, (w - sw) / 2, (h - sh) * .3, sw, sh, 0, 0, half, high);
        }
    }
    // One line: shrink long titles, down to 60%, before the ellipsis takes over.
    function fitTitle() {
        const t = ui.title;
        t.style.setProperty("--fit", 1);
        const cover = ui.cover.offsetWidth;   // 0 when hidden
        const room = ui.ctl.clientWidth - (cover && cover + parseFloat(getComputedStyle(ui.cover.parentElement).columnGap));
        t.style.setProperty("--fit", Math.max(.6, Math.min(1, room / t.scrollWidth * .995)));
    }
    // Resolves true once the layer is on screen, false when it can't be loaded or is out of date.
    function show(kind, url, valid) {
        return new Promise(done => {
            const e = el(kind === "video" ? "video" : "img", "pic"), layer = el("div", "layer"), mirror = el("canvas");
            if (kind === "cover") layer.classList.add("cover");
            layer.append(mirror, e);
            const fail = () => { clearTimeout(timer); layer.remove(); done(false) };
            const timer = setTimeout(fail, 15000);
            const ready = () => {
                clearTimeout(timer);
                if (!valid()) return fail();
                const old = [...ui.bg.children].filter(c => c !== layer);
                fitBackdrop();
                layer.getBoundingClientRect();
                layer.classList.add("on");
                if (kind === "video") {
                    const frame = () => {
                        if (!layer.isConnected) return;
                        drawMirror(layer);
                        e.requestVideoFrameCallback(frame);
                    };
                    e.requestVideoFrameCallback(frame);
                }
                setTimeout(() => old.forEach(o => o.remove()), 950);
                if (kind === "video" && S.Player.isPlaying()) e.play().catch(() => {});
                done(true);
            };
            e.onerror = fail;
            if (kind === "video") {
                e.muted = e.loop = e.playsInline = true;
                e.preload = "auto";
                e.onloadeddata = ready;
            } else e.onload = ready;
            e.src = url;
            ui.bg.append(layer);
        });
    }
    let bgRun = 0, noClip = false;
    async function updateBackdrop(item) {
        const run = ++bgRun, valid = () => ui && run === bgRun;
        const m = item.metadata || {};
        const video = async () => {
            const c = await findCanvas(item);
            if (!valid()) return;
            if (!c) { note("no canvas " + item.uri); return }
            if (c.image) return show("image", c.url, valid);
            let why = "no file id";
            if (c.fileId) {
                try {
                    const url = await vp9Clip(c.fileId);
                    if (!valid()) return;
                    if (await show("video", url, valid)) { note("vp9 ok " + item.uri); return true }
                    why = "vp9 didn't play";
                } catch (e) { why = String(e?.message || e) }
            }
            if (!valid()) return;
            const ok = !!c.url && await show("video", c.url, valid);
            if (valid()) note((ok ? "mp4 ok, " : "failed, ") + why + " " + item.uri);
            return ok;
        };
        const photo = async () => {
            for (const url of await artistPhotos(m.artist_uri || item.artists?.[0]?.uri))
                if (!valid() || await show("image", url, valid)) return true;
        };
        noClip = false;
        syncState();
        for (const source of photoOnly ? [photo, video] : [video, photo]) {
            if (await source() || !valid()) return;
            if (source === video) { noClip = true; syncState() }
        }
        if (valid() && cover(m)) await show("cover", cover(m), valid);
    }

    // ── side panel ──
    function row(m, uri) {
        const r = el("div", "row"), img = el("img"), t = el("div");
        img.src = imageUrl(m.image_url || m.image_small_url || m.image_large_url);
        img.alt = "";
        t.append(el("b", "", m.title || uri), el("span", "", artists(m)));
        r.append(img, t);
        return r;
    }
    // before: positions from places(), when the layout has already changed since.
    function drawQueue(before) {
        if (!ui || !shown.queue) return;
        const box = ui.queueBox, both = shown.lyrics, item = S.Player.data?.item;
        const next = (S.Queue?.nextTracks || []).map(t => t.contextTrack || t)
            .filter(t => t.uri && t.metadata?.title && t.uri !== "spotify:delimiter").slice(0, both && !ui.lyricsBox.classList.contains("none") ? +set.songs : 20);
        // Rows are kept between draws, so a song that moves up is the same element.
        const old = ui.rows, count = {}, items = [];
        const add = (key, make) => {
            const id = key + "|" + (count[key] = (count[key] || 0) + 1), e = old.get(id) || make();
            ui.rows.set(id, e);
            items.push(e);
        };
        const song = (m, uri) => add([uri, m.title, m.image_url].join("|"), () => row(m, uri));
        ui.rows = new Map();
        const wasAt = before?.get(ui.lyricsBox) ?? ui.lyricsBox.offsetTop;
        if (!both && item) { add("now", () => el("h3", "", "Now playing")); song(item.metadata || {}, item.uri) }
        add("next", () => el("h3", "", "Next in queue"));
        if (next.length) next.forEach(t => song(t.metadata, t.uri));
        else add("none", () => el("span", "", "Nothing queued"));
        morph(box, items, before);
        const moved = both ? wasAt - ui.lyricsBox.offsetTop : 0;
        if (moved) animate(ui.lyricsBox, [{ offset: 0, translate: `0 ${moved}px` }], 400);
    }
    // Every lyrics source returns { synced, lines: [{ t, text }] } or null.
    async function spotifyLyrics(uri) {
        try {
            const d = (await S.CosmosAsync.get("https://spclient.wg.spotify.com/color-lyrics/v2/track/" + uri.split(":")[2]
                + "?format=json&vocalRemoval=false&market=from_token"))?.lyrics;
            return d?.lines?.length ? { synced: d.syncType === "LINE_SYNCED",
                lines: d.lines.map(l => ({ t: +l.startTimeMs, text: l.words })) } : null;
        } catch { return null }
    }
    // Drops "(feat. X)", "- 2011 Remaster" and the like, but keeps "(Remix)", "(Live)": those are other recordings.
    const EXTRA = "feat\\.?|ft\\.?|featuring|with|(?:\\d{4} )?(?:digital )?remaster(?:ed)?|explicit|bonus track|(?:theme )?from";
    const cleanTitle = s => s.replace(new RegExp(`\\s*[([](?:${EXTRA})(?![a-z])[^)\\]]*[)\\]]`, "gi"), "")
        .replace(new RegExp(`\\s+-\\s+(?:${EXTRA})(?![a-z]).*$`, "i"), "").trim() || s;
    const plainText = s => (s || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    async function lrclib(path, params) {
        try {
            const r = await fetch(`https://lrclib.net/api/${path}?` + new URLSearchParams(params), { signal: AbortSignal.timeout(10000) });
            return r.ok ? await r.json() : null;
        } catch { return null }
    }
    function parseLrclib(d) {
        if (d?.instrumental) return { synced: false, lines: [{ t: 0, text: "Instrumental" }] };
        const lines = [];
        for (const line of (d?.syncedLyrics || "").split("\n")) {
            const text = line.replace(/\[[^\]]*\]|<[\d:.]+>/g, "").replace(/\s+/g, " ").trim();
            for (const [, min, sec] of line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)) lines.push({ t: (min * 60 + +sec) * 1000, text });
        }
        if (lines.length) return { synced: true, lines: lines.sort((a, b) => a.t - b.t) };
        return d?.plainLyrics ? { synced: false, lines: d.plainLyrics.trim().split("\n").map(text => ({ t: 0, text })) } : null;
    }
    async function lrclibLyrics(m, seconds) {
        const title = m.title, artist = m.artist_name;
        if (!title || !artist || !seconds) return null;
        const exact = parseLrclib(await lrclib("get", { track_name: title, artist_name: artist, album_name: m.album_title || "", duration: Math.round(seconds) }));
        if (exact?.synced) return exact;
        const short = cleanTitle(title), want = plainText(short), who = plainText(artist);
        const found = await lrclib("search", { track_name: short, artist_name: artist });
        const hits = (Array.isArray(found) ? found : [])
            .filter(d => plainText(cleanTitle(d.trackName || "")) === want && plainText(d.artistName).includes(who))
            .map(d => ({ d, off: Math.abs(d.duration - seconds) })).sort((a, b) => a.off - b.off);
        // timings only fit a recording of the same length; plain text is fine from a slightly different one
        const synced = hits.find(h => h.off <= 3 && h.d.syncedLyrics);
        if (synced) return parseLrclib(synced.d);
        const plain = hits.find(h => h.off <= 20 && h.d.plainLyrics);
        return exact || (plain ? parseLrclib({ plainLyrics: plain.d.plainLyrics }) : null);
    }
    async function neteaseLyrics(m, seconds) {
        if (!m.title || !m.artist_name || !seconds) return null;
        const short = cleanTitle(m.title), want = plainText(short), who = plainText(m.artist_name);
        const get = async path => {
            try {
                return await Promise.race([S.CosmosAsync.get("https://music.163.com/api/" + path),
                    new Promise(done => setTimeout(done, 10000, null))]);
            } catch { return null }
        };
        const found = await get("search/get?type=1&limit=10&s=" + encodeURIComponent(m.artist_name + " " + short));
        const song = (found?.result?.songs || []).find(s => plainText(cleanTitle(s.name || "")) === want
            && s.artists?.some(a => plainText(a.name) === who) && Math.abs(s.duration / 1000 - seconds) <= 3);
        if (!song) return null;
        const d = parseLrclib({ syncedLyrics: (await get(`song/lyric?id=${song.id}&lv=1&kv=1&tv=-1`))?.lrc?.lyric });
        if (!d) return null;
        // leave out blanks, section tags and the Chinese credit lines ("composer : name")
        d.lines = d.lines.filter(l => l.text && !/^[^:：]*[\u4e00-\u9fff][^:：]*[:：]/.test(l.text));
        return d.lines.length > 3 ? d : null;
    }
    const lyricsCache = new Map();
    async function findLyrics(item, seconds) {
        if (lyricsCache.has(item.uri)) return lyricsCache.get(item.uri);
        const own = await spotifyLyrics(item.uri);
        let best = own;
        for (const source of [lrclibLyrics, neteaseLyrics]) {
            if (best?.synced || set.online === "off") break;
            const d = await source(item.metadata || {}, seconds);
            if (d && (!best || d.synced)) best = d;
        }
        if (best) lyricsCache.set(item.uri, best);
        return best;
    }
    async function drawLyrics() {
        if (!ui || !shown.lyrics) return;
        const item = S.Player.data?.item, box = ui.lyricsBox, here = ui, run = ++lyricsRun;
        const stale = () => ui !== here || !shown.lyrics || run !== lyricsRun;
        lyrics = plain = null;
        handsOff = 0;
        const search = item ? findLyrics(item, (S.Player.getDuration() || +item.metadata?.duration || 0) / 1000) : Promise.resolve(null);
        const fill = (...lines) => {
            for (const a of box.getAnimations()) a.cancel();
            box.replaceChildren(...lines);
            appear(box);
        };
        if (box.firstChild && box.offsetParent) {
            vanish(box);
            await wait(160);
            if (stale()) return;
        }
        // Only say so when it takes a moment. The size stays as it was until the result is in.
        if (await Promise.race([search.then(() => false), new Promise(done => setTimeout(done, 100, true))])) {
            if (stale()) return;
            box.className = box.classList.contains("none") ? "lyrics none" : "lyrics";
            fill(el("h3", "", "Loading lyrics…"));
        }
        const data = await search;
        if (stale()) return;
        if (!data || !data.synced && data.lines.length < 2) {
            box.className = "lyrics none";
            fill(el("h3", "", data?.lines[0]?.text || "No lyrics found for this track"));
            return drawQueue();   // its length depends on whether there are lyrics
        }
        const { synced } = data;
        box.className = "lyrics " + (synced ? "synced" : "plain");
        const lines = data.lines.map(({ t, text }) => {
            const p = el("p", "", text || (synced ? "♪" : "\u00a0"));
            if (synced) p.onclick = () => S.Player.seek(t);
            return { t, el: p };
        });
        fill(...lines.map(l => l.el));
        box.scrollTo({ top: 0, behavior: "instant" });
        if (synced) lyrics = lines;
        else if (lines.length > 1) {
            plain = lines.map(l => l.el);
            box.prepend(el("small", "", "Not timed, scrolling is approximate"));
        }
        drawQueue();
    }
    function layoutPanel() {
        const { queue, lyrics: lyr } = shown;
        ui.root.classList.toggle("panel", queue || lyr);
        const joins = lyr && ui.lyricsBox.hidden && ui.side.classList.contains("on");
        if (queue || lyr) {   // while fading out, keep what was there
            ui.side.className = "side on" + (queue && lyr ? " both" : "");
            ui.queueBox.hidden = !queue;
            ui.lyricsBox.hidden = !lyr;
        } else ui.side.classList.remove("on");
        if (joins) appear(ui.lyricsBox);
        ui.queue.classList.toggle("on", queue);
        ui.lyrics.classList.toggle("on", lyr);
        fitBackdrop();
        setTimeout(() => ui && fitBackdrop(), 550);   // again once the picture has moved into place
    }
    function togglePanel(name) {
        shown[name] = !shown[name];
        localStorage.setItem(PANELS, Object.keys(shown).filter(k => shown[k]).join(","));
        const box = name === "lyrics" ? ui.lyricsBox : ui.queueBox, here = ui;
        const apply = () => {
            const before = places(ui.queueBox);
            if (ui.lyricsBox.offsetParent) before.set(ui.lyricsBox, ui.lyricsBox.offsetTop);
            layoutPanel();
            drawQueue(before);   // its length depends on whether lyrics are shown too
        };
        if (!shown[name] && (shown.queue || shown.lyrics) && +set["--speed"]) {   // the other part stays: fade this one out, then use its space
            ui[name].classList.remove("on");
            const out = vanish(box, 140);
            wait(140).then(() => { if (ui === here) { apply(); out.cancel() } });
            return;
        }
        apply();
        if (name === "lyrics" && shown.lyrics) drawLyrics();
    }

    // ── settings ──
    function settingsMenu() {
        const menu = el("div", "menu");
        menu.hidden = true;
        for (const [group, ...items] of SETTINGS) {
            menu.append(el("h3", "", group));
            for (const [key, label, options] of items) {
                const line = el("div", "set"), choices = el("div");
                choices.setAttribute("role", "radiogroup");
                choices.setAttribute("aria-label", group + ": " + label);
                // number-like keys would be listed out of order, so sort those by value
                for (const [value, name] of Object.entries(options).sort(([a], [b]) => a - b || 0)) {
                    const b = el("button", "", name);
                    b.setAttribute("role", "radio");
                    Object.assign(b.dataset, { key, value });
                    b.onclick = () => change({ [key]: value });
                    choices.append(b);
                }
                line.append(el("span", "", label), choices);
                menu.append(line);
            }
        }
        const reset = el("button", "reset", "Reset to defaults");
        reset.onclick = () => change(DEFAULTS);
        menu.append(reset);
        return menu;
    }
    function applySettings() {
        for (const [key, value] of Object.entries(set))
            if (key.startsWith("--")) ui.root.style.setProperty(key, value); else ui.root.dataset[key] = value;
        for (const b of ui.menu.querySelectorAll("[role=radio]")) b.setAttribute("aria-checked", set[b.dataset.key] === b.dataset.value);
    }
    function change(values) {
        const online = set.online, changed = Object.keys(values).filter(key => set[key] !== values[key]);
        Object.assign(set, values);
        localStorage.setItem(CHOSEN, JSON.stringify(set));
        applySettings();
        layoutPanel();
        fitTitle();
        drawQueue();
        if (set.online !== online) { lyricsCache.clear(); drawLyrics() }
        else refindLine();
        progress();
        wake();
        // what jumps to a new place or size fades in there
        const part = { side: ui.root.querySelectorAll(".side, .dim"), order: [ui.side], "--panel": [ui.side], queue: [ui.queueBox], lyrics: [ui.lyricsBox], "--lyric": [ui.lyricsBox],
            info: [ui.meta], "--title": [ui.meta], cover: [ui.meta] };
        for (const e of new Set(changed.flatMap(key => [...part[key] || []]))) animate(e, [{ offset: 0, opacity: 0 }], 400);
    }
    // After lines have moved: progress() then scrolls to the current one again.
    const refindLine = () => { for (const l of lyrics || []) l.el.classList.remove("now") };
    function toggleMenu(on = ui.menu.hidden) {
        ui.menu.hidden = !on;
        ui.settings.classList.toggle("on", on);
        ui.settings.setAttribute("aria-expanded", on);
        wake();
    }

    // ── playlists ──
    async function allPlaylists() {
        const { RootlistAPI, UserAPI } = S.Platform, found = [];
        const walk = (items, folder) => {
            for (const i of items || [])
                if (i.type === "folder") walk(i.items, i.name);
                else if (i.type === "playlist") found.push({ uri: i.uri, name: i.name || "Untitled", image: imageUrl(i.images?.[0]?.url), folder, songs: i.totalLength });
        };
        walk((await RootlistAPI.getContents()).items);
        const me = await UserAPI?.getUser?.().catch(() => null);
        if (me?.username) found.unshift({ uri: `spotify:user:${encodeURIComponent(me.username)}:collection`, name: "Liked Songs", icon: "heart" });
        return found;
    }
    function listCard(p) {
        const b = el("button"), art = el("div", "art");
        const blank = () => { art.innerHTML = svg(ICON[p.icon || "lists"]) };
        if (p.image) {
            const img = el("img");
            Object.assign(img, { loading: "lazy", alt: "", onerror: blank, src: p.image });
            art.append(img);
        } else blank();
        const info = [p.folder, p.songs > 0 && `${p.songs} ${p.songs === 1 ? "song" : "songs"}`].filter(Boolean).join(" · ");
        b.append(art, el("b", "", p.name), el("span", "", info || "\u00a0"));
        b.title = p.name;
        b.onclick = async () => {
            toggleLists(false);
            try { await S.Player.playUri(p.uri) } catch { S.showNotification?.("Couldn't play " + p.name, true) }
        };
        return b;
    }
    function drawLists(before) {
        const { grid, search, all, cards } = ui.lists, raw = search.value.trim().toLowerCase(), want = plainText(raw);
        const hits = all.filter(p => {
            const text = `${p.name} ${p.folder || ""}`;
            return text.toLowerCase().includes(raw) || want && plainText(text).includes(want);
        });
        const items = hits.map(p => {
            if (!cards.has(p)) cards.set(p, listCard(p));
            cards.get(p).classList.toggle("on", p.uri === S.Player.data?.context?.uri);
            return cards.get(p);
        });
        if (!hits.length) items.push(el("p", "", all.length ? "No playlist matches your search" : "You have no playlists yet"));
        before ??= places(grid);
        grid.scrollTop = 0;
        morph(grid, items, before);
    }
    async function toggleLists(on = ui.lists.root.hidden) {
        const { root, grid, search } = ui.lists, here = ui;
        root.hidden = !on;
        ui.root.classList.toggle("browse", on);
        wake();
        if (!on) return search.blur();
        toggleMenu(false);
        search.value = "";
        search.focus();
        if (ui.lists.all) drawLists(new Map()); else grid.replaceChildren(el("p", "", "Loading playlists…"));
        let all = null;
        try { all = await allPlaylists() } catch {}
        if (ui !== here || root.hidden) return;
        if (all) {
            const same = JSON.stringify(all) === JSON.stringify(ui.lists.all);
            if (same) return;   // keep the cards
            ui.lists.all = all;
            drawLists();
        } else if (!ui.lists.all) grid.replaceChildren(el("p", "", "Couldn't load your playlists"));
    }
    function listsView() {
        const root = el("div", "lists"), head = el("header"), search = el("input"), grid = el("div", "grid");
        root.hidden = true;
        root.setAttribute("role", "dialog");
        root.setAttribute("aria-label", "Playlists");
        Object.assign(search, { type: "text", placeholder: "Search playlists", spellcheck: false });
        search.setAttribute("aria-label", "Search playlists");
        search.oninput = () => { if (ui.lists.all) drawLists() };
        head.append(el("h2", "", "Playlists"), search, button("Close playlists", "close", () => toggleLists(false)));
        root.append(head, grid);
        return { root, grid, search, all: null, cards: new WeakMap() };
    }

    // ── state ──
    function syncTrack() {
        const item = S.Player.data?.item;
        if (!ui || !item) return;
        syncState();
        if (item.uri === track) return;
        const first = track === null, m = item.metadata || {}, src = cover(m);
        track = item.uri;
        for (const g of ui.meta.querySelectorAll(".ghost")) g.remove();
        const oldText = !first && +set["--speed"] && ghost(ui.text, ui.meta);
        const oldCover = oldText && src !== ui.cover.src && ui.cover.offsetWidth && ghost(ui.cover, ui.meta);
        ui.title.textContent = m.title || item.name || "";
        ui.artist.textContent = artists(m);
        fitTitle();
        if (oldText) { fadeGhost(oldText, 150); appear(ui.text, 110, "1em 0") }
        if (oldCover) {   // stays on top until the new one has loaded
            const swap = () => { clearTimeout(late); fadeGhost(oldCover, 450) }, late = setTimeout(swap, 2000);
            ui.cover.onload = ui.cover.onerror = swap;
        } else ui.cover.onload = ui.cover.onerror = null;
        ui.cover.src = src;
        updateBackdrop(item);
        drawQueue();
        drawLyrics();
    }
    function syncState() {
        if (!ui) return;
        const playing = S.Player.isPlaying();
        setIcon(ui.play, playing ? "pause" : "play");
        ui.shuffle.classList.toggle("on", !!S.Player.getShuffle());
        const rep = S.Player.getRepeat();
        ui.repeat.className = rep === 2 ? "one on" : rep ? "on" : "";
        ui.heart.classList.toggle("on", !!S.Player.getHeart());
        const label = photoOnly ? "Photo" : noClip ? "No video" : "Video";
        if (ui.video.textContent !== label) {
            ui.video.textContent = label;
            animate(ui.video, [{ offset: 0, opacity: 0 }], 300);
        }
        for (const v of ui.bg.querySelectorAll("video")) playing ? v.play().catch(() => {}) : v.pause();
    }
    function progress() {
        if (!ui) return;
        const pos = S.Player.getProgress(), len = S.Player.getDuration() || 1;
        ui.bar.style.setProperty("--p", Math.min(100, pos / len * 100) + "%");
        ui.pos.textContent = clock(pos);
        if (Date.now() > volHold) {
            const v = S.Player.getVolume() || 0;
            if (Math.abs(v - ui.vol.value) > .015) glideVolume(v); else drawVolume(v);
        }
        ui.len.textContent = clock(len);
        if (shown.lyrics && lyrics) {
            let now = null;
            for (const l of lyrics) { if (l.t <= pos) now = l.el; else break }
            if (now && !now.classList.contains("now")) {
                for (const l of lyrics) l.el.classList.toggle("now", l.el === now);
                if (set.follow === "on" && Date.now() > handsOff) {
                    const high = ui.lyricsBox.clientHeight;   // 40% down, or centred where a long line wouldn't fit below that
                    ui.lyricsBox.scrollTo({ top: now.offsetTop - Math.min(high * .4, Math.max(0, (high - now.offsetHeight) / 2)), behavior: +set["--speed"] ? "smooth" : "instant" });
                }
            }
        } else if (shown.lyrics && plain && set.follow === "on" && Date.now() > handsOff) {
            const top = plain[0].offsetTop, last = plain[plain.length - 1];
            const at = top + (last.offsetTop + last.offsetHeight - top) * Math.min(1, pos / len);
            ui.lyricsBox.scrollTo({ top: at - ui.lyricsBox.clientHeight * .4, behavior: +set["--speed"] ? "smooth" : "instant" });
        }
    }
    function wake() {
        if (!ui) return;
        ui.root.classList.remove("idle");
        clearTimeout(idleTimer);
        if (set.hide === "0") return;
        idleTimer = setTimeout(() => {
            if (!ui || !ui.menu.hidden || !ui.lists.root.hidden) return;   // closing them starts the timer again
            ui.root.style.setProperty("--drop", ui.ctl.offsetHeight + "px");
            ui.root.classList.add("idle");
        }, set.hide * 1000);
    }
    function onResize() {
        fitBackdrop();
        fitTitle();
        refindLine();
        wake();   // the idle position depends on the size
    }
    function togglePhoto() {
        photoOnly = !photoOnly;
        localStorage.setItem(PREF, photoOnly ? "1" : "0");
        syncState();
        if (S.Player.data?.item) updateBackdrop(S.Player.data.item);
    }
    // The slider moves at once; Spotify gets at most one change per 80 ms and its answer is ignored while that settles.
    let volTimer, volWant = 0, volHold = 0, volBefore = .5;
    function drawVolume(v) {
        ui.vol.value = v;
        ui.vol.style.setProperty("--p", v * 100 + "%");
        setIcon(ui.mute, v > 0 ? "sound" : "muted");
    }
    let volFrame;
    function glideVolume(v) {
        const from = +ui.vol.value, start = performance.now(), here = ui, ms = 160 * set["--speed"];
        cancelAnimationFrame(volFrame);
        if (!ms) return drawVolume(v);
        const step = t => {
            if (ui !== here) return;
            const k = Math.min(1, Math.max(0, (t - start) / ms));
            drawVolume(k < 1 ? from + (v - from) * (1 - (1 - k) ** 3) : v);
            if (k < 1) volFrame = requestAnimationFrame(step);
        };
        volFrame = requestAnimationFrame(step);
    }
    function setVolume(v, draw = glideVolume) {
        volWant = Math.min(1, Math.max(0, v));
        volHold = Date.now() + 700;
        draw(volWant);
        volTimer ??= setTimeout(() => { volTimer = null; S.Player.setVolume(volWant) }, 80);
    }
    const volumeNow = () => Date.now() < volHold ? volWant : +ui.vol.value;   // the slider may still be on its way
    const volume = d => setVolume(volumeNow() + d);
    function toggleMute() {
        const now = volumeNow();
        if (now > 0) volBefore = now;
        setVolume(now > 0 ? 0 : volBefore);
    }
    const KEYS = {
        Escape: () => ui.menu.hidden ? close() : toggleMenu(false), " ": () => S.Player.togglePlay(),
        ArrowLeft: () => S.Player.back(), ArrowRight: () => S.Player.next(),
        ArrowUp: () => volume(.05), ArrowDown: () => volume(-.05),
        l: () => togglePanel("lyrics"), q: () => togglePanel("queue"), v: togglePhoto, f: toggleFull, s: () => toggleMenu(), m: toggleMute, p: () => toggleLists(),
    };
    function onKey(e) {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        if (!ui.lists.root.hidden) {   // typing a search: keep the keys from our shortcuts and Spotify's
            e.stopImmediatePropagation();
            if (e.key === "Escape") { e.preventDefault(); toggleLists(false) }
            else if (e.key === "Enter" && e.target === ui.lists.search && ui.lists.search.value.trim()) ui.lists.grid.querySelector("button")?.click();
            return;
        }
        const run = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
        if (!run) return;
        e.preventDefault();
        e.stopImmediatePropagation();   // Spotify has its own Space/arrow shortcuts
        wake();
        if (!e.repeat || e.key === "ArrowUp" || e.key === "ArrowDown") run();
    }
    const enterFull = () => document.documentElement.requestFullscreen?.().catch(() => {});
    function toggleFull() {
        const on = !document.fullscreenElement;
        localStorage.setItem(FULL, on ? "1" : "0");
        if (on) enterFull(); else document.exitFullscreen().catch(() => {});
    }
    const onFullscreen = () => ui?.full.classList.toggle("on", !!document.fullscreenElement);

    function open() {
        if (ui || !S.Player.data?.item) return;
        const root = el("div");
        root.id = "pc-tv";
        const bg = el("div", "bg"), side = el("div", "side"), bottom = el("div", "bottom");
        const meta = el("div", "meta"), text = el("div"), ctl = el("div", "ctl");
        const img = el("img"), title = el("h1", "title"), artist = el("p", "artist");
        const queueBox = el("div", "queue"), lyricsBox = el("div", "lyrics");
        img.alt = "";
        text.append(title, artist);
        meta.append(img, text);

        const bar = el("div", "bar"), time = el("div", "time"), pos = el("span"), len = el("span");
        bar.append(el("i"));
        bar.onclick = e => {
            const r = bar.getBoundingClientRect();
            S.Player.seek(Math.round((e.clientX - r.left) / r.width * S.Player.getDuration()));
        };
        time.append(pos, len);

        const btns = el("div", "btns"), left = el("div"), mid = el("div"), right = el("div");
        const heart = button("Save to Liked Songs", "heart", () => S.Player.toggleHeart(), "heart");
        const shuffle = button("Shuffle", "shuffle", () => S.Player.toggleShuffle());
        const play = button("Play or pause", "play", () => S.Player.togglePlay(), "play");
        const repeat = button("Repeat", "repeat", () => S.Player.toggleRepeat());
        const video = button("Video", null, togglePhoto, "text");
        const lyr = button("Lyrics", null, () => togglePanel("lyrics"), "text");
        const queue = button("Queue", null, () => togglePanel("queue"), "text");
        video.title = "Switch between video and artist photo";
        const mute = button("Mute", "sound", toggleMute), vol = el("input", "vol");
        Object.assign(vol, { type: "range", min: 0, max: 1, step: .01, title: "Volume" });
        vol.setAttribute("aria-label", "Volume");
        vol.oninput = () => { cancelAnimationFrame(volFrame); setVolume(+vol.value, drawVolume) };
        vol.onchange = () => vol.blur();
        for (const e of [mute, vol]) e.addEventListener("wheel", w => { w.preventDefault(); volume(w.deltaY < 0 ? .05 : -.05) }, { passive: false });
        left.append(heart, video, mute, vol);
        mid.append(shuffle, button("Previous", "prev", () => S.Player.back()), play,
            button("Next", "next", () => S.Player.next()), repeat);
        const full = button("Fullscreen", "full", toggleFull);
        const settings = button("Settings", "settings", () => toggleMenu());
        right.append(lyr, queue, button("Playlists", "lists", () => toggleLists()), settings, full);
        btns.append(left, mid, right);
        ctl.append(bar, time, btns);
        bottom.append(meta, ctl);
        root.append(bg, el("div", "dim"), el("div", "shade"), side, bottom, button("Close", "close", () => close(), "x"));

        ui = { root, bg, side, ctl, meta, text, rows: new Map(), title, artist, cover: img, bar, pos, len, heart, shuffle, play, repeat, video, mute, vol, lyrics: lyr, queue, settings, full, queueBox, lyricsBox };
        ui.menu = settingsMenu();
        ui.lists = listsView();
        root.append(ui.menu, ui.lists.root);
        applySettings();
        track = null;
        document.body.append(root);
        document.addEventListener("fullscreenchange", onFullscreen);
        onFullscreen();
        if (localStorage.getItem(FULL) === "1") enterFull();
        window.addEventListener("keydown", onKey, true);
        window.addEventListener("resize", onResize);
        animate(root, [{ offset: 0, opacity: 0, scale: 1.04 }], 350);
        root.addEventListener("pointermove", wake);
        root.addEventListener("pointerdown", e => {
            if (!ui.menu.hidden && !ui.menu.contains(e.target) && !settings.contains(e.target)) toggleMenu(false);
            wake();
        });
        side.append(queueBox, lyricsBox);
        layoutPanel();
        lyricsBox.addEventListener("wheel", () => { handsOff = Date.now() + 6000 }, { passive: true });
        tick = setInterval(progress, 250);
        syncTrack();
        progress();
        wake();
    }
    function close() {
        if (!ui) return;
        const { root } = ui;
        ui = null;
        bgRun++;
        clearInterval(tick);
        clearTimeout(idleTimer);
        document.removeEventListener("fullscreenchange", onFullscreen);
        window.removeEventListener("keydown", onKey, true);
        window.removeEventListener("resize", onResize);
        root.inert = true;   // no clicks or keys while it fades
        vanish(root, 220);
        wait(220).then(() => root.remove());
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }

    S.Player.addEventListener("songchange", syncTrack);
    S.Player.addEventListener("onplaypause", syncState);
    S.Platform.PlayerAPI?._events?.addListener?.("queue_update", () => setTimeout(drawQueue, 100));
    new S.Playbar.Button("TV mode", svg(ICON.tv, 16), open);
})();
