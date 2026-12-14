/**
 * Marlin Shuffle. A mixolydian, 4/4 at 132. A double pickup into a jump to A gives the
 * E C# D E / A F# E C# whistle its bounce. The bass pushes the last eighth of the bar.
 * The second pulse clips its answers short, then takes the tune at the break. Its last
 * answer before the loop is Reef Rush's B A B D, low and on the original eighths.
 *
 * Launch (1), skip and chase (8 each, A G D A / F#m Bm G E7), float (8, D E C#m F#m
 * Bm D G E7), trade (8, A7 D G A / F#m Bm G E7), bass break and return (4 each).
 */
import { parseSong, type Song } from '../notation.ts';

const skip = 'E5/8 C#5/16 D5/16 E5/8 r/8 A5/8. F#5/16 E5/8 C#5/8';
const bass = `
triangle: A2/4 E3/8 A3/8 r/8 E3/8 G3/8 A3/8 | G2/4 D3/8 G3/8 r/8 D3/8 B2/8 C#3/8
triangle: D3/4 A2/8 D3/8 F#3/8 A3/8 r/8 F#3/8 | A2/8 E3/8 r/8 A3/8 E3/4 C#3/8 E3/8
triangle: F#2/4 C#3/8 F#3/8 r/8 E3/8 C#3/8 A2/8 | B2/4 F#3/8 B3/8 r/8 A3/8 F#3/8 E3/8
triangle: G2/8 B2/8 D3/8 G3/8 r/8 D3/8 B2/8 G2/8 | E2/4 E3/8 r/8 B2/8 D3/8 E3/8 G#2/8
`;
const kit = 'k/8 h/8@0.48 s/8 h/16@0.4 h/16@0.25 r/8 k/8 s/8 h/8@0.4';
const fill = 'k/8 h/8@0.4 s/8 k/8 r/8 t/16 t/16 s/8 o/8@0.55';

