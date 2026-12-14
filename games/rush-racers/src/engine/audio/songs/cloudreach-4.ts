/**
 * "Kite Strings", Cloudreach 4. A major, 6/8 at 150 BPM (100 dotted quarters a minute).
 * The kite dips a third and catches the wind on a rising sixth. The hook goes
 * E5 C#5 A5 G#5 | G#5 E5 (breath) C#5 E5. Its answer takes the dip a step higher.
 *
 * Intro (2) Dmaj7 E7. The 52-bar loop runs 62.4 seconds.
 * A (8) A C#m7 Dmaj7 E7 F#m7 C#m7 Bm7 E7
 * B (8) Dmaj7 A Bm7 F#m7 Dmaj7 A Dm6 E7
 * A2 (8) A C#m7 Dmaj7 E7 F#m7 C#m7 Dmaj7 C#7
 * C (8) F#m C#m D A Bm7 F#m D E7
 * Break (4) A7 G D E7
 * B2 (8) Dmaj7 A Bm7 F#m7 Dmaj7 A Dm6 A
 * Turn (8) Bm7 C#m7 Dmaj7 A Bm7 Dm6 Esus4 E7
 *
 * The bright lead rounds off for B's long, high answers. Pulse 2 plays short upbeats,
 * rolls through the gaps in B, echoes A2, then takes the tune in the break. In C it
 * picks up Updraft's three eighths and a half note across the bar (E4 A4 B4 | E5,
 * then A3 D4 E4 | A4) while the lead dives. B2 brings the two pulses together in
 * harmony. The triangle skips off the fifth, then walks in three against two in C.
 * The snare marks the second dotted beat, with toms taking over in the break.
 */
import { parseSong, type Song } from '../notation.ts';

