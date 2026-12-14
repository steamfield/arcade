/**
 * Undertow Run. D minor, 4/4 at 176. A D F E D / C A, with two little sixteenth
 * pickups before a long note. The whistle drops away for a low answering phrase.
 * Reef Rush's B A B D appears down an octave in the pulse 2 pickup to the reprise.
 *
 * Intro 2, chase 8 (Dm Bb F C), chase varied 8, open water 8 (F C Bb F,
 * Gm Dm Bb A7), dive 8 (Dm C Bb A), break 4, reprise 8, turn 4. Octaves
 * answer the bass's downbeats, then give way to a walking line in open water.
 */
import { parseSong, type Song } from '../notation.ts';

const call = 'A4/8 D5/8 F5/4. E5/16 D5/16 C5/8 A4/8';
const reply = 'Bb4/4 D5/8 F5/8 r/8 D5/8 C5/8 Bb4/8';
const rudder = `
triangle: D3/8 D4/16 D4/16 A2/8 D3/8 r/8 A2/8 D3/8 C3/8 | Bb2/8 Bb3/16 Bb3/16 F3/8 Bb2/8 r/8 F3/8 D3/8 E3/8
triangle: F2/8 F3/16 F3/16 C3/8 F3/8 r/8 A3/8 G3/8 F3/8 | C3/8 C4/16 C4/16 G2/8 C3/8 E3/8 G3/8 C3/8 A2/8
`;
const drive = 'k/8 h/16@0.45 h/16@0.3 s/8 h/8@0.4 k/8 k/8 s/8 h/8@0.45';
const roll = 'k/8 h/8@0.4 s/8 k/8 t/16 t/16 k/8 s/16 s/16 o/8@0.55';
const lift = 'k/8 o/8@0.45 s/8 h/8@0.35 k/8 h/8@0.35 s/8 k/8';

