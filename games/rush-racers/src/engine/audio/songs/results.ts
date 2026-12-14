/** Victory Float. A loping 12/8 version of the hook, passed from whistle to bell. */
import { parseSong, type Song } from '../notation.ts';

const brush = 'k/4@0.6 h/8@0.25 s/4@0.42 h/8@0.25 r/4 k/8@0.45 s/4@0.42 h/8@0.3';

export const results: Song = parseSong(`
name: results
title: Victory Float
tempo: 144
time: 12/8
key: G major
loop: float

voice pulse1: duty=0.5 level=0.41 attack=0.009 decay=0.14 sustain=0.48 release=0.045
voice pulse2: duty=0.25 level=0.28 attack=0.005 decay=0.11 sustain=0.34 release=0.036 detune=-4
voice triangle: level=0.61 attack=0.004 decay=0.1 sustain=0.8 release=0.035
voice noise: level=0.26 attack=0.001 decay=0.05 sustain=0 release=0.02

section: float
pulse1: B4/4 A4/8 B4/4 D5/8 r/4. G5/4. | E5/4. D5/4 B4/8 r/2. | C5/4 B4/8 C5/4 E5/8 r/4. G5/4. | F#5/2.v r/4. D5/4 C5/8
pulse1: B4/4 A4/8 B4/4 D5/8 G5/4. A5/4. | B5/4. A5/4 G5/8 E5/2. | C5/4. E5/4 G5/8 F#5/4. D5/4 C5/8 | B4/2.v r/2.
pulse2: r/4 D4/8 G4/4. B4/4 A4/8 G4/4. | G4/4. E4/4. G4/4 F#4/8 G4/4 B4/8 | r/4 E4/8 G4/4. C5/4 B4/8 G4/4. | D4/4 F#4/8 A4/4 C5/8 A4/4. F#4/4.
pulse2: G4/4. D4/4. G4/4. B4/4. | G4/4. B4/4. G4/4 F#4/8 E4/4. | E4/4. G4/4. A4/4. F#4/4. | G4/4. D4/4. B4/4 A4/8 B4/4 D5/8
triangle: G2/4. D3/4. G3/4. F#3/4. | E3/4. B2/4. E2/4. B2/4. | C3/4. G2/4. C3/4. E3/4. | D3/4. A2/4. D3/4. F#2/4.
triangle: G2/4. B2/4. D3/4. G3/4. | E3/4. B2/4. E2/4. G2/4. | A2/4. E3/4. D3/4. F#2/4. | G2/4. D3/4. G3/4. B2/4.
noise: [${brush} |]x7 k/4. h/4.@0.4 r/2.

section: drift
pulse1: r/4. G5/4 E5/8 D5/4. C5/4. | r/4. G5/4 Eb5/8 D5/4. C5/4. | B4/4. D5/4 G5/8 A5/4. G5/4. | F#5/2.v r/2.
pulse2: E4/4 G4/8 C5/4. G4/4. E4/4. | Eb4/4 G4/8 C5/4. G4/4. Eb4/4. | G4/4. B4/4. D5/4. B4/4. | A4/4. F#4/4. D4/4 F#4/8 A4/4 C5/8
triangle: C3/4. E3/4. G3/4. E3/4. | C3/4. Eb3/4. G3/4. Eb3/4. | G2/4. D3/4. B2/4. G2/4. | D3/4. A2/4. D3/4. F#2/4.
noise: [${brush} |]x3 k/4. h/4.@0.4 t/4@0.5 t/8@0.5 s/4@0.4 h/8@0.3
`);
