import type { SampleCategory, SampleDef } from "./types";

export const SAMPLE_CATEGORIES: SampleCategory[] = [
  "Kicks",
  "Snares & Claps",
  "Hi-Hats",
  "Percussion",
  "808 & Bass",
  "Synth & Chords",
  "FX & Risers",
  "Vocals & Chops",
  "Foley",
  "Loops",
];

export const SAMPLE_LIBRARY: SampleDef[] = [
  // ── Kicks (10) ──────────────────────────────────────────────────────────
  { id: "kick-909-punch", name: "909 Punch Kick", category: "Kicks", key: "F", duration: 0.45, tags: ["909", "punchy", "house", "techno"] },
  { id: "kick-808-sub", name: "808 Deep Sub Kick", category: "Kicks", key: "C", duration: 0.65, tags: ["808", "sub", "trap", "hip-hop"] },
  { id: "kick-acoustic-tight", name: "Acoustic Tight Kick", category: "Kicks", key: "G", duration: 0.35, tags: ["acoustic", "tight", "indie", "pop"] },
  { id: "kick-techno-rumble", name: "Berlin Techno Rumble", category: "Kicks", key: "D#", duration: 0.72, tags: ["techno", "rumble", "dark", "warehouse"] },
  { id: "kick-lofi-dusty", name: "Lo-Fi Dusty Thump", category: "Kicks", key: "E", duration: 0.38, tags: ["lofi", "dusty", "warm", "boom-bap"] },
  { id: "kick-house-thump", name: "Classic House Thump", category: "Kicks", key: "F#", duration: 0.42, tags: ["house", "club", "clean", "4x4"] },
  { id: "kick-trap-hard", name: "Hard Trap Clip Kick", category: "Kicks", key: "C", duration: 0.36, tags: ["trap", "clipped", "hard", "modern"] },
  { id: "kick-dnb-snap", name: "DnB Transient Snap", category: "Kicks", key: "A", duration: 0.24, tags: ["dnb", "short", "snappy", "neuro"] },
  { id: "kick-vinyl-warm", name: "Warm Vinyl Kick", category: "Kicks", key: "D", duration: 0.40, tags: ["vinyl", "analog", "soul", "warm"] },
  { id: "kick-industrial-stomp", name: "Industrial Stomp", category: "Kicks", key: "C#", duration: 0.55, tags: ["industrial", "distorted", "heavy", "metal"] },

  // ── Snares & Claps (10) ─────────────────────────────────────────────────
  { id: "snare-909-crisp", name: "909 Crisp Snare", category: "Snares & Claps", duration: 0.32, tags: ["909", "crisp", "house", "classic"] },
  { id: "snare-808-snap", name: "808 Snappy Snare", category: "Snares & Claps", duration: 0.26, tags: ["808", "trap", "snappy", "analog"] },
  { id: "snare-acoustic-crack", name: "Acoustic Studio Crack", category: "Snares & Claps", duration: 0.38, tags: ["acoustic", "live", "crack", "rock"] },
  { id: "snare-lofi-rim", name: "Lo-Fi Dusty Snare", category: "Snares & Claps", duration: 0.28, tags: ["lofi", "dusty", "boom-bap", "vintage"] },
  { id: "snare-trap-tight", name: "Tight Trap Snare", category: "Snares & Claps", duration: 0.22, tags: ["trap", "tight", "high", "modern"] },
  { id: "snare-dnb-neuro", name: "Neuro DnB Snare", category: "Snares & Claps", duration: 0.30, tags: ["dnb", "neuro", "punchy", "200hz"] },
  { id: "clap-808-classic", name: "808 Classic Clap", category: "Snares & Claps", duration: 0.34, tags: ["808", "clap", "classic", "analog"] },
  { id: "clap-909-layered", name: "909 Layered Clap", category: "Snares & Claps", duration: 0.36, tags: ["909", "clap", "house", "wide"] },
  { id: "clap-stadium-wide", name: "Stadium Crowd Clap", category: "Snares & Claps", duration: 0.55, tags: ["clap", "big", "reverb", "anthem"] },
  { id: "clap-finger-snap", name: "Crisp Finger Snap", category: "Snares & Claps", duration: 0.18, tags: ["snap", "minimal", "rnb", "pop"] },

  // ── Hi-Hats (8) ─────────────────────────────────────────────────────────
  { id: "hat-909-closed", name: "909 Closed Hat", category: "Hi-Hats", duration: 0.10, tags: ["909", "closed", "crisp", "techno"] },
  { id: "hat-909-open", name: "909 Open Hat", category: "Hi-Hats", duration: 0.48, tags: ["909", "open", "house", "shimmer"] },
  { id: "hat-808-closed", name: "808 Metallic Hat", category: "Hi-Hats", duration: 0.09, tags: ["808", "closed", "trap", "metallic"] },
  { id: "hat-808-open", name: "808 Open Sizzle", category: "Hi-Hats", duration: 0.52, tags: ["808", "open", "sizzle", "hip-hop"] },
  { id: "hat-trap-tick", name: "Trap Roll Tick", category: "Hi-Hats", duration: 0.07, tags: ["trap", "short", "roll", "tight"] },
  { id: "hat-acoustic-pedal", name: "Acoustic Pedal Chick", category: "Hi-Hats", duration: 0.14, tags: ["acoustic", "pedal", "jazz", "live"] },
  { id: "hat-lofi-shaker", name: "Lo-Fi Brushed Hat", category: "Hi-Hats", duration: 0.16, tags: ["lofi", "brushed", "soft", "chill"] },
  { id: "hat-ride-bell", name: "909 Ride Cymbal", category: "Hi-Hats", duration: 0.85, tags: ["ride", "cymbal", "techno", "metallic"] },

  // ── Percussion (10) ─────────────────────────────────────────────────────
  { id: "perc-conga-high", name: "High Conga Slap", category: "Percussion", key: "D", duration: 0.28, tags: ["conga", "latin", "house", "organic"] },
  { id: "perc-conga-low", name: "Low Conga Open", category: "Percussion", key: "G", duration: 0.36, tags: ["conga", "low", "afro", "groove"] },
  { id: "perc-bongo-slap", name: "Bongo Crisp Hit", category: "Percussion", key: "A", duration: 0.22, tags: ["bongo", "afro", "perc", "wood"] },
  { id: "perc-cowbell-808", name: "808 Phonk Cowbell", category: "Percussion", key: "G#", duration: 0.42, tags: ["808", "cowbell", "phonk", "classic"] },
  { id: "perc-clave-wood", name: "Wood Clave", category: "Percussion", key: "E", duration: 0.15, tags: ["clave", "wood", "latin", "minimal"] },
  { id: "perc-rimshot-dry", name: "Dry Studio Rimshot", category: "Percussion", duration: 0.16, tags: ["rim", "dry", "reggae", "trap"] },
  { id: "perc-tom-909-mid", name: "909 Mid Tom", category: "Percussion", key: "C", duration: 0.42, tags: ["909", "tom", "fill", "analog"] },
  { id: "perc-tom-808-low", name: "808 Floor Tom", category: "Percussion", key: "F", duration: 0.50, tags: ["808", "tom", "low", "sub"] },
  { id: "perc-shaker-16th", name: "Crisp Cabasa Shaker", category: "Percussion", duration: 0.18, tags: ["shaker", "groove", "house", "top"] },
  { id: "perc-tambourine-hit", name: "Bright Tambourine", category: "Percussion", duration: 0.34, tags: ["tambourine", "bright", "disco", "pop"] },

  // ── 808 & Bass (10) ─────────────────────────────────────────────────────
  { id: "bass-808-spinz", name: "Spinz 808", category: "808 & Bass", key: "C", duration: 1.4, tags: ["808", "spinz", "trap", "punchy"] },
  { id: "bass-808-zay", name: "Zay Short 808", category: "808 & Bass", key: "C", duration: 0.95, tags: ["808", "zay", "short", "clean"] },
  { id: "bass-808-distorted", name: "Rage Distorted 808", category: "808 & Bass", key: "C", duration: 1.5, tags: ["808", "distorted", "rage", "heavy"] },
  { id: "bass-808-glide", name: "UK Drill Glide 808", category: "808 & Bass", key: "C", duration: 1.3, tags: ["808", "drill", "glide", "slide"] },
  { id: "bass-reese-dark", name: "Dark Reese Bass", category: "808 & Bass", key: "C", duration: 1.8, tags: ["reese", "dnb", "dark", "detuned"] },
  { id: "bass-sub-sine", name: "Pure Analog Sub", category: "808 & Bass", key: "C", duration: 1.5, tags: ["sub", "sine", "clean", "deep"] },
  { id: "bass-acid-303", name: "303 Acid Squelch", category: "808 & Bass", key: "C", duration: 0.55, tags: ["303", "acid", "resonant", "techno"] },
  { id: "bass-fm-donk", name: "UK Garage FM Donk", category: "808 & Bass", key: "C", duration: 0.45, tags: ["fm", "ukg", "donk", "house"] },
  { id: "bass-moog-pluck", name: "Moog Analog Pluck", category: "808 & Bass", key: "C", duration: 0.52, tags: ["moog", "pluck", "synthwave", "warm"] },
  { id: "bass-wobble-dub", name: "Dubstep LFO Wobble", category: "808 & Bass", key: "C", duration: 1.4, tags: ["wobble", "dubstep", "lfo", "heavy"] },

  // ── Synth & Chords (8) ──────────────────────────────────────────────────
  { id: "synth-juno-pad", name: "Juno Warm Pad", category: "Synth & Chords", key: "Cm", duration: 2.2, tags: ["juno", "pad", "analog", "warm"] },
  { id: "synth-house-stab", name: "90s Deep House Stab", category: "Synth & Chords", key: "Fm7", duration: 0.65, tags: ["house", "stab", "chord", "classic"] },
  { id: "synth-rhodes-m9", name: "Lo-Fi Rhodes Min9", category: "Synth & Chords", key: "Dm9", duration: 1.9, tags: ["rhodes", "epiano", "lofi", "jazz"] },
  { id: "synth-pluck-bell", name: "Crystal FM Bell", category: "Synth & Chords", key: "C", duration: 1.1, tags: ["bell", "fm", "pluck", "ambient"] },
  { id: "synth-brass-swell", name: "Analog Brass Swell", category: "Synth & Chords", key: "Am", duration: 1.8, tags: ["brass", "swell", "synthwave", "epic"] },
  { id: "synth-supersaw-hit", name: "Future Bass Supersaw", category: "Synth & Chords", key: "Fmaj7", duration: 1.2, tags: ["supersaw", "edm", "wide", "bright"] },
  { id: "synth-kalimba-arp", name: "Organic Kalimba Pluck", category: "Synth & Chords", key: "G", duration: 0.75, tags: ["kalimba", "pluck", "afro", "chill"] },
  { id: "synth-organ-m1", name: "M1 House Organ", category: "Synth & Chords", key: "C", duration: 0.55, tags: ["m1", "organ", "house", "90s"] },

  // ── FX & Risers (8) ─────────────────────────────────────────────────────
  { id: "fx-noise-riser", name: "White Noise Riser", category: "FX & Risers", duration: 2.5, tags: ["riser", "sweep", "build", "edm"] },
  { id: "fx-downlifter-sweep", name: "Sub Downlifter Sweep", category: "FX & Risers", duration: 2.2, tags: ["downlifter", "drop", "sweep", "transition"] },
  { id: "fx-sub-impact", name: "Cinematic Sub Impact", category: "FX & Risers", duration: 1.8, tags: ["impact", "boom", "cinematic", "drop"] },
  { id: "fx-laser-zap", name: "Dub Siren Laser", category: "FX & Risers", duration: 0.65, tags: ["laser", "siren", "dub", "retro"] },
  { id: "fx-vinyl-crackle", name: "Vinyl Dust Crackle", category: "FX & Risers", duration: 2.4, tags: ["vinyl", "crackle", "lofi", "texture"] },
  { id: "fx-reverse-cymbal", name: "Reverse Crash Swell", category: "FX & Risers", duration: 1.6, tags: ["reverse", "cymbal", "swell", "transition"] },
  { id: "fx-tape-stop", name: "Analog Tape Stop", category: "FX & Risers", duration: 1.1, tags: ["tape", "stop", "pitch", "lofi"] },
  { id: "fx-glitch-stutter", name: "Cyber Glitch Burst", category: "FX & Risers", duration: 0.85, tags: ["glitch", "stutter", "cyber", "idms"] },

  // ── Vocals & Chops (6) ──────────────────────────────────────────────────
  { id: "vox-ah-airy", name: "Airy Vocal Ah", category: "Vocals & Chops", key: "C", duration: 1.2, tags: ["vocal", "airy", "ah", "ambient"] },
  { id: "vox-hey-chant", name: "Crowd Hey Chant", category: "Vocals & Chops", duration: 0.42, tags: ["vocal", "hey", "chant", "trap"] },
  { id: "vox-ooh-pad", name: "Velvet Ooh Choir", category: "Vocals & Chops", key: "Am", duration: 1.8, tags: ["vocal", "ooh", "choir", "pad"] },
  { id: "vox-chop-stutter", name: "Future Vocal Chop", category: "Vocals & Chops", key: "F", duration: 0.95, tags: ["vocal", "chop", "edm", "pitched"] },
  { id: "vox-robot-formant", name: "Vocoder Formant Hit", category: "Vocals & Chops", key: "C", duration: 0.80, tags: ["vocoder", "robot", "electro", "formant"] },
  { id: "vox-breath-fx", name: "Whisper Breath Exhale", category: "Vocals & Chops", duration: 0.70, tags: ["breath", "whisper", "fx", "texture"] },

  // ── Foley (6) ───────────────────────────────────────────────────────────
  { id: "foley-vinyl-needle", name: "Turntable Needle Drop", category: "Foley", duration: 0.48, tags: ["foley", "vinyl", "needle", "lofi"] },
  { id: "foley-camera-shutter", name: "SLR Camera Shutter", category: "Foley", duration: 0.25, tags: ["foley", "camera", "click", "perc"] },
  { id: "foley-rain-texture", name: "Window Rain Ambience", category: "Foley", duration: 2.4, tags: ["foley", "rain", "ambient", "lofi"] },
  { id: "foley-metallic-clink", name: "Glass & Metal Clink", category: "Foley", duration: 0.60, tags: ["foley", "metal", "clink", "top"] },
  { id: "foley-wood-knock", name: "Hollow Wood Knock", category: "Foley", duration: 0.22, tags: ["foley", "wood", "knock", "organic"] },
  { id: "foley-paper-rustle", name: "Crisp Paper Foley", category: "Foley", duration: 0.40, tags: ["foley", "paper", "texture", "shaker"] },

  // ── Loops (6) ───────────────────────────────────────────────────────────
  { id: "loop-house-124", name: "Deep House Groove 124", category: "Loops", bpm: 124, duration: 1.935, tags: ["loop", "house", "124bpm", "drums"] },
  { id: "loop-trap-140", name: "Atlanta Trap Beat 140", category: "Loops", bpm: 140, duration: 1.714, tags: ["loop", "trap", "140bpm", "808"] },
  { id: "loop-dnb-174", name: "Liquid DnB Break 174", category: "Loops", bpm: 174, duration: 1.379, tags: ["loop", "dnb", "174bpm", "break"] },
  { id: "loop-lofi-85", name: "Dusty Boom-Bap 85", category: "Loops", bpm: 85, duration: 2.824, tags: ["loop", "lofi", "85bpm", "chill"] },
  { id: "loop-techno-132", name: "Warehouse Techno 132", category: "Loops", bpm: 132, duration: 1.818, tags: ["loop", "techno", "132bpm", "dark"] },
  { id: "loop-afro-112", name: "Afrobeat Bounce 112", category: "Loops", bpm: 112, duration: 2.143, tags: ["loop", "afro", "112bpm", "perc"] },
];
