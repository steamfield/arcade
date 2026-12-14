/**
 * Foxfire Run, Thornwood 5. E minor in 4/4 at 150 BPM. The call is two taps and a leap
 * of a minor sixth. The same two taps set off the pursuit in the middle of the loop.
 * Hook: B4 B4 G5 F#5 E5 | D5 A4 B4 D5. On its return Cmaj7 catches the falling E.
 *
 * Spark (2)    Em B7, outside the loop
 * A (8)        Em D6 Em B7 | Em D6 Cmaj7 B7
 * B (8)        G D Em7 Cmaj7 | G D Am7 B7
 * Chase (8)    Em Em D D | C C Am B7
 * Burrow (4)   Cmaj7 Cmaj7 Am B7
 * A2 (8)       Em D6 Em B7 | Cmaj7 D6 Em7 E7
 * Turn (8)     Am7 D7 G Cmaj7 | Am7 Em F#dim B7, back to A (70.4 seconds per loop)
 *
 * The triangle and kick divide eight eighths into groups of 3, 3 and 2. Pulse 2 plucks
 * the gaps, then runs under the long, round lead in B. Chase splits a line between the
 * pulses over a low E pedal. The lead goes quiet in Burrow, leaving the second pulse
 * and triangle to trade the two taps. A2 puts a faint echo behind the taps.
 * The opening of Hollow Chase (D F A G, three eighths and a quarter) becomes the lead's
 * A4 C5 E5 D5 at the start of each four-bar phrase of Turn.
 */
import { parseSong, type Song } from '../notation.ts';