/** The sprint through the Reef's deep channel. */
export const reefFive: Song = parseSong(`
name: reef-5
title: Undertow Run
tempo: 176
key: D minor
time: 4/4
loop: chase
voice pulse1: duty=0.25 level=0.54 attack=0.003 decay=0.09 sustain=0.54 release=0.021
voice pulse2: duty=0.125 level=0.32 attack=0.002 decay=0.07 sustain=0.39 release=0.018 detune=4
voice triangle: level=0.69 attack=0.002 decay=0.08 sustain=0.86 release=0.015
voice noise: level=0.33 attack=0.001 decay=0.05 sustain=0 release=0.02

section: intro
chords: Dm | A7
pulse1: D5/8 r/8 D5/8 F5/8 A5/4 r/4 | E5/8 r/8 E5/8 G5/8 A5/8 G5/8 E5/8 C#5/8
pulse2: A3/8 r/8 A3/8 D4/8 F4/4 r/4 | C#4/8 r/8 C#4/8 E4/8 G4/8 E4/8 C#4/8 A3/8
triangle: D3/8! r/8 D3/8 F3/8 A3/4 A2/8! r/8 | A2/8! r/8 E3/8 A3/8 G3/8 E3/8 C#3/8 A2/8
noise: c/4@0.6 k/8 s/8 t/4 k/8 s/8 | ${roll}

section: chase
chords: [Dm | Bb | F | C |]x2
pulse1: ${call} | ${reply} | A4/8 C5/8 F5/4. G5/16 A5/16 G5/8 F5/8 | E5/4v r/8 D5/8 C5/4 r/4
pulse1: ${call} | Bb4/4 D5/8 F5/8 Bb5/4 A5/8 G5/8 | A5/8 C6/8 A5/4 F5/8 E5/8 D5/8 C5/8 | G5/4. E5/8 C5/8 r/8 E5/8 G5/8
pulse2: r/8 F4/8 r/8 D4/8 r/8 A3/8 D4/4 | r/8 D4/8 r/8 Bb3/8 r/8 F3/8 Bb3/4
pulse2: r/8 A3/8 r/8 C4/8 r/8 F4/8 A4/4 | G4/8 r/8 G4/8 E4/8 r/8 C4/8 D4/8 E4/8
pulse2: r/8 D4/8 F4/8 A4/8 r/8 F4/8 D4/4 | r/8 F4/8 Bb4/8 D5/8 r/8 Bb4/8 F4/4
pulse2: F4/4 A4/8 C5/8 r/4 A4/4 | E4/4 G4/4 r/8 G4/8 C5/8 E5/8
${rudder}
${rudder}
noise: [${drive} |]x3 ${roll} | [${drive} |]x3 ${roll}

section: spray
chords: Dm | Bb | F | C | Dm | Bb | Gm | A7
pulse1: ${call} | ${reply} | C5/8 F5/8 A5/4. G5/16 F5/16 E5/8 C5/8 | G5/4. A5/8 C6/4v r/4
pulse1: A5/8 F5/8 D5/4. C5/16 D5/16 E5/8 F5/8 | D5/4 Bb4/8 D5/8 F5/4 r/4
pulse1: G5/8 Bb5/8 A5/8 G5/8 D5/4 Bb4/4 | A4/8 C#5/8 E5/4 G5/8 F5/8 E5/8 C#5/8
echo pulse2: pulse1 delay=0.75 level=0.49
${rudder}
triangle: D3/8 D4/16 D4/16 A2/8 D3/8 r/8 A2/8 D3/8 C3/8 | Bb2/8 Bb3/16 Bb3/16 F3/8 Bb2/8 r/8 F3/8 D3/8 Bb2/8
triangle: G2/8 G3/8 D3/8 G2/8 Bb2/8 D3/8 G3/8 Bb3/8 | A2/8 E3/8 A3/8 G3/8 E3/8 C#3/8 A2/4
noise: [${lift} |]x3 ${roll} | [${lift} |]x3 ${roll}

section: open
chords: F | C | Bb | F | Gm | Dm | Bb | A7
duty pulse1: 0.5
pulse1: A5/2.v G5/8 F5/8 | G5/2 E5/4 r/4 | D5/4. F5/8 Bb5/4 A5/8 G5/8 | F5/2.v r/4
pulse1: Bb4/4 D5/4 G5/2 | A5/4. F5/8 D5/4 r/4 | F5/4 D5/4 Bb4/4 D5/4 | C#5/2v r/4 E5/4
duty pulse2: 0.25
pulse2: C4/4 F4/4 A4/4 C5/4 | E4/4 G4/4 C5/8 Bb4/8 G4/4 | Bb3/4 D4/4 F4/2 | C4/4 F4/4 A4/8 G4/8 F4/4
pulse2: D4/4 G4/4 Bb4/4 D5/4 | F4/2 r/8 A4/8 F4/8 D4/8 | Bb3/4 D4/4 F4/4 D4/4 | E4/2 G4/4 A4/4
triangle: F2/4 A2/4 C3/4 D3/4 | C3/4 E3/4 G3/4 C3/4 | Bb2/4 D3/4 F3/4 D3/4 | F2/4 C3/4 F3/4 A3/4
triangle: G2/4 Bb2/4 D3/4 E3/4 | D3/4 F3/4 A3/4 C3/4 | Bb2/4 D3/4 F3/4 Bb3/4 | A2/4 A3/4 G3/8 E3/8 C#3/8 A2/8
noise: [k/4 h/8@0.35 h/8@0.25 s/4 h/8@0.3 k/8 |]x7 ${roll}

section: dive
chords: [Dm | C | Bb | A |]x2
duty pulse1: 0.125
pulse1: D5/8 A4/8 D5/8 A4/8 r/2 | C5/8 G4/8 C5/8 G4/8 r/2 | Bb4/8 D5/8 Bb4/8 D5/8 r/2 | A4/4 C#5/4 E5/4 r/4
pulse1: D5/8 F5/8 A5/4 r/8 F5/8 E5/8 D5/8 | C5/8 E5/8 G5/4 r/8 E5/8 D5/8 C5/8
pulse1: Bb4/8 D5/8 F5/4 r/8 D5/8 C5/8 Bb4/8 | A4/8 E5/8 C#5/4 A4/4 r/4
pulse2: r/2 A3/8 D4/8 F4/8 A4/8 | r/2 G3/8 C4/8 E4/8 G4/8 | r/2 F3/8 Bb3/8 D4/8 F4/8 | E4/4 A3/4 C#4/4 E4/4
pulse2: [r/8 D4:037/8 r/4]x2 | [r/8 C4:047/8 r/4]x2 | [r/8 Bb3:047/8 r/4]x2 | [r/8 A3:047/8 r/4]x2
triangle: [D3/4 D3/8 A2/8 D3/4 D3/8 A2/8 | C3/4 C3/8 G2/8 C3/4 C3/8 G2/8 | Bb2/4 Bb2/8 F2/8 Bb2/4 Bb2/8 F2/8 | A2/4 A2/8 E3/8 A2/4 A2/8 C#3/8 |]x2
noise: [k/8 k/8 t/4 k/8 k/8 s/4 |]x3 ${roll} | [${drive} |]x3 ${roll}

section: break
chords: Dm | Bb | Gm | A7
pulse2: D4/8 F4/8 A4/8 F4/8 r/8 D4/8 F4/4 | D4/8 F4/8 Bb4/8 F4/8 r/8 D4/8 Bb3/4
pulse2: G3/8 Bb3/8 D4/8 G4/8 r/8 D4/8 Bb3/4 | A3/4 E4/4 B3/8 A3/8 B3/8 D4/8
triangle: D3/8! r/8 A2/4 D3/8! r/8 A2/4 | Bb2/8! r/8 F3/4 Bb2/8! r/8 F3/4 | G2/8! r/8 D3/4 G2/8! r/8 D3/4 | A2/8! E3/8 A3/4 r/2
noise: [k/4 t/4 k/4 s/4 |]x3 k/8 t/8 s/16 s/16 s/8 r/2

section: reprise
chords: [Dm | Bb | F | C |]x2
duty pulse1: voice
pulse1: ${call} | Bb4/8 D5/8 F5/4. E5/16 D5/16 C5/8 Bb4/8 | A4/8 C5/8 F5/4. A5/16 G5/16 F5/8 E5/8 | G5/4 C5/4 E5/4 r/4
pulse1: ${call} | D5/4 F5/8 G5/8 Bb5/4v r/4 | A5/8 C6/8 A5/4 G5/8 F5/8 E5/8 F5/8 | E5/4. G5/8 C6/4 G5/4
pulse2: F4/4 A4/4 D4/4 A3/4 | D4/4 F4/4 Bb3/4 F3/4 | C4/4 A3/4 F4/4 A4/4 | E4/4 G4/4 C4/8 E4/8 G4/8 C5/8
pulse2: F4/8 A4/8 D5/4. C5/16 Bb4/16 A4/8 F4/8 | Bb3/4 D4/8 F4/8 Bb4/4 F4/4
pulse2: F4/8 A4/8 C5/4 E5/8 D5/8 C5/8 A4/8 | G4/4. E4/8 G4/4 E4/4
${rudder}
${rudder}
noise: c/4@0.65 s/8 k/8 k/8 h/8@0.4 s/4 | [${lift} |]x2 ${roll} | [${drive} |]x3 ${roll}

section: turn
chords: Gm | Bb | A7 | A
pulse1: Bb5/4. G5/8 D5/4 r/4 | F5/4. D5/8 Bb4/4 r/4 | E5/8 C#5/8 A4/8 C#5/8 E5/4 G5/4 | A5/4v r/4 E5/8 C#5/8 A4/4
pulse2: r/4 G4/8 Bb4/8 r/4 D4/8 G4/8 | r/4 F4/8 D4/8 r/4 Bb3/8 D4/8 | C#4/4 E4/4 A3/4 C#4/4 | A3:047/4 r/4 C#4/8 E4/8 A4/4
triangle: G2/8 D3/8 G3/8 A3/8 Bb3/4 D3/4 | Bb2/8 D3/8 F3/8 Bb3/8 F3/4 D3/4
triangle: A2/8 A3/8 E3/8 A2/8 G3/8 E3/8 C#3/8 E3/8 | A2/8! r/4. A2/8 E3/8 A3/8 C#3/8
noise: [${drive} |]x2 ${roll} | k/4 r/4 t/8 t/8 s/16 s/16 s/8
`);
