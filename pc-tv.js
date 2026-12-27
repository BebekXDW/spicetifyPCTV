// pc-tv: Spotify's TV-style now-playing screen, opened with the TV button in the player bar.
// Backdrop: the track's Canvas (looping video) -> an artist photo (header, gallery, profile picture) -> cover art.
// In photo mode the artist photo comes first.
// Lyrics: Spotify's own, and lrclib.net (gets title, artist, album, length) when those are missing or not
// synced, then NetEase Music (title and artist, through Spicetify's CORS relay) if there are still no timings.
// Lyrics and Queue are separate toggles; with both on, the next 3 songs sit above the lyrics.
// Keys while open: Space play/pause, Left/Right previous/next, Up/Down volume, L lyrics, Q queue,
// V video/photo, F fullscreen, Esc close. Fills the window unless fullscreen is switched on. Controls and cursor hide after 3 s without input.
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
    };

    const css = document.createElement("style");
    css.textContent = `
#pc-tv { position: fixed; inset: 0; z-index: 99999; overflow: hidden; background: #000; color: #fff;
    --u: clamp(9px, min(1.05vw, 1.5vh), 26px); font-size: var(--u); -webkit-app-region: no-drag; user-select: none; }
#pc-tv.idle { cursor: none; }
#pc-tv .bg, #pc-tv .layer, #pc-tv .layer > * { position: absolute; inset: 0; width: 100%; height: 100%; }
#pc-tv .layer { opacity: 0; transition: opacity .9s ease; }
#pc-tv .layer.on { opacity: 1; }
#pc-tv .layer > * { transition: left .5s cubic-bezier(.33,1,.68,1), width .5s cubic-bezier(.33,1,.68,1); }
#pc-tv .layer > .pic { object-fit: cover; object-position: 50% 30%; }
#pc-tv .layer.cover > .pic { filter: brightness(.75); }
#pc-tv .layer > canvas { display: none; }
#pc-tv .shade { position: absolute; inset: 0; background:
    linear-gradient(to top, rgba(0,0,0,.85), rgba(0,0,0,.35) 32%, transparent 60%); }
#pc-tv .side { position: absolute; top: 0; right: 0; bottom: 0; width: min(34em, 46%); padding: 4em 5em 22em 4em;
    box-sizing: border-box; display: flex; flex-direction: column;
    -webkit-mask-image: linear-gradient(to top, transparent 22em, #000 26em);
    opacity: 0; pointer-events: none; transition: opacity .3s; }
#pc-tv .dim { position: absolute; top: 0; right: 0; bottom: 0; width: min(34em, 46%); opacity: 0; transition: opacity .3s;
    background: linear-gradient(to left, rgba(0,0,0,.78) 60%, transparent); }
#pc-tv.panel .dim { opacity: 1; }
#pc-tv .side.on { opacity: 1; pointer-events: auto; }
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
#pc-tv .side > .lyrics { padding-bottom: 20em; }
#pc-tv .side.both > .queue { flex: none; padding-bottom: 1em; }
#pc-tv .side.both > .lyrics { padding-top: 1.5em; -webkit-mask-image: linear-gradient(to bottom, transparent, #000 2em); }
#pc-tv .lyrics p { font-size: 1.9em; line-height: 1.3; font-weight: 700; margin: 0 0 .7em; opacity: .4; transition: opacity .3s; }
#pc-tv .lyrics small { display: block; font-size: 1em; opacity: .6; margin-bottom: 1.6em; }
#pc-tv .lyrics p.now, #pc-tv .lyrics.plain p { opacity: .9; }
#pc-tv .lyrics.synced p { cursor: pointer; }
#pc-tv .bottom { position: absolute; left: 4em; right: 4em; bottom: 3.5em; }
#pc-tv .meta { display: flex; align-items: flex-end; gap: 1.8em; transition: transform .45s cubic-bezier(.33,1,.68,1); max-width: 100%; }
#pc-tv .meta img { width: 8.5em; height: 8.5em; object-fit: cover; border-radius: 4px; flex: none; }
#pc-tv .meta div { min-width: 0; }
#pc-tv .title { font-size: calc(3.6em * var(--fit, 1)); line-height: 1.15; font-weight: 700; margin: 0; padding-bottom: .12em;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#pc-tv .artist { font-size: 1.5em; opacity: .8; margin: .05em 0 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#pc-tv .ctl { transition: opacity .35s; padding-top: 2em; }
#pc-tv .time { display: flex; justify-content: space-between; opacity: .8; margin-top: .5em; font-variant-numeric: tabular-nums; }
#pc-tv .bar { height: 1.4em; display: flex; align-items: center; cursor: pointer; }
#pc-tv .bar i { display: block; width: 100%; height: 3px; border-radius: 2px; background: rgba(255,255,255,.3); overflow: hidden; }
#pc-tv .bar i::after { content: ""; display: block; height: 100%; width: var(--p, 0%); background: var(--spice-button, #fff); }
#pc-tv .btns { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; margin-top: 1em; }
#pc-tv .btns > div { display: flex; align-items: center; gap: .8em; }
#pc-tv .btns > div:last-child { justify-content: flex-end; }
#pc-tv button { font: inherit; color: #fff; background: transparent; border: 1px solid transparent; border-radius: 6px;
    padding: .6em; display: flex; align-items: center; justify-content: center; cursor: pointer; opacity: .85; }
#pc-tv button svg { width: 1.8em; height: 1.8em; }
#pc-tv button:hover, #pc-tv button:focus-visible { opacity: 1; background: rgba(255,255,255,.12); outline: none; }
#pc-tv button.text { padding: .6em 1.1em; border-color: rgba(255,255,255,.22); }
#pc-tv button.on { color: var(--spice-button, #fff); opacity: 1; }
#pc-tv button.text.on { border-color: currentColor; }
#pc-tv button.play { background: #fff; color: #000; border-radius: 50%; padding: .9em; opacity: 1; }
#pc-tv button:disabled { opacity: .35; cursor: default; }
#pc-tv .one { position: relative; }
#pc-tv .one.on::after { content: "1"; position: absolute; top: .1em; right: .3em; font-size: .85em; font-weight: 700; }
#pc-tv .x { position: absolute; top: 2em; right: 2em; transition: opacity .35s; }
#pc-tv.idle .ctl, #pc-tv.idle .x { opacity: 0; pointer-events: none; }
#pc-tv.idle .meta { transform: translateY(var(--drop, 0px)); }
/* Side panel open: centre the backdrop in the free space left of its text. Wide pictures (.wide, see fitBackdrop) still
   reach the right edge. Narrow clips end 6em past the free space and go on as their own mirror image, drawn on a
   canvas for every video frame; the canvas also has the unmirrored side, to blend over at the seam. (A CSS box reflection stutters on screen: its changes don't seem to be reported to the compositor.) */
@media (min-aspect-ratio: 1001/1000) {
    #pc-tv.panel .bg { --free: calc(100% - min(34em, 46%) + 3em); }
    #pc-tv.panel .layer > .pic { left: -6em; width: calc(var(--free) + 12em);
        -webkit-mask-image: linear-gradient(to left, transparent, #000 2em); }
    #pc-tv.panel .layer > canvas { display: block; left: -6em; width: calc(2 * (var(--free) + 12em)); }
    #pc-tv.panel .layer.wide > .pic { left: calc(var(--free) - 100%); width: calc(200% - var(--free)); -webkit-mask-image: none; }
    #pc-tv.panel .layer.wide > canvas { display: none; }
}
@media (max-width: 1300px) { #pc-tv { --u: clamp(10px, min(1.3vw, 1.7vh), 16px); } }
@media (max-aspect-ratio: 1/1) {
    #pc-tv { --u: clamp(10px, 1.6vw, 26px); }
    #pc-tv .dim { width: 60%; }
    #pc-tv .side { width: 60%; padding-bottom: 25em;
        -webkit-mask-image: linear-gradient(to top, transparent 25em, #000 33em); }
}`;
    document.head.appendChild(css);

    const PREF = "pc-tv:photo", FULL = "pc-tv:fullscreen";
    let photoOnly = localStorage.getItem(PREF) === "1";
    let ui = null;          // DOM references while open, null while closed
    let track = null;       // uri currently shown
    const PANELS = "pc-tv:panels";
    const shown = { queue: false, lyrics: false };   // side panel parts, remembered between openings
    for (const k of (localStorage.getItem(PANELS) || "").split(",")) if (k in shown) shown[k] = true;
    let lyrics = null;      // [{ t, el }] when time-synced
    let plain = null;       // the <p> elements when not: scrolled along at an even pace, which is only a guess
    let handsOff = 0;       // no automatic scrolling before this time (the user scrolled)
    let lyricsFor = null;
    let idleTimer, tick;

    const el = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    };
    const button = (label, icon, onClick, cls = "") => {
        const b = el("button", cls);
        b.title = label;
        b.setAttribute("aria-label", label);
        if (icon) b.innerHTML = svg(ICON[icon]); else b.textContent = label;
        b.onclick = () => { onClick(); b.blur(); setTimeout(syncState, 150); };
        return b;
    };
    const imageUrl = u => u?.startsWith("spotify:image:") ? "https://i.scdn.co/image/" + u.slice(14) : u || "";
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
        const free = ui.queueBox.closest(".side").offsetLeft + 3 * parseFloat(getComputedStyle(ui.root).fontSize);
        for (const layer of ui.bg.children) {
            const [w, h] = mediaSize(layer.querySelector(".pic"));
            layer.classList.toggle("wide", w / h * innerHeight >= 2 * innerWidth - free);
            drawMirror(layer);
        }
    }
    const mediaSize = e => [e.videoWidth || e.naturalWidth || 1, e.videoHeight || e.naturalHeight || 1];
    // The picture as it is cropped on screen, then the same again mirrored.
    function drawMirror(layer) {
        const canvas = layer.querySelector("canvas"), pic = layer.querySelector(".pic");
        if (!canvas.offsetWidth) return;   // hidden: no panel, or wide
        const [w, h] = mediaSize(pic), box = canvas.offsetWidth / 2 / canvas.offsetHeight;
        const half = Math.round(canvas.offsetWidth / 2 * devicePixelRatio), high = Math.round(canvas.offsetHeight * devicePixelRatio);
        if (canvas.width !== 2 * half || canvas.height !== high) Object.assign(canvas, { width: 2 * half, height: high });
        const sw = Math.min(w, h * box), sh = Math.min(h, w / box), ctx = canvas.getContext("2d");
        for (const flip of [false, true]) {
            ctx.setTransform(flip ? -1 : 1, 0, 0, 1, flip ? 2 * half : 0, 0);
            ctx.drawImage(pic, (w - sw) / 2, (h - sh) * .3, sw, sh, 0, 0, half, high);
        }
    }
    // One line: shrink long titles, down to 60%, before the ellipsis takes over.
    function fitTitle() {
        const t = ui.title;
        t.style.setProperty("--fit", 1);
        const room = ui.ctl.clientWidth - t.parentElement.offsetLeft;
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
    function drawQueue() {
        if (!ui || !shown.queue) return;
        const box = ui.queueBox, short = shown.lyrics, item = S.Player.data?.item;
        const next = (S.Queue?.nextTracks || []).map(t => t.contextTrack || t)
            .filter(t => t.uri && t.metadata?.title && t.uri !== "spotify:delimiter").slice(0, short ? 3 : 20);
        box.replaceChildren();
        if (!short && item) box.append(el("h3", "", "Now playing"), row(item.metadata || {}, item.uri));
        box.append(el("h3", "", "Next in queue"));
        if (next.length) box.append(...next.map(t => row(t.metadata, t.uri)));
        else box.append(el("span", "", "Nothing queued"));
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
            if (best?.synced) break;
            const d = await source(item.metadata || {}, seconds);
            if (d && (!best || d.synced)) best = d;
        }
        if (best) lyricsCache.set(item.uri, best);
        return best;
    }
    async function drawLyrics() {
        if (!ui || !shown.lyrics) return;
        const uri = S.Player.data?.item?.uri || "", box = ui.lyricsBox;
        lyrics = plain = null;
        handsOff = 0;
        lyricsFor = uri;
        box.className = "lyrics";
        box.replaceChildren(el("h3", "", "Loading lyrics…"));
        const item = S.Player.data?.item;
        const data = item ? await findLyrics(item, (S.Player.getDuration() || +item.metadata?.duration || 0) / 1000) : null;
        if (!ui || !shown.lyrics || lyricsFor !== uri) return;
        if (!data) return box.replaceChildren(el("h3", "", "No lyrics found for this track"));
        const { synced } = data;
        box.classList.add(synced ? "synced" : "plain");
        const lines = data.lines.map(({ t, text }) => {
            const p = el("p", "", text || (synced ? "♪" : "\u00a0"));
            if (synced) p.onclick = () => S.Player.seek(t);
            return { t, el: p };
        });
        box.replaceChildren(...lines.map(l => l.el));
        box.scrollTo({ top: 0, behavior: "instant" });
        if (synced) lyrics = lines;
        else if (lines.length > 1) {
            plain = lines.map(l => l.el);
            box.prepend(el("small", "", "Not timed, scrolling is approximate"));
        }
    }
    function layoutPanel() {
        const { queue, lyrics: lyr } = shown;
        ui.root.classList.toggle("panel", queue || lyr);
        if (queue || lyr) {   // while fading out, keep what was there
            ui.side.className = "side on" + (queue && lyr ? " both" : "");
            ui.queueBox.hidden = !queue;
            ui.lyricsBox.hidden = !lyr;
        } else ui.side.classList.remove("on");
        ui.queue.classList.toggle("on", queue);
        ui.lyrics.classList.toggle("on", lyr);
        fitBackdrop();
        setTimeout(() => ui && fitBackdrop(), 550);   // again once the picture has moved into place
    }
    function togglePanel(name) {
        shown[name] = !shown[name];
        localStorage.setItem(PANELS, Object.keys(shown).filter(k => shown[k]).join(","));
        layoutPanel();
        drawQueue();   // its length depends on whether lyrics are shown too
        if (name === "lyrics" && shown.lyrics) drawLyrics();
    }

    // ── state ──
    function syncTrack() {
        const item = S.Player.data?.item;
        if (!ui || !item) return;
        syncState();
        if (item.uri === track) return;
        track = item.uri;
        const m = item.metadata || {};
        ui.title.textContent = m.title || item.name || "";
        ui.artist.textContent = artists(m);
        fitTitle();
        ui.cover.src = cover(m);
        updateBackdrop(item);
        drawQueue();
        drawLyrics();
    }
    function syncState() {
        if (!ui) return;
        const playing = S.Player.isPlaying();
        ui.play.innerHTML = svg(playing ? ICON.pause : ICON.play);
        ui.shuffle.classList.toggle("on", !!S.Player.getShuffle());
        const rep = S.Player.getRepeat();
        ui.repeat.className = rep === 2 ? "one on" : rep ? "on" : "";
        ui.heart.classList.toggle("on", !!S.Player.getHeart());
        ui.video.textContent = photoOnly ? "Photo" : noClip ? "No video" : "Video";
        for (const v of ui.bg.querySelectorAll("video")) playing ? v.play().catch(() => {}) : v.pause();
    }
    function progress() {
        if (!ui) return;
        const pos = S.Player.getProgress(), len = S.Player.getDuration() || 1;
        ui.bar.style.setProperty("--p", Math.min(100, pos / len * 100) + "%");
        ui.pos.textContent = clock(pos);
        ui.len.textContent = clock(len);
        if (shown.lyrics && lyrics) {
            let now = null;
            for (const l of lyrics) { if (l.t <= pos) now = l.el; else break }
            if (now && !now.classList.contains("now")) {
                for (const l of lyrics) l.el.classList.toggle("now", l.el === now);
                if (Date.now() > handsOff) ui.lyricsBox.scrollTo({ top: now.offsetTop - ui.lyricsBox.clientHeight * .4, behavior: "smooth" });
            }
        } else if (shown.lyrics && plain && Date.now() > handsOff) {
            const top = plain[0].offsetTop, last = plain[plain.length - 1];
            const at = top + (last.offsetTop + last.offsetHeight - top) * Math.min(1, pos / len);
            ui.lyricsBox.scrollTo({ top: at - ui.lyricsBox.clientHeight * .4, behavior: "smooth" });
        }
    }
    function wake() {
        if (!ui) return;
        ui.root.classList.remove("idle");
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
            if (!ui) return;
            ui.root.style.setProperty("--drop", ui.ctl.offsetHeight + "px");
            ui.root.classList.add("idle");
        }, 3000);
    }
    function onResize() {
        fitBackdrop();
        fitTitle();
        wake();   // the idle position depends on the size
    }
    function togglePhoto() {
        photoOnly = !photoOnly;
        localStorage.setItem(PREF, photoOnly ? "1" : "0");
        syncState();
        if (S.Player.data?.item) updateBackdrop(S.Player.data.item);
    }
    const volume = d => S.Player.setVolume(Math.min(1, Math.max(0, S.Player.getVolume() + d)));
    const KEYS = {
        Escape: () => close(), " ": () => S.Player.togglePlay(),
        ArrowLeft: () => S.Player.back(), ArrowRight: () => S.Player.next(),
        ArrowUp: () => volume(.05), ArrowDown: () => volume(-.05),
        l: () => togglePanel("lyrics"), q: () => togglePanel("queue"), v: togglePhoto, f: toggleFull,
    };
    function onKey(e) {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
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
        const heart = button("Save to Liked Songs", "heart", () => S.Player.toggleHeart());
        const shuffle = button("Shuffle", "shuffle", () => S.Player.toggleShuffle());
        const play = button("Play or pause", "play", () => S.Player.togglePlay(), "play");
        const repeat = button("Repeat", "repeat", () => S.Player.toggleRepeat());
        const video = button("Video", null, togglePhoto, "text");
        const lyr = button("Lyrics", null, () => togglePanel("lyrics"), "text");
        const queue = button("Queue", null, () => togglePanel("queue"), "text");
        video.title = "Switch between video and artist photo";
        left.append(heart, video);
        mid.append(shuffle, button("Previous", "prev", () => S.Player.back()), play,
            button("Next", "next", () => S.Player.next()), repeat);
        const full = button("Fullscreen", "full", toggleFull);
        right.append(lyr, queue, full);
        btns.append(left, mid, right);
        ctl.append(bar, time, btns);
        bottom.append(meta, ctl);
        root.append(bg, el("div", "dim"), el("div", "shade"), side, bottom, button("Close", "close", () => close(), "x"));

        ui = { root, bg, side, ctl, title, artist, cover: img, bar, pos, len, heart, shuffle, play, repeat, video, lyrics: lyr, queue, full, queueBox, lyricsBox };
        track = null;
        document.body.append(root);
        document.addEventListener("fullscreenchange", onFullscreen);
        onFullscreen();
        if (localStorage.getItem(FULL) === "1") enterFull();
        window.addEventListener("keydown", onKey, true);
        window.addEventListener("resize", onResize);
        root.addEventListener("pointermove", wake);
        root.addEventListener("pointerdown", wake);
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
        root.remove();
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }

    S.Player.addEventListener("songchange", syncTrack);
    S.Player.addEventListener("onplaypause", syncState);
    S.Platform.PlayerAPI?._events?.addListener?.("queue_update", () => setTimeout(drawQueue, 100));
    new S.Playbar.Button("TV mode", svg(ICON.tv, 16), open);
})();
