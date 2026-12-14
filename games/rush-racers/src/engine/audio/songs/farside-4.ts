/**
 * Photon Dash, Farside 4. C minor, 4/4, 180 BPM. Two bright pings, then a dive and a
 * syncopated climb out of it. The hook is G5 G5 Eb5 (rest) Bb4 C5 | D5 F5 D5 Bb4.
 *
 * Intro (2)    Abmaj7 | G7
 * A (8)        Cm7 | Bb | Abmaj7 | G7 | Cm7 | Bb | F7 | G7
 * B (8)        Ab | Bb | Gm | Cm | Ab | Bb | D7 | G7
 * A' (8)       Cm7 | Bb | Abmaj7 | G7 | Cm7 | Eb | F7 | Bb
 * Relay (8)    Eb | Eb | F | F | Gm | Gm | Ab | G7
 * Coast (4)    Cm7 | Cm7 | F7 | G7
 * Summit (8)   Ab6 | Bb6 | Gm | Cm | Fm | Eb | D7 | G7
 * Turn (4)     Cm7 | Bb | Ab | G7
 *
 * The loop starts at A and lasts 64 seconds. Pulse 1 opens at 25% duty. In B it rounds
 * out to sing Far Light's falling third and rising step in the foreground (Eb5 C5 D5,
 * dotted half, quarter, whole), then takes it up a fourth with a shorter final note in Summit. It thins to
 * 12.5% to trade calls with pulse 2 in Relay and sits out Coast.
 * Pulse 2 echoes the two pings, runs below the long notes in B, then answers the hook
 * with chord stabs in A'. It takes the dive down an octave in Coast. The triangle kicks
 * into a skipping octave riff, walks up through B, pedals on C in Coast and runs eighths
 * into the final dominant. Noise plays a backbeat, opens the hats in A', drops to half
 * time for Relay, then rolls up under the last descent.
 */
import { parseSong, type Song } from '../notation.ts';

