/**
 * Satellite Swing, Farside 5. D major in 12/8, 150 quarter notes or 100 dotted quarters
 * per minute. The triangle walks in four while the pulses skip on the last triplet.
 * The hook climbs A4 D5 F#5, pauses, then flicks E5 F#5 B5 A5 | F#5 D#5 B4, B4 D#5 F#5.
 *
 * Intro (1)    A7
 * A (8)        D6 | B7 | Em7 | A7 | D6 | F#7 | Bm7 E7 | Em7 A7
 * Orbit (4)    Gmaj7 | A | F#m7 | E7
 * Drift (4)    Em7 | A7 | D6 | D7
 * Lift (4)     Bb6 | C6 | D6 | B7
 * A' (4)       D6 | B7 | Em7 | A7
 * Turn (4)     Gmaj7 | Gm6 | D6 B7 | Em7 A7
 *
 * The loop is 28 bars from A. Pulse 1 is round and short in A, broadens into held
 * notes on a brighter duty in Orbit, sits out Drift and slides up through two borrowed
 * chords in Lift. Pulse 2 answers the lead with little offbeat jabs, takes over the tune
 * in Drift, then echoes the return of the hook one triplet late. Its low line in Orbit
 * enters two beats late with Far Light's dotted half, quarter and whole (D4 B3 C#4, then
 * A4 F#4 G#4). The triangle trades its walk for a slow sway in Orbit and kick drops
 * in Drift. Noise plays a shuffle with the snare on two and four, leaves just a few
 * clicks under the long phrases and opens the hats when the hook returns.
 */
import { parseSong, type Song } from '../notation.ts';