/** The offbeat Reef tune. */
export const reefFour: Song = parseSong(`
name: reef-4
title: Marlin Shuffle
tempo: 132
time: 4/4
key: A mixolydian
loop: skip
voice pulse1: duty=0.25 level=0.54 attack=0.003 decay=0.075 sustain=0.53 release=0.018
voice pulse2: duty=0.125 level=0.32 attack=0.004 decay=0.065 sustain=0.3 release=0.025 detune=-4
voice triangle: level=0.70 attack=0.003 decay=0.11 sustain=0.78 release=0.016
voice noise: level=0.36 attack=0.001 decay=0.05 sustain=0 release=0.02

section: launch
chords: E7
pulse1: r/4 E5/8 G#5/8 B5/8 r/8 G#5/16 A5/16 B5/8
pulse2: E4:047a/8 r/8 r/4 E4:047a/8 r/8 D4/8 B3/8
triangle: E2/8! r/8 B2/8 E3/8 r/8 D3/8 B2/8 G#2/8
noise: ${fill}

section: skip
chords: A | G | D | A | F#m | Bm | G | E7
pulse1: ${skip} | D5/4. B4/8 r/8 G4/8 B4/8 D5/8
pulse1: F#5/8 E5/16 D5/16 F#5/8 r/8 A5/4 F#5/8 E5/8 | C#5/4. B4/8 A4/4 r/4
pulse1: ${skip} | F#5/4 D5/8 B4/8 r/8 C#5/8 D5/8 F#5/8
pulse1: G5/8 F#5/16 E5/16 D5/8 r/8 B4/4 G4/8 B4/8 | E5/4v r/8 D5/8 B4/4 r/4
pulse2: r/8 C#4/8 r/4 r/8 E4/8 r/4 | r/8 B3/8 r/4 r/8 D4/8 r/4
pulse2: r/8 D4/8 r/4 r/8 F#4/8 r/4 | r/2 r/4 C#4/16 E4/16 A4/8
pulse2: r/8 A3/8 r/4 r/8 C#4/8 r/4 | r/8 D4/8 r/4 r/8 F#4/8 r/4
pulse2: r/8 B3/8 r/4 r/8 D4/8 r/4 | r/8 E4/8 r/4 r/8 G#4/8 B4/8 D5/8
${bass}
noise: [${kit} |]x3 ${fill} | [${kit} |]x3 ${fill}

section: chase
chords: A | G | D | A | F#m | Bm | G | E7
pulse1: ${skip} | D5/8 B4/16 C#5/16 D5/8 r/8 G5/4 B5/8 A5/8
pulse1: F#5/4. A5/8 A5/8 F#5/8 E5/8 D5/8 | C#5/4 E5/8 C#5/8 A4/4 r/4
pulse1: A4/8 F#4/16 G4/16 A4/8 r/8 C#5/8. E5/16 F#5/8 A5/8 | B5/4. A5/8 F#5/4v r/4
pulse1: G5/4 B5/8 A5/8 G5/8 D5/8 B4/8 G4/8 | G#4/8 B4/8 D5/8 E5/8 G#5/4 r/4
duty pulse2: 0.5
pulse2: E4/4. A4/8 r/8 G4/8 E4/4 | B3/4 D4/8 G4/8 r/8 B4/8 D5/4
pulse2: A4/4. F#4/8 D4/4 A3/4 | E4/4 r/8 A3/8 C#4/8 E4/8 G4/8 A4/8
pulse2: C#4/4 A3/4 C#4/4 E4/4 | D4/4. F#4/8 B4/8 A4/8 F#4/8 D4/8
pulse2: B3/4 D4/4 G4/4 B3/4 | E4/8 r/8 E4/8 r/8 D4/4 B3/4
${bass}
noise: [k/8 o/8@0.45 s/8 k/16 h/16@0.35 k/8 h/8@0.5 s/8 h/8@0.4 |]x3 ${fill}
noise: [${kit} |]x3 k/8 s/16 s/16 r/8 k/8 t/8 t/8 s/16 s/16 s/8

section: float
chords: D | E | C#m | F#m | Bm | D | G | E7
duty pulse1: 0.5
pulse1: A5/2.v r/8 F#5/8 | G#5/4 E5/4. B4/8 r/4 | E5/2 C#5/4 B4/8 C#5/8 | A4/2.v r/4
pulse1: B4/4. D5/8 F#5/2 | A5/4. F#5/8 D5/4 r/4 | B4/8 D5/8 G5/2v r/4 | G#5/4 B5/8 G#5/8 E5/4 r/4
echo pulse2: pulse1 delay=0.75 level=0.52
triangle: D3/4 A2/4 D3/4 F#3/4 | E3/4 B2/4 E3/4 D3/4 | C#3/4 G#2/4 C#3/4 E3/4 | F#2/4 C#3/4 F#3/4 E3/4
triangle: B2/4 F#3/4 B3/4 A3/4 | D3/4 A2/4 D3/4 F#3/4 | G2/4 D3/4 G3/8 A3/8 B3/4 | E3/4 B2/8 E3/8 D3/8 B2/8 G#2/4
noise: [k/4 h/8@0.4 h/8@0.25 s/4 o/4@0.4 |]x7 ${fill}

section: trade
chords: A7 | D | G | A | F#m | Bm | G | E7
duty pulse1: voice
pulse1: C#5/8 E5/8 G5/8 A5/8 r/2 | r/2 A5/4 F#5/4 | B4/8 D5/8 G5/8 B5/8 r/2 | r/2 A5/4 E5/4
pulse1: A5/4. F#5/8 r/2 | r/2 B5/4 F#5/4 | G5/8 B5/8 A5/8 G5/8 D5/4 r/4 | B4/4 r/4 G#4/4 r/4
pulse2: r/2 E4/8 G4/8 A4/4 | F#4/8 E4/16 D4/16 A3/4 r/2 | r/2 D4/8 G4/8 B4/4 | C#5/8 A4/16 G4/16 E4/4 r/2
pulse2: r/2 C#5/8 A4/8 F#4/4 | D4/8 F#4/16 A4/16 B4/4 r/2 | D4/4 r/4 B3/4 D4/4 | E4/4 G#4/8 E4/8 B3/4 r/4
triangle: A2/4 E3/4 A3/8 r/8 G3/4 | D3/4 A2/4 D3/8 r/8 A2/4 | G2/4 D3/4 G3/8 r/8 B2/4 | A2/4 E3/4 A3/8 r/8 G3/4
triangle: F#2/4 C#3/4 A2/8 r/8 C#3/4 | B2/4 F#3/4 B3/8 r/8 D3/4 | G2/4 D3/8 G3/8 r/8 D3/8 B2/4 | E2/4 E3/4 B2/4 G#2/4
noise: [${kit} |]x7 ${fill}

section: break
chords: A | G | D | E7
duty pulse2: voice
pulse2: [r/8 A3:047/8 r/4]x2 | [r/8 G3:047/8 r/4]x2 | [r/8 D4:047/8 r/4]x2 | E4:047a/8 r/8 B3/8 D4/8 r/4 E4/4
triangle: A2/8! r/8 A3/8 G3/8 E3/8 C#3/8 A2/4 | G2/8! r/8 G3/8 F#3/8 D3/8 B2/8 G2/4
triangle: D3/8! r/8 D4/8 A3/8 F#3/8 E3/8 D3/4 | E2/8! B2/8 D3/8 E3/8 r/4 E2/8! r/8
noise: [k/4 t/8 h/8@0.4 r/8 k/8 s/4 |]x3 ${fill}

section: return
chords: A | Bm | G | E7
pulse1: ${skip} | D5/4. F#5/8 B5/4v r/4 | G5/4 D5/4 r/2 | E5/4. B4/8 G#4/4 B4/8 D5/8
pulse2: E4/4 r/4 C#4/4 r/4 | F#4/4 r/4 D4/4 r/4 | r/2 B3/8 A3/8 B3/8 D4/8 | E4/8 r/8 B3/8 r/8 E4:047a/4 r/4
triangle: A2/4 E3/8 A3/8 r/8 E3/8 A2/4 | B2/4 F#3/8 B3/8 r/8 F#3/8 B2/4 | G2/4 D3/8 G3/8 r/8 D3/8 B2/4 | E2/8 B2/8 E3/8 G#3/8 B3/8 D4/8 B3/8 G#2/8
noise: [${kit} |]x3 k/8 h/8@0.45 s/16 s/16 k/8 t/8 t/8 s/8 r/8
`);
