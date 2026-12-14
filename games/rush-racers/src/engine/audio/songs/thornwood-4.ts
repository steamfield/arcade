/**
 * Millstream Skip, Thornwood 4. F mixolydian, 12/8 at 180 BPM (120 dotted quarters).
 * The whistle skips onto the third beat an eighth early, then tumbles back down the bank.
 * Hook: C5 A4 C5 D5 F5 Eb5 C5 | Bb4 D5 C5 Bb4. The second pulse whistles back in the gaps.
 * The first four notes of Hollow Chase, transposed to G4 Bb4 D5 C5, open the pickup and
 * return in the lead at the turn, still three eighths and a quarter.
 *
 * Pickup (2)    Gm7 C7, once only
 * A (8)         F7 Bb6 F7 Cm7 | F7 Bb6 Eb C7
 * B (8)         Gm7 C7 F6 F7 | Bb Bbm7 F C7
 * A2 (8)        F7 Bb6 F7 Cm7 | F7 Bb6 Gm7 C7
 * Stones (4)    Dm7 Am7 Bb6 C7
 * Break (4)     F7 F7 Bb7 Bb7
 * Turn (4)      Gm7 Bbm6 F6 C7, back to A (72 seconds per loop)
 *
 * Pulse 1 trades its round whistle for a brighter sustained line in B and short calls on
 * the stones. Pulse 2 switches from replies to a descending inner part, a swing echo in
 * A2 and a plucked solo in the break. Triangle walks in four, then plays three against
 * four on the stones. Noise taps the backbeat, opening out to a half-time snare in B.
 */
import { parseSong, type Song } from '../notation.ts';