const source = `
name: farside-5
title: Satellite Swing
tempo: 150
time: 12/8
key: D major
loop: A

voice pulse1: duty=0.5 level=0.46 attack=0.006 decay=0.11 sustain=0.65 release=0.06
voice pulse2: duty=0.125 level=0.32 attack=0.004 decay=0.1 sustain=0.42 release=0.055 detune=8 arp=3
voice triangle: level=0.65 attack=0.002 decay=0.04 sustain=0.93 release=0.03
voice noise: level=0.31 attack=0.001 decay=0.08 sustain=0 release=0.025

section: intro
chords: A7
pulse1: A4/4 D5/8 F#5/4. r/8 E5/8 F#5/8 G5/4 E5/8
pulse2: r/4 E4/8 r/4 A4/8 G4/4 E4/8 C#4/4 r/8
triangle: A2/4. E2/4. G2/4 A2/8 B2/4 C#3/8
noise: k/4 h/8@0.4 s/4. t/8@0.5 t/8@0.65 t/8@0.7 s/4 o/8@0.42

section: A
chords: D6 | B7 | Em7 | A7 | D6 | F#7 | Bm7 E7 | Em7 A7
pulse1: A4/4 D5/8 F#5/4. r/8 E5/8 F#5/8 B5/4 A5/8 | F#5/4 D#5/8 B4/4. r/4. B4/8 D#5/8 F#5/8
pulse1: G5/4 B5/8 A5/4 G5/8 r/8 F#5/8 E5/8 D5/4 B4/8 | C#5/4 E5/8 A4/2.v r/4.
pulse1: A4/4 D5/8 F#5/4. r/8 E5/8 F#5/8 B5/4 A5/8 | A#5/4 F#5/8 C#5/4. r/4. C#5/8 E5/8 F#5/8
pulse1: D5/4 F#5/8 B5/4 A5/8 G#5/4 E5/8 B4/4. | B4/4 D5/8 G5/4 F#5/8 E5/4 C#5/8@0.9 r/4.
pulse2: r/4 F#4/8 r/4 A4/8 B4/4 A4/8 r/4 F#4/8 | r/4 D#4/8 r/4 F#4/8 A4/8 F#4/8 D#4/8 B3/4 r/8
pulse2: r/4 G4/8 r/4 B4/8 D5/4 B4/8 r/4 G4/8 | E4/4 C#4/8 r/4. A3/4 C#4/8 E4/8 F#4/8 G4/8
pulse2: r/4 F#4/8 r/4 A4/8 B4/4 A4/8 r/4 F#4/8 | r/4 A#4/8 r/4 E4/8 F#4/8 E4/8 C#4/8 A#3/4 r/8
pulse2: B3/4 D4/8 F#4/4 B4/8 G#4/4 E4/8 r/4 D4/8 | G4/4 B4/8 D5/4 B4/8 A4/4 G4/8@0.82 E4/4 C#4/8
triangle: D2/4. F#2/4. A2/4 D3/8 C#3/4 A2/8 | B1/4. D#2/4. F#2/4 A2/8 F#2/4 D#2/8
triangle: E2/4. G2/4. B2/4 E3/8 D3/4 B2/8 | A2/4. G2/4. E2/4 A2/8 C#3/4 A2/8
triangle: D2/4. F#2/4. A2/4 B2/8 A2/4 G2/8 | F#2/4. A#2/4. C#3/4 E3/8 C#3/4 A#2/8
triangle: B2/4. F#2/4 D2/8 E2/4. G#2/4 B2/8 | E2/4. B2/4 D3/8 A2/4 C#3/8 A2/4 F#2/8
noise: [k/4 h/8@0.4 s/4@0.78 h/8@0.32 h/4@0.45 k/8@0.76 s/4@0.86 h/8@0.34 |]x3 k/4 h/8@0.35 s/4@0.78 h/8@0.24 k/4 t/8@0.55 s/8 t/8@0.68 o/8@0.4
noise: [k/4 h/8@0.4 s/4@0.78 h/8@0.32 h/4@0.45 k/8@0.76 s/4@0.86 h/8@0.34 |]x3 k/4 h/8@0.35 s/4@0.78 h/8@0.24 k/4 o/8@0.37 s/8@0.6 s/8@0.76 s/8

section: Orbit
chords: Gmaj7 | A | F#m7 | E7
duty pulse1: 0.25
duty pulse2: 0.5
pulse1: B4/4 D5/8 F#5/2.v D5/4. | E5/2.v r/4. C#5/4 E5/8
pulse1: F#5/4 A5/8 C#6/2.v A5/4. | B5/4 G#5/8 E5/2.v r/4.
pulse2: r/2 D4/2.v B3/4 | C#4/1v E4/4 A3/4
pulse2: r/2 A4/2.v F#4/4 | G#4/1v E4/4 D4/4
triangle: G2/2. D3/4. B2/4. | A2/2. E3/4. C#3/4.
triangle: F#2/2. C#3/4. A2/4. | E2/2. B2/4 G#2/8 F#2/4 E2/8
noise: [k/4. r/4 h/8@0.3 s/4.@0.62 r/4 h/8@0.25 |]x3 k/4. r/4 h/8@0.3 s/4.@0.62 t/4@0.58 t/8@0.45

section: Drift
chords: Em7 | A7 | D6 | D7
pulse2: B3/4 E4/8 G4/4. r/8 F#4/8 G4/8 B4/4 A4/8 | G4/4 E4/8 C#4/4. r/4. E4/8 F#4/8 G4/8
pulse2: A4/4 F#4/8 B4/4 A4/8 r/4 F#4/8 D4/4. | F#4/4 A4/8 C5/4. A4/4 F#4/8 D4/4 C4/8
triangle: E2/8! E2/4 r/4 B2/8 E3/8! E2/4 G2/4 B2/8 | A2/8! A2/4 r/4 E2/8 A2/8! A2/4 G2/4 E2/8
triangle: D2/8! D2/4 r/4 A2/8 D3/8! D2/4 F#2/4 A2/8 | D2/8! D2/4 F#2/4 A2/8 C3/4 A2/8 D3/4 C3/8
noise: [k/4. h/4@0.32 t/8@0.62 k/4. s/4@0.67 h/8@0.35 |]x3 k/4 h/8@0.33 s/4@0.65 k/8 t/8@0.57 t/8@0.67 t/8@0.78 s/4 o/8@0.45

section: Lift
chords: Bb6 | C6 | D6 | B7
duty pulse1: 0.125
duty pulse2: 0.25
pulse1: D5/4. F5/4 G5/8 Bb5/4. F5/4>+2 r/8 | E5/4. G5/4 A5/8 C6/4. G5/4>+2 r/8
pulse1: F#5/4. A5/4 B5/8 D6/2.v | B5/4 F#5/8 A5/4 F#5/8 D#5/4 F#5/8 B4/4 r/8
pulse2: Bb3:0479/4 r/8 D4/4 F4/8 G4/4. F4/4 D4/8 | C4:0479/4 r/8 E4/4 G4/8 A4/4. G4/4 E4/8
pulse2: D4:0479/4 r/8 F#4/4 A4/8 B4/4 A4/8 F#4/4 D4/8 | D#4/4 F#4/8 A4/4. F#4/4 D#4/8 B3/4 r/8
triangle: Bb1/4 F2/8 Bb2/4 F2/8 Bb1/4 F2/8 G2/4 Bb2/8 | C2/4 G2/8 C3/4 G2/8 C2/4 G2/8 A2/4 C3/8
triangle: D2/4 A2/8 D3/4 A2/8 D2/4 A2/8 B2/4 D3/8 | B1/4 F#2/8 B2/4 A2/8 F#2/4 D#2/8 B1/4 C#2/8
noise: c/4.@0.62 s/4 h/8@0.3 k/4 k/8@0.65 s/4 o/8@0.38 | [k/4 h/8@0.35 s/4 h/8@0.3 k/4 k/8@0.65 s/4 o/8@0.38 |]x2 k/4 h/8@0.4 s/4 k/8 s/8@0.6 s/8@0.74 s/8@0.88 s/4 r/8

section: A'
chords: D6 | B7 | Em7 | A7
duty pulse1: voice
duty pulse2: voice
pulse1: A4/4 D5/8 F#5/4. r/8 E5/8 F#5/8 B5/4 A5/8 | F#5/4 D#5/8 B4/4. r/4. B4/8 D#5/8 F#5/8
pulse1: G5/4 E5/8 B4/4. r/8 D5/8 E5/8 G5/4 B5/8 | A5/4 G5/8 E5/4 C#5/8 A4/4. r/4.
echo pulse2: pulse1 delay=0.5 level=0.58
triangle: D2/16! D2/4~ D2/16 F#2/4 A2/8 B2/4 D3/8 C#3/4 A2/8 | B1/16! B1/4~ B1/16 D#2/4 F#2/8 A2/4 B2/8 F#2/4 D#2/8
triangle: E2/16! E2/4~ E2/16 G2/4 B2/8 D3/4 E3/8 B2/4 G2/8 | A2/4. E2/4 A2/8 C#3/4 E3/8 A2/4 F#2/8
noise: [k/4 o/8@0.37 s/4@0.78 h/8@0.32 k/4 o/8@0.37 s/4@0.86 h/8@0.34 |]x3 k/4 o/8@0.37 s/4 h/8@0.32 k/4 k/8@0.76 t/8@0.62 s/8@0.87 o/8@0.38

section: Turn
chords: Gmaj7 | Gm6 | D6 B7 | Em7 A7
pulse1: B4/4 D5/8 G5/4. F#5/4 D5/8 B4/4. | Bb4/4 D5/8 G5/4. E5/4 D5/8 Bb4/4.
pulse1: A4/4 D5/8 F#5/4. r/8 D#5/8 F#5/8 A5/4 F#5/8 | G5/4 E5/8 B4/4 D5/8 C#5/4 E5/8 r/4.
pulse2: D4/4 G4/8 B4/4. A4/4 F#4/8 D4/4. | D4/4 G4/8 Bb4/4. G4/4 E4/8 D4/4.
pulse2: F#4/4 r/8 A4/4. B4/4 A4/8 F#4/4 D#4/8 | E4/4 G4/8 B3/4 E4/8 A3/4 C#4/8 E4/8 F#4/8 G4/8
triangle: G2/4. B2/4. D3/4 B2/8 G2/4 F#2/8 | G2/4. Bb2/4. D3/4 Bb2/8 G2/4 E2/8
triangle: D2/4. F#2/4 A2/8 B2/4. F#2/4 D#2/8 | E2/4. G2/4 B2/8 A2/4 G2/8 E2/4 C#2/8
noise: [k/4 h/8@0.35 s/4@0.78 h/8@0.34 k/4 k/8@0.67 s/4@0.78 h/8@0.34 |]x2 k/4 h/8@0.35 s/4 o/8@0.4 k/4 h/8@0.35 s/4 o/8@0.4 | k/4. s/4 k/8 s/8@0.56 s/8@0.7 s/8@0.85 s/4 r/8
`;

export const farsideFive: Song = parseSong(source);