const source = `
name: thornwood-5
title: Foxfire Run
tempo: 150
time: 4/4
key: E minor
loop: A

voice pulse1: duty=0.25 level=0.51 attack=0.003 decay=0.085 sustain=0.62 release=0.035
voice pulse2: duty=0.5 level=0.32 attack=0.004 decay=0.075 sustain=0.42 release=0.038 detune=6 arp=2
voice triangle: level=0.66 attack=0.002 decay=0.06 sustain=0.87 release=0.028
voice noise: level=0.31 attack=0.001 decay=0.08 sustain=0 release=0.02

section: spark
chords: Em | B7
pulse1: B4/8.@0.8 B4/16 G5/4v r/4 E5/8@0.6 r/8 | F#5/8. F#5/16 D#5/4 B4/4 r/4
pulse2: r/4. G4/8 B4/4 r/4 | r/4. F#4/8 D#4/4 F#4/8 D#4/8
triangle: E2/4. B2/4. E3/4 | B2/4. F#2/4. B2/8! B1/8!
noise: k/4. k/4. t/4 | k/4. k/8 s/8@0.6 s/8@0.8 t/16 t/16 s/8

section: A
chords: Em | D6 | Em | B7 | Em | D6 | Cmaj7 | B7
pulse1: B4/8.@0.8 B4/16 G5/4.v F#5/8 E5/4 | D5/4. A4/8 B4/4 r/8 D5/8
pulse1: B4/8.@0.8 B4/16 G5/4.v A5/8 G5/4 | F#5/4 D#5/8 B4/8 A4/4 r/4
pulse1: B4/8.@0.8 B4/16 G5/4.v F#5/8 E5/4 | D5/4. A4/8 B4/8 D5/8 F#5/4
pulse1: G5/4 E5/8 D5/8 C5/4. B4/8 | A4/8 B4/8 D#5/4 F#5/4 r/4
pulse2: r/4 G4/8 r/4 B4/8 G4/8 r/8 | r/4 F#4/8 r/4 D4/8 F#4/8 r/8
pulse2: r/4 G4/8 r/4 B4/8 E4/8 r/8 | r/4 F#4/8 r/4 D#4/8 F#4/8 A4/8
pulse2: E4/4. B3/4. G3/4 | F#3/4. A3/4. D4/4
pulse2: E4/4 G4/8 r/8 B3/4 G4/8 E4/8 | D#4/4. F#4/8 A4/4 B4/8 A4/8
triangle: E2/4 B2/8 E3/4 B2/8 E2/8 r/8 | D2/4 A2/8 D3/4 A2/8 B2/8 D3/8
triangle: E2/4 B2/8 E3/4 B2/8 E2/8 r/8 | B2/4 F#2/8 B1/4 F#2/8 A2/8 B2/8
triangle: E2/4 B2/8 E3/4 B2/8 E2/8 r/8 | D2/4 A2/8 D3/4 A2/8 F#2/8 A2/8
triangle: C3/4 G2/8 E2/4 G2/8 C3/8 E3/8 | B2/4 F#2/8 B1/4 A2/8 B2/8 D#3/8
noise: [k/8 h/8@0.3 h/8@0.5 k/8 s/8 h/8@0.3 k/8 h/8@0.4 |]x3 k/8 h/8@0.3 h/8@0.5 k/8 s/8 t/8 t/16 t/16 s/8
noise: [k/8 h/8@0.3 h/8@0.5 k/8 s/8 h/8@0.3 k/8 h/8@0.4 |]x3 k/8 h/8@0.3 t/8 k/8 s/8 s/16@0.5 s/16@0.7 k/8 o/8@0.6

section: B
chords: G | D | Em7 | Cmaj7 | G | D | Am7 | B7
duty pulse1: 0.5
duty pulse2: 0.25
pulse1: G5/2.v D5/8 E5/8 | F#5/4. A5/8 F#5/4 D5/4
pulse1: E5/2.v B4/8 D5/8 | C5/4. B4/8 G4/4 r/4
pulse1: B4/4. D5/8 G5/4. A5/8 | A5/2v F#5/4 D5/4
pulse1: E5/4. G5/8 A5/4. B5/8 | A5/4 F#5/8 D#5/8 B4/4 r/4
pulse2: B3/8 D4/8 G4/8 B4/8 A4/8 G4/8 D4/4 | F#4/4 A4/8 D5/8 A4/4 F#4/4
pulse2: G3/8 B3/8 E4/8 G4/8 F#4/8 E4/8 B3/4 | E4/4 G4/8 E4/8 C4/8 D4/8 E4/8 G4/8
pulse2: D4/4 B3/8 D4/8 G4/4 B4/8 G4/8 | F#4/8 A4/8 D5/8 A4/8 F#4/8 E4/8 D4/4
pulse2: C4/8 E4/8 A4/8 C5/8 E5/4 A4/4 | D#5/4 A4/4 F#4/8 D#4/8 B3/8 F#4/8
triangle: G2/8! G2/4 D3/8 B2/4 D3/4 | F#2/8! F#2/4 D3/8 A2/4 F#2/4
triangle: E2/8! E2/4 B2/8 G2/4 B2/4 | C3/8! C3/4 G2/8 E2/8 G2/8 B2/8 D3/8
triangle: G2/8! G2/4 D3/8 B2/4 D3/4 | F#2/8! F#2/4 D3/8 A2/4 F#2/4
triangle: A2/8! A2/4 E3/8 C3/4 E3/4 | B2/8! B2/4 A2/8 F#2/8 A2/8 B2/8 D#3/8
noise: c/4 s/8 h/8@0.35 k/4 s/8 o/8@0.4 | [k/4 s/8 h/8@0.35 k/4 s/8 o/8@0.4 |]x2 k/4 s/8 h/8@0.35 k/8 k/8 s/8 t/8
noise: [k/4 s/8 h/8@0.35 k/4 s/8 o/8@0.4 |]x3 k/4 s/8 h/8@0.35 k/8 t/8 s/16@0.6 s/16 s/8

section: chase
chords: Em | Em | D | D | C | C | Am | B7
duty pulse1: 0.125
duty pulse2: voice
pulse1: E5/8. E5/16 B4/8 r/8 r/2 | r/2 G4/8 B4/8 E5/4
pulse1: D5/8. D5/16 A4/8 r/8 r/2 | r/2 F#4/8 A4/8 D5/4
pulse1: C5/8. C5/16 G4/8 r/8 r/2 | r/2 G4/8 C5/8 E5/4
pulse1: E5/8. E5/16 C5/8 B4/8 A4/4 C5/4 | D#5/8. D#5/16 F#5/8 A5/8 B5/4 r/4
pulse2: r/4. G4/8 E4/8 G4/8 B4/4 | G4/8. G4/16 E4/8 B3/8 r/2
pulse2: r/4. F#4/8 D4/8 F#4/8 A4/4 | F#4/8. F#4/16 D4/8 A3/8 r/2
pulse2: r/4. E4/8 C4/8 E4/8 G4/4 | E4/8. E4/16 C4/8 G3/8 r/2
pulse2: C4/4. E4/8 A3/4 E4/4 | F#4/4. A4/8 B4/4 F#4/8 D#4/8
triangle: [E2/4. E2/4. B2/4 |]x2 [E2/4. E2/4. A2/4 |]x2
triangle: E2/4. E2/4. G2/4 | C3/4. E2/4. G2/4 | A2/4. E3/4. C3/4 | B2/4. F#2/4. D#2/8 B1/8
noise: [k/4 h/8@0.4 t/4 h/8@0.4 s/4 | k/4 h/8@0.4 t/4 h/8@0.4 s/8 t/8 |]x3
noise: k/8 h/8@0.4 t/8 k/8 s/4 k/4 | k/8 t/8 t/8 k/8 s/8 t/8 t/4

section: burrow
chords: Cmaj7 | Cmaj7 | Am | B7
duty pulse2: 0.25
pulse2: B3/8. B3/16 G4/4.v E4/8 C4/4 | r/4 G3/8 C4/8 E4/8 G4/8 B4/4
pulse2: E4/8. E4/16 C5/4.v B4/8 A4/4 | F#4/4 D#4/8 F#4/8 A4/4 r/4
triangle: C3/4. G2/4. C3/4 | C3/8. C3/16 G3/4 E3/4 C3/4
triangle: A2/4. E3/4. A2/4 | B2/8. B2/16 F#3/4 B3/8! F#3/8! B2/8! F#2/8!
noise: k/4. t/8@0.5 r/4 t/4 | k/4. t/8@0.5 r/4 t/8 t/8
noise: k/4. t/8@0.5 r/4 t/4 | k/4. k/8 t/8 t/8 s/16 s/16 o/8@0.6

section: A2
chords: Em | D6 | Em | B7 | Cmaj7 | D6 | Em7 | E7
duty pulse1: voice
duty pulse2: voice
pulse1: B4/8.@0.8 B4/16 G5/4.v F#5/8 E5/4 | D5/4. A4/8 B4/8 A4/8 F#4/4
pulse1: B4/8.@0.8 B4/16 G5/4.v A5/8 B5/4 | A5/4 F#5/8 D#5/8 B4/4 r/4
pulse1: B4/8.@0.8 B4/16 G5/4.v F#5/8 E5/4 | F#5/4. D5/8 B4/8 D5/8 A5/4
pulse1: G5/4. D5/8 E5/4 B4/4 | D5/4 B4/8 G#4/8 B4/4 r/4
echo pulse2: pulse1 delay=0.75 level=0.49
triangle: E2/8! E2/8 B2/8 E3/8 E2/8 B2/8 E3/4 | D2/8! D2/8 A2/8 D3/8 D2/8 A2/8 B2/4
triangle: E2/8! E2/8 B2/8 E3/8 E2/8 B2/8 E3/4 | B1/8! B1/8 F#2/8 B2/8 A2/8 F#2/8 D#2/4
triangle: C2/8! C2/8 G2/8 C3/8 E2/8 G2/8 B2/4 | D2/8! D2/8 A2/8 D3/8 F#2/8 A2/8 D3/4
triangle: E2/8! E2/8 B2/8 E3/8 D3/8 B2/8 G2/4 | E2/8! E2/8 G#2/8 B2/8 D3/8 B2/8 G#2/4
noise: [k/8 h/8@0.4 o/8@0.5 k/8 s/8 h/8@0.4 k/8 o/8@0.5 |]x3 k/8 h/8@0.4 o/8@0.5 k/8 s/8 t/16 t/16 k/8 t/8
noise: [k/8 h/8@0.4 o/8@0.5 k/8 s/8 h/8@0.4 k/8 o/8@0.5 |]x3 k/8 t/8 t/8 k/8 s/8 s/16@0.5 s/16@0.7 t/8 t/8

section: turn
chords: Am7 | D7 | G | Cmaj7 | Am7 | Em | F#dim | B7
duty pulse1: 0.5
duty pulse2: 0.25
pulse1: A4/8 C5/8 E5/8 D5/4 C5/8 E5/4 | F#5/4. E5/8 D5/4 C5/4
pulse1: B4/8 D5/8 G5/8 F#5/4 E5/8 D5/4 | E5/2v C5/4 r/4
pulse1: A4/8 C5/8 E5/8 D5/4 C5/8 E5/4 | G5/8. G5/16 B5/4.v A5/8 G5/4
pulse1: F#5/4 C5/8 A4/8 C5/4. E5/8 | D#5/4 F#5/8 A5/8 F#5/8 D#5/8 B4/8 r/8
pulse2: r/8 A3:037a/8 r/4 C4/4 E4/4 | A4/4 F#4/4 r/8 D4:047a/8 r/4
pulse2: r/8 G3:047c/8 r/4 B3/4 D4/4 | G4/8 E4/8 C4/8 E4/8 G4/4 B4/8 G4/8
pulse2: r/8 A3:037a/8 r/4 C4/4 E4/4 | B4/4 G4/4 E4/4 B3/4
pulse2: C4/4. A3/8 F#3/4 A3/4 | B3:047a/8 r/8 F#4/4 A4/4 F#4/8 D#4/8
triangle: A2/4 E3/4 G2/4 C3/4 | D3/4 A2/4 F#2/4 A2/4
triangle: G2/4 D3/4 B2/4 D3/4 | C3/4 G2/4 E2/8 G2/8 C3/4
triangle: A2/4. E3/4. C3/4 | E2/4. B2/4. G2/4
triangle: F#2/4 A2/8 C3/4 A2/8 F#2/4 | B2/4 A2/8 F#2/4 D#2/8 B1/4
noise: c/4 s/8 h/8@0.3 k/4 s/4 | [k/4 s/8 h/8@0.3 k/4 s/4 |]x2 k/4 s/8 t/8 k/4 s/8 s/8@0.5
noise: k/4 h/8@0.4 k/4 h/8@0.4 s/4 | k/4 h/8@0.4 k/4 t/8 s/4
noise: k/8 h/8@0.4 t/8 k/8 s/8@0.55 s/8@0.75 k/8 t/8 | k/8 s/16@0.5 s/16@0.7 t/8 k/8 s/8 t/8 k/8 r/8
`;

export const thornwoodFive: Song = parseSong(source);
