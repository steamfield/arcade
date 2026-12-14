/**
 * Starting Line. The race hook on a round pulse, with a second, shorter whistle
 * answering over the rests. The bridge slips into E minor before the drum pickup.
 */
import { parseSong, type Song } from '../notation.ts';

export const title: Song = parseSong(`
name: title
title: Starting Line
tempo: 124
time: 4/4
key: G major
loop: A

voice pulse1: duty=0.5 level=0.46 attack=0.006 decay=0.12 sustain=0.52 release=0.025
voice pulse2: duty=0.25 level=0.28 attack=0.004 decay=0.08 sustain=0.33 release=0.025 detune=4
voice triangle: level=0.67 attack=0.004 decay=0.12 sustain=0.76 release=0.024
voice noise: level=0.29 attack=0.001 decay=0.05 sustain=0 release=0.02

section: A
pulse1: B4/8 A4/8 B4/8 D5/4 C5/8 B4/4 | F#5/4.v E5/8 D5/4 B4/4 | E5/8 D5/8 E5/8 G5/4 A5/8 G5/4 | F#5/4. E5/8 D5/4 A4/4
pulse1: B4/8 A4/8 B4/8 D5/4 C5/8 B4/4 | F#5/4.v E5/8 D5/4 B4/4 | A4/8 B4/8 C5/8 D5/4 E5/8 F#5/4 | G5/4. D5/8 G5/4 r/4
pulse2: r/8 D4/8 r/8 G4/8 r/4 D4/8 G4/8 | B3/4 D4/8 F#4/8 r/8 D4/8 F#4/8 A4/8
pulse2: r/8 E4/8 r/8 G4/8 r/4 E4/8 G4/8 | D4/4 A4/8 F#4/8 r/8 A3/8 D4/8 F#4/8
pulse2: G4/4. B4/8 r/8 G4/8 D4/4 | F#4/4. A4/8 r/8 F#4/8 D4/8 B3/8
pulse2: C4/8 r/8 E4/8 r/8 F#4/8 A4/8 D5/8 C5/8 | B4/4 G4/8 D4/8 r/8 B3/8 D4/8 G4/8
triangle: G2/4 D3/8 G3/8 r/8 D3/8 B2/8 D3/8 | B2/4 F#3/8 B3/8 r/8 F#3/8 D3/8 B2/8 | C3/4 G2/8 C3/8 E3/4 G3/8 C3/8 | D3/4 A2/8 D3/8 F#3/4 A2/8 F#2/8
triangle: G2/4 D3/8 G3/8 r/8 D3/8 B2/8 D3/8 | B2/4 F#3/8 B3/8 r/8 F#3/8 D3/8 B2/8 | A2/4 E3/8 A3/8 D3/4 A2/8 F#2/8 | G2/4 D3/8 G3/8 G2/4 F#2/4
noise: [k/8 h/8@0.4 s/8@0.7 h/8@0.4 r/8 k/8 s/8@0.7 h/8@0.4 |]x7 k/4 s/8@0.7 k/8 r/4 t/8 s/8

section: bridge
pulse1: B4/4 E5/8 F#5/8 G5/4. r/8 | E5/4. D5/8 C5/4 r/4 | D5/4 B4/8 D5/8 A5/4. G5/8 | F#5/2v r/4 D5/8 E5/8
pulse1: G5/8 F#5/8 E5/8 B4/4 D5/8 E5/4 | C5/8 B4/8 A4/8 E5/4 D5/8 C5/4 | B4/4. G4/8 D5/4 B4/8 G4/8 | A4/2v r/2
pulse2: G4/2 r/8 B4/8 A4/8 G4/8 | E4/4 G4/4 r/8 E4/8 G4/8 C5/8 | G4/2 D5/4 B4/4 | A4/8 F#4/8 D4/8 A3/8 D4/8 F#4/8 A4/4
pulse2: B4/4. G4/8 E4/4 G4/4 | E4/4. C4/8 A3/4 E4/4 | G4/8 D4/8 B3/8 D4/8 G4/4 D4/4 | F#4/4 D4/8 A3/8 D4/8 F#4/8 G4/8 A4/8
triangle: E2/4 B2/4 E3/4 D3/4 | C3/4 G2/4 C3/4 E3/4 | G2/4 D3/4 B2/4 G2/4 | D3/4 A2/4 D3/8 A2/8 F#2/8 D2/8
triangle: E2/4 B2/8 E3/8 G3/4 B2/4 | A2/4 E3/8 A3/8 C3/4 E3/4 | G2/4 D3/8 G3/8 B2/4 D3/4 | D2/8 D3/8 r/8 A2/8 D3/4 r/4
noise: [k/4 h/8@0.45 h/8@0.25 s/4@0.7 h/4@0.45 |]x4 [k/8 h/8@0.4 s/4@0.7 k/8 k/8 s/8@0.8 h/8@0.4 |]x3 k/4 s/8 k/8 t/8 t/8 s/16 s/16 o/8@0.55
`);