const source = `
name: cloudreach-4
title: Kite Strings
tempo: 150
time: 6/8
key: A major
loop: A

voice pulse1: duty=0.25 level=0.48 attack=0.008 decay=0.14 sustain=0.69 release=0.08
voice pulse2: duty=0.5 level=0.31 attack=0.005 decay=0.105 sustain=0.46 release=0.05 detune=-6
voice triangle: level=0.66 attack=0.002 decay=0.06 sustain=0.92 release=0.03
voice noise: level=0.3 attack=0.001 decay=0.074 sustain=0 release=0.02

section: intro
chords: Dmaj7 | E7
triangle: D3/4 A2/8 D3/4 F#3/8 | E3/4 B2/8 E3/8 F#3/8 G#3/8
pulse1: F#5/8 D5/4 A5/4 F#5/8 | G#5/4. r/8 E5/8 B4/8
pulse2: D4/4. F#4/8 A4/8 C#5/8 | B4/4 G#4/8 E4/4 D4/8
noise: o/4@0.5 h/8@0.35 k/4 h/8@0.35 | k/4 t/8 s/16@0.6 s/16@0.8 s/8 o/8@0.5

section: A
chords: A | C#m7 | Dmaj7 | E7 | F#m7 | C#m7 | Bm7 | E7
triangle: A2/4 E3/8 A3/8 r/8 E3/8 | C#3/4 G#2/8 C#3/4 E3/8 | D3/4 A2/8 D3/8 r/8 F#3/8 | E3/4 B2/8 E3/8 D3/8 C#3/8
triangle: F#2/4 C#3/8 F#3/8 r/8 E3/8 | C#3/4 G#2/8 C#3/4 E3/8 | B2/4 F#3/8 B3/8 A3/8 F#3/8 | E3/4 B2/8 E3/8 F#3/8 G#3/8
pulse1: E5/8 C#5/4 A5/4 G#5/8 | G#5/8 E5/4 r/8 C#5/8 E5/8 | F#5/8 D5/4 B5/4 A5/8 | G#5/4. E5/4 r/8
pulse1: E5/8 C#5/4 A5/4 G#5/8 | G#5/8 E5/4 C#5/8 D5/8 E5/8 | F#5/4 B5/8 A5/4 F#5/8 | E5/4 D5/8 B4/4 r/8
pulse2: r/8 A4/8 E4/8 r/8 C#5/4 | r/8 G#4/8 E4/8 B4/4 G#4/8 | r/8 A4/8 F#4/8 r/8 D5/4 | E4/8 B4/8 G#4/8 r/8 E4/8 G#4/8
pulse2: r/8 A4/8 F#4/8 r/8 C#5/4 | r/8 G#4/8 E4/8 B4/4 G#4/8 | D4/8 F#4/8 B4/8 D5/4 A4/8 | B4/4 G#4/8 E4/8 G#4/8 B4/8
noise: [k/8 h/8@0.3 h/8@0.44 s/4@0.82 h/8@0.36 |]x3 k/8 h/8@0.3 k/8 s/8@0.8 t/8@0.6 t/8@0.8
noise: [k/8 h/8@0.3 h/8@0.44 s/4@0.82 h/8@0.36 |]x3 k/8 h/8@0.3 k/8 s/8 s/16@0.5 s/16@0.7 o/8@0.5

section: B
chords: Dmaj7 | A | Bm7 | F#m7 | Dmaj7 | A | Dm6 | E7
duty pulse1: 0.5
duty pulse2: 0.125
triangle: D3/4. A2/4 C#3/8 | A2/4. E3/4 C#3/8 | B2/4. F#3/4 E3/8 | F#2/4. C#3/4 E3/8
triangle: D3/4. A2/4 C#3/8 | A2/4. E3/4 C#3/8 | D3/4 A2/8 D3/4 F3/8 | E3/4. B2/4 G#2/8
pulse1: A5/2v F#5/8 A5/8 | C#6/4.@0.86 B5/8 A5/8 E5/8 | F#5/2v D5/8 F#5/8 | E5/4. C#5/4 r/8
pulse1: A5/2v F#5/8 A5/8 | C#6/4.@0.86 B5/8 A5/4 | F5/4. E5/8 D5/4 | E5/2v r/4
pulse2: F#4/8 A4/8 C#5/8 D5/4 A4/8 | E4/8 A4/8 C#5/8 E5/4 C#5/8 | D4/8 F#4/8 A4/8 B4/4 F#4/8 | A3/8 C#4/8 E4/8 F#4/8 A4/8 C#5/8
pulse2: F#4/8 A4/8 C#5/8 D5/4 F#4/8 | E4/8 A4/8 C#5/8 E5/8 C#5/8 A4/8 | D4/8 F4/8 A4/8 B4/4 A4/8 | G#4/4 B4/8 D5/8 B4/8 G#4/8
noise: [k/4 h/8@0.37 o/4@0.4 h/8@0.33 |]x3 k/4 h/8@0.4 s/4@0.8 s/8@0.55
noise: [k/4 h/8@0.37 s/4@0.75 h/8@0.33 |]x3 k/4 k/8 t/8 t/16@0.7 t/16 s/8

section: A2
chords: A | C#m7 | Dmaj7 | E7 | F#m7 | C#m7 | Dmaj7 | C#7
duty pulse1: voice
duty pulse2: voice
triangle: A2/8! A2/8 E3/8 A3/4 E3/8 | C#3/8! C#3/8 G#2/8 C#3/4 E3/8 | D3/8! D3/8 A2/8 D3/4 F#3/8 | E3/8! E3/8 B2/8 E3/8 D3/8 B2/8
triangle: F#2/8! F#2/8 C#3/8 F#3/4 E3/8 | C#3/8! C#3/8 G#2/8 C#3/4 E3/8 | D3/8! D3/8 A2/8 D3/8 E3/8 F#3/8 | C#3/4 G#2/8 C#3/4 F3/8
pulse1: E5/8 C#5/4 A5/4 G#5/8 | G#5/8 E5/4 r/8 C#5/8 E5/8 | F#5/8 D5/4 B5/4 A5/8 | B5/4 G#5/8 E5/4 r/8
pulse1: E5/8 C#5/4 A5/4 G#5/8 | G#5/8 B5/4 C#6/4.@0.87 | A5/4. F#5/8 E5/8 D5/8 | C#5/4. r/8 C#5/8 F5/8
echo pulse2: pulse1 delay=0.5 level=0.55
noise: [k/8 h/8@0.32 k/8@0.75 s/8 h/8@0.31 o/8@0.4 |]x3 k/4 k/8 s/8 s/8@0.5 s/8@0.7
noise: [k/8 h/8@0.32 k/8@0.75 s/8 h/8@0.31 o/8@0.4 |]x3 k/8 t/8 t/8 k/8 s/16@0.6 s/16@0.8 s/8

section: C
chords: F#m | C#m | D | A | Bm7 | F#m | D | E7
triangle: F#2/4 A2/4 C#3/4 | C#3/4 E3/4 G#3/4 | D3/4 F#3/4 A3/4 | A2/4 C#3/4 E3/4
triangle: B2/4 D3/4 F#3/4 | F#2/4 A2/4 C#3/4 | D3/4 A2/4 D3/4 | E3/4 D3/4 B2/4
pulse1: A5/8 G#5/8 F#5/8 C#5/4. | r/4. G#5/8 A5/8 B5/8 | A5/8 F#5/8 E5/8 D5/4. | r/4. E5/8 F#5/8 A5/8
pulse1: B5/4 F#5/8 D5/4 B4/8 | C#5/4. r/4. | F#5/4 E5/8 D5/8 C#5/8 B4/8 | E5/4. r/4.
pulse2: C#4/4. E4/8 A4/8 B4/8 | E5/2v B4/4 | F#4/4. A3/8 D4/8 E4/8 | A4/2v C#5/4
pulse2: D5/4 B4/8 F#4/4 D4/8 | A3/4. C#4/8 F#4/8 A4/8 | A4/4 F#4/8 D4/4 F#4/8 | G#4/4. E4/8 G#4/8 B4/8
noise: [k/4 t/4@0.55 o/4@0.41 |]x3 k/4 t/4@0.6 t/8@0.55 t/8@0.8
noise: [k/4 h/8@0.36 s/4@0.8 h/8@0.35 |]x3 k/8 k/8 s/8 t/8 t/8 s/8

section: break
chords: A7 | G | D | E7
triangle: A2/8! A2/4 E3/4 A3/8 | G2/8! G2/4 D3/4 G3/8 | D3/8! D3/4 A2/4 D3/8 | E3/8! E3/8 B2/8 E3/8 F#3/8 G#3/8
pulse2: E4/8 C#4/4 A4/4 G4/8 | G4/8 D4/4 r/8 B3/8 D4/8 | F#4/8 D4/4 A4/4 F#4/8 | G#4/8 B4/8 D5/8 E5/4.
noise: [k/4 t/8@0.65 t/4@0.8 t/8@0.45 |]x3 k/8 t/8 t/8 s/16@0.55 s/16@0.7 s/16@0.9 s/16 o/8@0.6

section: B2
chords: Dmaj7 | A | Bm7 | F#m7 | Dmaj7 | A | Dm6 | A
duty pulse1: 0.5
duty pulse2: 0.25
triangle: D3/4 A2/8 D3/8 A3/8 F#3/8 | A2/4 E3/8 A3/8 E3/8 C#3/8 | B2/4 F#3/8 B3/8 A3/8 F#3/8 | F#2/4 C#3/8 F#3/8 E3/8 C#3/8
triangle: D3/4 A2/8 D3/8 A3/8 F#3/8 | A2/4 E3/8 A3/8 E3/8 C#3/8 | D3/4 A2/8 D3/8 F3/8 A3/8 | A2/4. E3/4 C#3/8
pulse1: A5/2v F#5/8 A5/8 | C#6/4.@0.88 B5/8 A5/8 E5/8 | F#5/2v D5/8 F#5/8 | E5/4. C#5/4 r/8
pulse1: A5/4. B5/8 C#6/4@0.86 | E6/4.v@0.78 C#6/8 B5/8 A5/8 | F5/4. E5/8 D5/4 | C#5/2v r/4
pulse2: F#5/4. D5/8 A4/8 D5/8 | E5/4. D5/8 C#5/8 A4/8 | D5/4. B4/8 F#4/8 B4/8 | A4/4. F#4/8 A4/8 C#5/8
pulse2: F#5/4. G#5/8 A5/4 | A5/4. E5/8 D5/8 C#5/8 | D5/4. B4/8 A4/4 | A4/4 E4/8 A4/8 B4/8 C#5/8
noise: c/4@0.7 h/8@0.35 s/8 h/8@0.3 k/8 | [k/4 h/8@0.35 s/8 h/8@0.3 k/8 |]x2 k/4 h/8@0.4 s/8 t/8 t/8
noise: [k/8 h/8@0.4 k/8 s/4 o/8@0.45 |]x3 k/4 h/8@0.35 s/16@0.55 s/16@0.8 s/8 t/8

section: turn
chords: Bm7 | C#m7 | Dmaj7 | A | Bm7 | Dm6 | Esus4 | E7
duty pulse1: voice
duty pulse2: voice
triangle: B2/4 F#3/8 B3/4 F#3/8 | C#3/4 G#2/8 C#3/4 E3/8 | D3/4 A2/8 D3/4 E3/8 | A2/4 E3/8 A3/4 E3/8
triangle: B2/4 F#3/8 B3/8 A3/8 F#3/8 | D3/4 A2/8 D3/4 F3/8 | E3/8! E3/8 B2/8 E3/4 B2/8 | E3/8 E2/8 B2/8 E3/8 F#3/8 G#3/8
pulse1: D5/8 B4/4 F#5/4 E5/8 | E5/8 C#5/4 G#5/4 F#5/8 | F#5/8 D5/4 A5/4 B5/8 | C#6/4.@0.86 r/8 B5/8 A5/8
pulse1: F#5/4 D5/8 B4/4 D5/8 | F5/4 D5/8 B4/4 D5/8 | E5/8 A5/4 B5/4 A5/8 | G#5/4 E5/8 B4/4 r/8
pulse2: r/4. B3:037/8 F#4/4 | r/4. C#4:037/8 G#4/4 | r/4. D4:047/8 A4/4 | A4/4 C#5/8 E5/4.
pulse2: D4/4 F#4/8 A4/4 F#4/8 | D4/4 F4/8 A4/4 F4/8 | E4/8 A4/8 B4/8 E5/4 B4/8 | D5/4 B4/8 G#4/8 E4/8 B3/8
noise: [k/8 h/8@0.3 h/8@0.4 s/4 h/8@0.35 |]x3 k/4 k/8 s/4 s/8@0.6
noise: [k/8 h/8@0.4 k/8 s/4 o/8@0.43 |]x2 k/4 t/8 k/4 t/8 | k/8 s/16@0.6 s/16@0.8 k/8 s/8 s/8 r/8
`;

export const cloudreachFour: Song = parseSong(source);