const source = `
name: thornwood-4
title: Millstream Skip
tempo: 180
time: 12/8
key: F mixolydian
loop: A

voice pulse1: duty=0.5 level=0.5 attack=0.004 decay=0.11 sustain=0.61 release=0.045
voice pulse2: duty=0.25 level=0.33 attack=0.003 decay=0.092 sustain=0.39 release=0.04 detune=-6 arp=3
voice triangle: level=0.64 attack=0.002 decay=0.06 sustain=0.86 release=0.025
voice noise: level=0.3 attack=0.001 decay=0.075 sustain=0 release=0.02

section: pickup
chords: Gm7 | C7
pulse1: G4/8 Bb4/8 D5/8 C5/4 Bb4/8@0.8 G4/4. r/4. | G4/4 E4/8 G4/4 Bb4/8 C5/4. r/4.
pulse2: r/2. r/4 D4/8 F4/4 D4/8 | C4/4. r/4. Bb3/4 A3/8 G3/4 E3/8
triangle: G2/4. r/4. D3/4. G2/4. | C3/4. Bb2/4. A2/4. G2/4 E2/8
noise: k/4. r/4. t/4 h/8@0.4 s/4. | k/4 h/8@0.4 s/4 t/8 k/8 t/8 s/8 s/4 o/8@0.5

section: A
chords: F7 | Bb6 | F7 | Cm7 | F7 | Bb6 | Eb | C7
pulse1: C5/4 A4/8 C5/8 D5/8 F5/2v Eb5/4 C5/8 | Bb4/4. r/8 D5/4 C5/8 Bb4/4 r/4.
pulse1: C5/4 A4/8 C5/8 D5/8 F5/2v G5/4 A5/8 | G5/4 F5/8 Eb5/4 D5/8 C5/4. r/4.
pulse1: C5/4 A4/8 C5/8 D5/8 F5/2v Eb5/4 C5/8 | Bb4/4 D5/8 F5/4 D5/8 G5/4 F5/8 D5/4.
pulse1: Eb5/4. Bb4/4 G4/8 Bb4/4 C5/8 D5/8 Eb5/8 F5/8 | E5/4. G5/4 E5/8 C5/4. r/4.
pulse2: r/4 A3/8 r/4 C4/8 Eb4/4 C4/8 A3/4. | D4/4. F4/4. r/4 F4/8 G4/4 F4/8
pulse2: r/4 A3/8 r/4 C4/8 Eb4/4 F4/8 A4/4. | Bb4/4. G4/4. r/4 Eb4/8 G4/4 Bb4/8
pulse2: F4/4. A4/4. Eb4/4. C4/4. | D4/4. r/4 Bb3/8 D4/4. F4/4.
pulse2: G4/4. Eb4/4. Bb3/4. G3/4. | G3/4. Bb3/4. r/4 E4/8 G4/4 Bb4/8
triangle: F2/4 C3/8 A2/4. D3/4 C3/8 A2/4. | Bb2/4 F3/8 D3/4. C3/4 Bb2/8 G2/4.
triangle: F2/4 C3/8 A2/4. C3/4 D3/8 Eb3/4. | C3/4 G2/8 Bb2/4. C3/4 Bb2/8 G2/4.
triangle: F2/4 C3/8 A2/4. D3/4 C3/8 A2/4. | Bb2/4 F3/8 D3/4. Bb2/4 C3/8 D3/4.
triangle: Eb3/4. D3/4. Bb2/4. G2/4. | C3/4. Bb2/4. G2/4 F2/8 E2/4 G2/8
noise: c/4 h/8@0.35 s/4 h/8@0.4 k/4 h/8@0.35 s/4 h/8@0.4 | [k/4 h/8@0.35 s/4 h/8@0.4 k/4 h/8@0.35 s/4 h/8@0.4 |]x2
noise: k/4 h/8@0.35 s/4 h/8@0.4 k/4 t/8 s/8 t/8 s/8@0.6 | [k/4 h/8@0.35 s/4 h/8@0.4 k/4 h/8@0.35 s/4 h/8@0.4 |]x3
noise: k/4 h/8@0.35 s/4 k/8 s/4 t/8 t/4 o/8@0.55

section: B
chords: Gm7 | C7 | F6 | F7 | Bb | Bbm7 | F | C7
duty pulse1: 0.25
duty pulse2: 0.5
pulse1: D5/2.v r/8 F5/4 G5/4 A5/8 | G5/4. E5/4 C5/8 Bb4/4. r/4.
pulse1: A4/2.v r/8 C5/4 D5/4 F5/8 | Eb5/2.v C5/4. r/4.
pulse1: D5/4. F5/4. Bb5/2.v | Ab5/4. F5/4 Db5/8 Bb4/4. r/4.
pulse1: A4/4. C5/4 D5/8 F5/2.v | E5/4. D5/4 C5/8 G4/4. r/4.
pulse2: Bb4/4. A4/4 G4/8 F4/4. D4/4. | E4/4. G4/4. r/4 E4/8 G4/4 E4/8
pulse2: F4/4. D4/4 C4/8 A3/4. C4/4. | A4/4. G4/4 F4/8 Eb4/4 C4/8 A3/4.
pulse2: F4/4. Bb4/4. D5/4 C5/8 Bb4/4. | Db5/4. Ab4/4. F4/4 Db4/8 F4/4.
pulse2: C4/4. A3/4. C4/4 D4/8 F4/4 A4/8 | G4/4. E4/4. Bb3/4 C4/8 E4/4 G4/8
triangle: G2/4. D3/4 G2/8 Bb2/4. D3/4. | C3/4. G2/4 C3/8 E3/4. G2/4.
triangle: F2/4. C3/4 F2/8 D3/4. C3/4. | F2/4. A2/4 C3/8 Eb3/4. C3/4.
triangle: Bb2/4. F3/4 Bb2/8 D3/4. F3/4. | Bb2/4. F3/4 Bb2/8 Db3/4. Bb2/4.
triangle: F2/4. A2/4 C3/8 F3/4. D3/4. | C3/4. Bb2/4. G2/4. E2/4.
noise: [k/4. h/4@0.35 h/8@0.4 s/4. h/4@0.35 h/8@0.4 |]x3 k/4. h/4@0.35 k/8 s/4 t/8 t/4.
noise: [k/4. h/4@0.35 h/8@0.4 s/4. h/4@0.35 h/8@0.4 |]x3 k/4. s/4@0.55 s/8@0.7 k/4 t/8 s/8 s/8 o/8@0.55

section: A2
chords: F7 | Bb6 | F7 | Cm7 | F7 | Bb6 | Gm7 | C7
duty pulse1: voice
duty pulse2: voice
pulse1: C5/4 A4/8 C5/8 D5/8 F5/2v Eb5/4 C5/8 | Bb4/4. r/8 D5/4 C5/8 Bb4/4 F4/4 G4/8
pulse1: A4/4 F4/8 A4/8 C5/8 Eb5/2v F5/4 G5/8 | Eb5/4 D5/8 C5/4 Bb4/8 G4/4. r/4.
pulse1: C5/4 A4/8 C5/8 D5/8 F5/2v Eb5/4 C5/8 | D5/4 F5/8 G5/4 A5/8 Bb5/4. F5/4 D5/8
pulse1: G5/4. D5/4 Bb4/8 G4/4 A4/8 Bb4/4 D5/8 | E5/4 D5/8 C5/4 Bb4/8 G4/4. r/4.
echo pulse2: pulse1 delay=1 level=0.48
triangle: F2/8! F2/4 A2/4 C3/8 D3/4 C3/8 A2/4. | Bb2/8! Bb2/4 D3/4 F3/8 G3/4 F3/8 D3/4.
triangle: F2/8! F2/4 A2/4 C3/8 Eb3/4 D3/8 C3/4. | C3/8! C3/4 G2/4 C3/8 Bb2/4 G2/8 Eb2/4.
triangle: F2/8! F2/4 A2/4 C3/8 D3/4 C3/8 A2/4. | Bb2/8! Bb2/4 D3/4 F3/8 G3/4 F3/8 D3/4.
triangle: G2/8! G2/4 Bb2/4 D3/8 F3/4 D3/8 Bb2/4. | C3/4 Bb2/8 G2/4 E2/8 C2/4. r/4.
noise: [k/4 h/8@0.4 s/4 o/8@0.4 k/4 k/8@0.65 s/4 h/8@0.4 |]x3 k/4 h/8@0.4 s/4 o/8@0.4 k/4 s/8@0.5 s/4 t/8
noise: [k/4 h/8@0.4 s/4 o/8@0.4 k/4 k/8@0.65 s/4 h/8@0.4 |]x3 k/4 s/8@0.55 s/4 t/8 k/4. t/8 t/8 s/8

section: stones
chords: Dm7 | Am7 | Bb6 | C7
duty pulse1: 0.125
pulse1: A4/8 C5/8 D5/4 F5/4 r/2. | E5/8 D5/8 C5/4 A4/4 r/2.
pulse1: Bb4/8 D5/8 F5/4 G5/4 r/2. | G5/4. E5/4. C5/4. r/4.
pulse2: r/2. F4/8 A4/8 C5/4 D5/4 | r/2. C5/8 Bb4/8 A4/4 E4/4
pulse2: r/2. D4/8 F4/8 Bb4/4 D5/4 | E4/4. G4/4. Bb3/4 G4/8 E4/4.
triangle: D3/4 A2/4 C3/4 A2/4 F2/4 A2/4 | A2/4 E3/4 G3/4 E3/4 C3/4 A2/4
triangle: Bb2/4 F3/4 G3/4 F3/4 D3/4 Bb2/4 | C3/4. G2/4. C3/4. Bb2/4 G2/8
noise: [k/4. t/4 h/8@0.3 k/4. t/4 h/8@0.3 |]x3 k/4. t/4 k/8 s/8 t/8 s/8 t/4 o/8@0.5

section: break
chords: F7 | F7 | Bb7 | Bb7
duty pulse2: 0.5
pulse2: C4/4 A3/8 C4/8 D4/8 F4/2v Eb4/4 C4/8 | A3/4. F3:047a/8 r/4 C4/4 Eb4/8 F4/4 A4/8
pulse2: F4/4 D4/8 F4/8 G4/8 Bb4/2v Ab4/4 F4/8 | D4/4. Bb3:047a/8 r/4 D4/4 F4/8 Ab4/4 F4/8
triangle: [F2/8! F2/4 r/4 C3/8 Eb3/4. A2/4 C3/8 |]x2 Bb2/8! Bb2/4 r/4 F3/8 Ab3/4. D3/4 F3/8 | Bb2/8! Bb2/4 D3/4 F3/8 Bb3/8! F3/8! D3/8! Bb2/4.!
noise: [k/4. r/4 h/8@0.4 t/4. s/4@0.6 h/8@0.3 |]x3 k/4. r/4 h/8@0.4 t/8 t/8 t/8 s/4.

section: turn
chords: Gm7 | Bbm6 | F6 | C7
duty pulse1: 0.25
duty pulse2: voice
pulse1: G4/8 Bb4/8 D5/8 C5/4 Bb4/8 D5/4. G5/4. | F5/4. Db5/4 Bb4/8 G4/4. r/4.
pulse1: A4/4 C5/8 D5/4 F5/8 A5/4. G5/4 F5/8 | E5/4. C5/4 Bb4/8 G4/4 E4/8 G4/4 Bb4/8
pulse2: D4/4. F4/4. Bb4/4. D5/4. | Db5/4. F4/4. Db4/4 Bb3/8 F3/4.
pulse2: C4/4. F4/4. A4/4. D4/4. | C4/4. E4/4. Bb3/4. G3/4.
triangle: G2/4. Bb2/4. D3/4. F3/4. | Bb2/4. Db3/4. F3/4. G3/4.
triangle: F3/4. D3/4. C3/4. A2/4. | C3/4 Bb2/8 G2/4 E2/8 C2/4. E2/4.
noise: c/4. t/4 h/8@0.35 k/4. s/4 h/8@0.4 | k/4. t/4 h/8@0.35 k/4. s/4 h/8@0.4
noise: k/4 h/8@0.4 s/4 h/8@0.4 k/4 h/8@0.4 s/4 o/8@0.5 | k/4 t/8 s/4 t/8 k/8 t/8 t/8 s/4 o/8@0.5
`;

export const thornwoodFour: Song = parseSong(source);
