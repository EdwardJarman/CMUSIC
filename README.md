# SONARA Studio

A browser-based music production MVP. Everything runs locally. Use Node 20.19+ or 22.12+, `npm ci`, then `npm run dev`. Open the local URL in a recent Chromium browser. A secure context (HTTPS or localhost) is required for microphone access and project IDs. Serve `dist/` after `npm run build` for production. Audio starts only after interaction.

## Making music

- Press Space to hear Midnight Motion. Enter stops and rewinds. Click the timeline ruler to seek. Click the time display to change units. Drag or type the tempo. Song loops the arrangement; Pattern repeats four bars of the track patterns, independently of clip placement.
- File → New Project → Blank Drum Kit starts eight blank drum rows. Toggle hits in Channel Rack. Add Track adds a drum, synth or imported audio. Click a browser sound to hear it, or double-click or drag it onto a lane to add a new track. A dropped file creates a separate track from bar one. The preview volume applies to the next audition.
- Each drum track has one linked 16-step pattern, each synth a 64-step pattern. Double-click empty space to insert the pattern, or use the pencil. Drag to move; drag edges to trim; hold Shift for step precision or Alt to duplicate. The scissors split on the chosen grid. Delete removes a selected clip. Duplicate a track to edit a pattern independently. The labels above 32-bar arrangements are reference sections, not editable markers.
- Double-click a synth clip to open Piano Roll. Click the grid to draw; drag notes or their right edges; right-click to remove. Select a note for velocity. The A W S E D F T G Y H U J K keys audition pitches. The Instruments tab has sound controls and delay/reverb sends. Drag mixer knobs vertically for pan and drag faders for volume. Double-click for center/unity.
- R records the default microphone into a new track from the current step. Stop before wrapping the loop. No input monitoring or latency compensation. Use headphones. The waveform appears after decoding. Browser recording format support and iframe permissions vary.
- The last session autosaves in IndexedDB. File → Save Project downloads a portable .sonara document with embedded audio. Open Project restores it. Make backups before clearing browser data or creating a new session. Undo history is in memory. Export renders the song mix, including mute/solo, through the shared audio graph to stereo 16-bit WAV. The output ends at the song boundary; extend song length in Project Settings to include effect tails. Large exports are limited to 24 million frames to bound memory.
- See Help → Studio Guide for shortcuts. Resize the editor by dragging the separator above its tabs.

## Verification

Run `npx tsc --noEmit`, `npm run build`, then `node test.mjs`. The browser smoke test runs the production bundle on localhost:5147, uses Playwright and the packaged Linux Chromium build, checks signal meters, tempo and sequencer persistence, export and import, note editing, synthetic microphone capture, and portable project loading. Chromium requires its native runtime libraries (notably NSS and NSPR). On a Linux workstation install the browser runtime dependencies with `npx playwright install-deps chromium` as needed. For the minimal sandbox with extracted AL2023 runtime libraries, run `LD_LIBRARY_PATH=/tmp/al2023/lib node test.mjs`. Set PREVIEW=1 to save a workspace screenshot. Physical hardware, audio quality, long-session load and cross-browser behavior require manual testing.

## Scope

The storage model uses sixteenth-note units, fixed 4/4, global 40–260 BPM and up to 256 bars. Synth voices are simple oscillator/filter envelopes. Waveforms show a first-channel peak overview. Imported audio plays at original speed; BPM changes reposition and retrim it rather than time-stretching. Pattern mode is intended for instruments. The application does not yet include independent pattern banks on a single track, MIDI hardware/files, automation, multibus routing, advanced sample editing, native plugins, mastering metrics, stems, or collaborative/cloud features. Mobile layouts are compact controls for the same project, not a dedicated performance app.