const source = `
name: farside-4
title: Photon Dash
tempo: 180
time: 4/4
key: C minor
loop: A

voice pulse1: duty=0.25 level=0.48 attack=0.003 decay=0.08 sustain=0.69 release=0.045
voice pulse2: duty=0.125 level=0.3 attack=0.004 decay=0.085 sustain=0.43 release=0.04 detune=-7 arp=2
voice triangle: level=0.66 attack=0.002 decay=0.06 sustain=0.94 release=0.023
voice noise: level=0.32 attack=0.001 decay=0.065 sustain=0 release=0.02

section: intro
chords: Abmaj7 | G7
pulse1: G5/8 G5/8@0.82 Eb5/4 r/8 C5/8 Eb5/4 | D5/4 B4/8 D5/8 F5/4 r/4
echo pulse2: pulse1 delay=0.75 level=0.6
triangle: Ab2/4 Ab2/8 Eb3/8 Ab2/2 | G2/4 G2/8 D3/8 G3/8! G2/8 D3/8 B2/8
noise: c/4@0.7 r/4 k/8 h/8@0.35 s/4 | k/4 s/8@0.65 t/8@0.65 k/8 s/16@0.55 s/16@0.75 s/8 o/8@0.55

section: A
chords: Cm7 | Bb | Abmaj7 | G7 | Cm7 | Bb | F7 | G7
pulse1: G5/8 G5/8@0.82 Eb5/4 r/8 Bb4/8 C5/4 | D5/4 F5/8 D5/4. Bb4/8 r/8
pulse1: Eb5/8 Eb5/8@0.82 C5/4 r/8 Ab4/8 C5/4 | D5/4 F5/8 D5/4 B4/8 r/8 D5/8
pulse1: G5/8 G5/8@0.82 Eb5/4 r/8 Bb4/8 C5/4 | D5/4 F5/8 Bb5/4. Ab5/8 G5/8
pulse1: A5/4 F5/4 Eb5/8 C5/4 C5/8@0.65 | B4/8 D5/8 G5/2v r/4
echo pulse2: pulse1 delay=0.75 level=0.62
triangle: C2/16! C2/8. G2/8 C3/8 r/8 C2/8 G2/8 Bb2/8 | Bb1/16! Bb1/8. F2/8 Bb2/8 r/8 Bb1/8 F2/8 G2/8
triangle: Ab1/16! Ab1/8. Eb2/8 Ab2/8 r/8 Ab1/8 Eb2/8 F2/8 | G1/16! G1/8. D2/8 G2/8 B2/8 G2/8 F2/8 D2/8
triangle: C2/16! C2/8. G2/8 C3/8 r/8 C2/8 G2/8 Bb2/8 | Bb1/16! Bb1/8. F2/8 Bb2/8 r/8 Bb1/8 C2/8 D2/8
triangle: F2/16! F2/8. C3/8 F3/8 r/8 F2/8 Eb2/8 F2/8 | G2/16! G2/8. D3/8 G3/8 G2/4 G2/8 Bb2/8
noise: [k/8 h/8@0.32 s/8@0.83 h/8@0.25 h/8@0.43 k/8 s/8@0.86 h/8@0.3 |]x3 k/8 h/8@0.32 s/8@0.83 o/8@0.36 k/8 t/8@0.75 s/8 t/8@0.72
noise: [k/8 h/8@0.32 s/8@0.83 h/8@0.25 h/8@0.43 k/8 s/8@0.86 h/8@0.3 |]x3 k/8 h/8@0.3 s/8 o/8@0.4 k/4 t/16@0.5 t/16@0.67 s/8

section: B
chords: Ab | Bb | Gm | Cm | Ab | Bb | D7 | G7
duty pulse1: 0.5
duty pulse2: 0.25
pulse1: Eb5/2.v C5/4 | D5/1v | Bb4/4 D5/4 G5/4. F5/8 | Eb5/2v r/4 C5/8 Bb4/8
pulse1: C5/4. Eb5/8 Ab5/2v | F5/2v D5/4 Bb4/4 | A4/8 D5/8 F#5/4 A5/4. F#5/8 | G5/2v r/2
pulse2: C4/4@0.75 Eb4/8 F4/8 Ab4/4 Eb4/4 | D4/8 F4/8 Bb4/4 F4/8 D4/8 C4/8 Bb3/8
pulse2: G3/4 Bb3/4 D4/4 G4/4 | C4/4 G4/8 Eb4/8 C4/8 D4/8 Eb4/8 G4/8
pulse2: Ab4/4 Eb4/8 C4/8 Ab3/4 C4/4 | D4/4 F4/8 D4/8 Bb3/4 F3/4
pulse2: F#3/4 A3/4 C4/4 D4/4 | B3/4 D4/4 F4/8 G4/8 B4/8 D5/8
triangle: Ab1/4 Eb2/8 Ab2/8 Ab1/4 C2/8 Ab1/8 | Bb1/4 F2/8 Bb2/8 Bb1/4 C2/8 Bb1/8
triangle: G1/4 D2/8 G2/8 G1/4 Bb1/4 | C2/4 G2/8 C3/8 C2/4 Bb1/4
triangle: Ab1/4 Eb2/8 Ab2/8 Ab1/4 C2/8 Ab1/8 | Bb1/4 F2/8 Bb2/8 Bb1/4 C2/4
triangle: D2/4 A2/8 D3/8 F#2/4 D2/4 | G2/4 F2/4 D2/4 B1/4
noise: c/4@0.64 h/8@0.35 k/8 s/4@0.85 h/8@0.35 k/8 | [k/4 h/8@0.35 k/8 s/4@0.85 h/8@0.35 k/8 |]x2 k/4 h/8@0.35 k/8 s/4@0.85 t/8@0.55 t/8@0.75
noise: [k/4 h/8@0.35 k/8 s/4@0.85 h/8@0.35 k/8 |]x3 k/4 k/8 h/8@0.33 s/8@0.85 s/16@0.45 s/16@0.75 s/8 o/8@0.45

section: A'
chords: Cm7 | Bb | Abmaj7 | G7 | Cm7 | Eb | F7 | Bb
duty pulse1: voice
duty pulse2: voice
pulse1: G5/8 G5/8@0.82 Eb5/4 r/8 Bb4/8 C5/4 | D5/4 F5/8 D5/4. Bb4/8 r/8
pulse1: Eb5/8 Eb5/8@0.82 C5/4 r/8 Eb5/8 Ab5/4 | G5/4 F5/8 D5/4 B4/8 D5/8 F5/8
pulse1: G5/8 G5/8@0.82 Eb5/4 r/8 Bb4/8 C5/4 | Eb5/8 F5/8 G5/8 Bb5/4. G5/4
pulse1: A5/4 C5/8 Eb5/8 F5/4 A5/4 | Bb5/2v r/4 F5/8 D5/8
pulse2: r/4 C4:037a/8 r/8 G4/4 Eb4/4 | r/4 Bb3:047/8 r/8 F4/8 D4/8 Bb3/4
pulse2: r/4 Ab3:047b/8 r/8 Eb4/4 C4/4 | B3/4 D4/4 F4/8 G4/8 D4/4
pulse2: r/4 C4:037a/8 r/8 G4/4 Eb4/4 | G3/4 Bb3/4 Eb4/8 G4/4 Bb4/8
pulse2: A4/4 F4/4 C4/4 Eb4/4 | D4/4 F4/4 Bb4:047/8 r/8 F4/4
triangle: [C2/16! C2/8. C3/8 G2/8]x2 | [Bb1/16! Bb1/8. Bb2/8 F2/8]x2
triangle: [Ab1/16! Ab1/8. Ab2/8 Eb2/8]x2 | G1/16! G1/8. G2/8 D2/8 G2/8 B2/8 G2/8 D2/8
triangle: [C2/16! C2/8. C3/8 G2/8]x2 | [Eb2/16! Eb2/8. Eb3/8 Bb2/8]x2
triangle: [F2/16! F2/8. F3/8 C3/8]x2 | Bb1/16! Bb1/8. Bb2/8 F2/8 D2/8 Bb1/8 C2/8 D2/8
noise: [k/8 o/8@0.34 s/8@0.86 h/8@0.33]x2 | [[k/8 h/8@0.33 s/8@0.86 o/8@0.36]x2 |]x2 k/8 o/8@0.36 s/8@0.86 h/8@0.35 k/8 k/8 s/8 o/8@0.46
noise: [[k/8 h/8@0.33 s/8@0.86 o/8@0.36]x2 |]x3 k/8 o/8@0.36 s/8 k/8 t/8@0.65 t/16@0.65 t/16@0.75 s/4

section: Relay
chords: Eb | Eb | F | F | Gm | Gm | Ab | G7
duty pulse1: 0.125
duty pulse2: 0.5
pulse1: Eb5/4. G5/8 Bb5/4 G5/8>-4 r/8 | r/1 | F5/4. A5/8 G5/4 F5/8>-2 r/8 | r/1
pulse1: D5/4. F5/8 G5/4 Bb5/8 r/8 | r/1 | Ab5/4. Eb5/8 C5/4 Eb5/4 | D5/4 B4/8 D5/8 G5/4>-12 r/4
pulse2: Bb3/2 r/2 | G4/4. Bb4/8 Eb5/4 Bb4/8 r/8 | C4/2 r/2 | A4/4. C5/8 A4/4 F4/8 r/8
pulse2: Bb3/2 r/2 | G4/8 Bb4/8 D5/8 G5/4 F5/8 D5/4 | C5/4. Ab4/8 Eb4/4 C4/4 | B3/4 D4/4 F4/4 r/4
triangle: [Eb2/4. Bb2/8 Eb3/4 Bb2/4 |]x2 [F2/4. C3/8 F3/4 C3/4 |]x2
triangle: [G2/4. D3/8 G3/4 D3/4 |]x2 Ab2/4 Eb3/8 Ab2/8 C3/4 Ab2/4 | G2/4 D3/8 B2/8 G2/4 G1/4
noise: [k/4 r/8 k/8 s/4 o/4@0.32 |]x3 k/4 r/8 k/8 s/4 t/8@0.7 t/8@0.5
noise: [k/4 h/8@0.25 k/8 s/4 o/4@0.4 |]x3 k/4 t/8@0.7 t/8@0.7 s/4 r/4

section: Coast
chords: Cm7 | Cm7 | F7 | G7
pulse2: G4/8 G4/8@0.75 Eb4/4 r/8 Bb3/8 C4/4 | r/4 G4/8@0.52 G4/8@0.41 Eb4/2@0.5
pulse2: A4/8 A4/8@0.75 F4/4 r/8 C4/8 Eb4/4 | D4/4 F4/8 D4/8 B3/4 G3/4
triangle: [C2/16! C2/8. r/4 C2/4 G2/4 |]x2 F2/16! F2/8. C2/4 F2/8 C3/8 F2/4 | G2/4 D3/4 G2/8! G2/8 Bb2/8 G2/8
noise: [k/4 r/2 h/4@0.35 |]x2 k/4 h/4@0.4 k/4 o/4@0.35 | k/4 t/8@0.65 t/8@0.7 s/8@0.6 s/8@0.7 s/8@0.8 s/8

section: Summit
chords: Ab6 | Bb6 | Gm | Cm | Fm | Eb | D7 | G7
duty pulse1: 0.5
duty pulse2: 0.25
pulse1: Ab5/2.v F5/4 | G5/2v F5/4 D5/4 | Bb4/4 D5/4 G5/4 Bb5/4 | C6/2.v r/4
pulse1: Ab5/4. F5/8 C5/4 Eb5/4 | G5/4. Eb5/8 Bb4/4 D5/4 | F#5/8 A5/8 F#5/4 D5/4 C5/4 | B4/2v r/4 D5/4
pulse2: C4/8 Eb4/8 Ab4/8 C5/8 Ab4/4 Eb4/4 | D4/8 F4/8 Bb4/8 D5/8 Bb4/4 F4/4
pulse2: D4/4 G4/8 Bb4/8 D5/4 G4/4 | Eb4/4 G4/8 C5/8 G4/8 Eb4/8 C4/4
pulse2: C4/4 Ab3/4 F3/8 Ab3/8 C4/4 | Bb3/4 G3/4 Eb3/8 G3/8 Bb3/4
pulse2: A3/8 C4/8 D4/4 F#4/4 A3/4 | G3/4 D4/8 G4/8 B4/4 G4/4
triangle: [Ab1/8 Ab2/8 Eb2/8 Ab2/8]x2 | [Bb1/8 Bb2/8 F2/8 Bb2/8]x2 | [G1/8 G2/8 D2/8 G2/8]x2 | C2/8 C3/8 G2/8 C3/8 C2/8 G2/8 Bb2/8 C3/8
triangle: [F2/8 F3/8 C3/8 F3/8]x2 | [Eb2/8 Eb3/8 Bb2/8 Eb3/8]x2 | D2/8 D3/8 A2/8 D3/8 D2/8 F#2/8 A2/8 C3/8 | G2/4 F2/4 D2/4 B1/4
noise: c/4@0.72 s/8 h/8@0.3 k/8 h/8@0.3 s/8 o/8@0.33 | [k/8 h/8@0.3 s/8 h/8@0.3 k/8 k/8@0.6 s/8 o/8@0.33 |]x2 k/4 s/8 h/8@0.3 k/4 s/16@0.55 s/16@0.75 s/8
noise: [k/8 h/8@0.3 s/8 h/8@0.3 k/8 k/8@0.6 s/8 o/8@0.33 |]x3 k/4 k/4 s/8 s/8 t/8@0.8 t/8@0.65

section: Turn
chords: Cm7 | Bb | Ab | G7
duty pulse1: voice
duty pulse2: voice
pulse1: G5/8 G5/8@0.82 Eb5/4 r/8 Bb4/8 C5/4 | F5/8 F5/8@0.82 D5/4 r/8 Bb4/8 D5/4
pulse1: Eb5/4 C5/8 Ab4/8 C5/4 Eb5/4 | D5/4 B4/8 D5/8 F5/4 r/4
pulse2: Eb4/4 r/4 C4:037a/8 r/8 G3/4 | D4/4 r/4 Bb3:047/8 r/8 F3/4
pulse2: C4/4 Ab3/4 C4/4 Ab3/4 | B3/4 D4/4 G4/4 r/4
triangle: C2/16! C2/8. G2/8 C3/8 r/8 C2/8 G2/8 Bb2/8 | Bb1/16! Bb1/8. F2/8 Bb2/8 r/8 Bb1/8 F2/8 G2/8
triangle: Ab1/8 Ab2/8 Eb2/8 Ab2/8 C3/8 Ab2/8 Eb2/8 Ab1/8 | G1/8 D2/8 G2/8 B2/8 D3/8 G2/8 F2/8 D2/8
noise: [k/8 h/8@0.3 s/8 h/8@0.32 h/8@0.45 k/8 s/8 h/8@0.32 |]x2 k/4 s/8@0.6 s/8@0.65 k/4 s/8@0.8 s/8@0.85 | k/8 s/8@0.5 s/8@0.55 s/8@0.65 s/16@0.7 s/16@0.8 s/8 r/4
`;

export const farsideFour: Song = parseSong(source);
