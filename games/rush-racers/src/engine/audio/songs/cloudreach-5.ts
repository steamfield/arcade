/**
 * "Barrel Roll", Cloudreach 5. E mixolydian in 4/4 at 180 BPM. The hook curls down
 * and back up (B5 G#5 A5), skips beat three, then dives (E5 D5 | F#5 D5 A4).
 * The bass pops up an octave in that gap. The second call lands on a bright C#7
 * that sends the tune climbing through the sharps to a refrain in E major.
 *
 * Intro (2) E7 D. The loop is 48 bars, 64 seconds.
 * A (8) E7 D A6 E E7 D A C#7
 * Climb (4) F#m7 G#m7 A B7
 * B (8) A B7 G#m7 C#m7 F#m7 B7 E7 E7
 * Break (4) E5 E5 D5 D5
 * B2 (8) A B7 G#m7 C#m7 F#m7 B7 C D
 * A2 (8) E7 D A6 E E7 D A B7
 * Turn (8) C D E7 E7 C D A B7
 *
 * A round lead rides a clipped second pulse and staggered kicks. The narrow lead
 * in the climb gives way to a bright sustained line over half-time drums. Pulse 2
 * takes the hook over toms in the break, harmonizes B2, then echoes A2.
 * The turnaround borrows C major and puts Updraft in the lead over the last
 * two bars (A4 D5 E5 A5, then B4 E5 F#5 B5, three eighths and a half note).
 */
import { parseSong, type Song } from '../notation.ts';

const source = `
name: cloudreach-5
title: Barrel Roll
tempo: 180
time: 4/4
key: E mixolydian
loop: A

voice pulse1: duty=0.5 level=0.49 attack=0.006 decay=0.11 sustain=0.68 release=0.065
voice pulse2: duty=0.125 level=0.31 attack=0.003 decay=0.075 sustain=0.39 release=0.046 detune=7 arp=2
voice triangle: level=0.67 attack=0.002 decay=0.06 sustain=0.93 release=0.025
voice noise: level=0.32 attack=0.001 decay=0.085 sustain=0 release=0.02

section: intro
chords: E7 | D
triangle: E2/8! E2/8 B2/8 D3/8 E3/4 E2/8 B2/8 | D3/4 A2/8 D3/8 F#3/8 E3/8 D3/8 B2/8
pulse1: B5/4 G#5/8 A5/8 r/8 E5/8 D5/4 | F#5/4. A5/8 D6/4@0.82 r/4
pulse2: G#4/4 r/8 B4/8 E4:047/4 r/4 | D4:047/4 r/4 F#4/8 A4/8 D5/8 A4/8
noise: c/4@0.7 s/8 k/8 k/4 s/8 k/8 | k/4 s/8 t/8 t/8 s/16@0.6 s/16@0.8 s/8 r/8

section: A
chords: E7 | D | A6 | E | E7 | D | A | C#7
triangle: E2/4 B2/8 E2/8 E3/8 r/8 D3/8 B2/8 | D2/4 A2/8 D3/8 r/8 D2/8 F#2/8 A2/8
triangle: A2/4 E3/8 A2/8 A3/8 r/8 F#3/8 E3/8 | E2/4 B2/8 E3/8 r/8 B2/8 A2/8 G#2/8
triangle: E2/4 B2/8 E2/8 E3/8 r/8 D3/8 B2/8 | D2/4 A2/8 D3/8 r/8 D2/8 F#2/8 A2/8
triangle: A2/4 E3/8 A2/8 A3/8 G#3/8 F#3/8 E3/8 | C#3/4 G#2/8 C#3/8 B2/8 G#2/8 C#3/8 F3/8
pulse1: B5/4 G#5/8 A5/8 r/8 E5/8 D5/4 | F#5/4. D5/8 A4/4 r/8 E5/8
pulse1: A5/4 F#5/8 G#5/8 r/8 C#5/8 B4/4 | E5/4. B4/8 E5/4 r/4
pulse1: B5/4 G#5/8 A5/8 r/8 E5/8 D5/4 | F#5/4. A5/8 D6/4@0.82 C#6/8 B5/8
pulse1: A5/8 E5/4 C#5/8 E5/4 F#5/8 A5/8 | G#5/4. F5/8 C#5/4 r/4
pulse2: r/8 E4/8 r/8 B4/8 G#4/4 r/8 B3/8 | D4/4 A3/8 D4/8 F#4/8 E4/8 D4/8 F#4/8
pulse2: r/8 A3/8 r/8 E4/8 C#4/4 r/8 F#4/8 | G#4/4 E4/8 B3/8 G#4/8 B4/8 E5/8 G#5/8
pulse2: r/8 E4/8 r/8 B4/8 G#4/4 r/8 B3/8 | D4/4 F#4/8 A4/8 D5/4 F#5/8 A4/8
pulse2: C#5/8 A4/4 E4/8 A4/4 C#5/4 | B4/4 G#4/8 F4/8 G#4/8 B4/8 C#5/8 G#4/8
noise: k/8 h/8@0.35 s/8 k/8 k/8 h/8@0.35 s/8 o/8@0.4 | k/8 h/8@0.35 s/8 k/8 h/8@0.35 k/8 s/8 h/8@0.3
noise: k/8 h/8@0.35 s/8 k/8 k/8 h/8@0.35 s/8 o/8@0.4 | k/4 s/8 k/8 h/8@0.35 t/8 s/8 s/8@0.55
noise: k/8 h/8@0.35 s/8 k/8 k/8 h/8@0.35 s/8 o/8@0.4 | k/8 h/8@0.35 s/8 k/8 h/8@0.35 k/8 s/8 h/8@0.3
noise: k/8 h/8@0.35 s/8 k/8 k/8 h/8@0.35 s/8 o/8@0.4 | k/4 s/8 k/8 t/8 t/8 s/16@0.6 s/16@0.8 s/8

section: climb
chords: F#m7 | G#m7 | A | B7
duty pulse1: 0.125
duty pulse2: 0.5
triangle: F#2/8! F#2/8 F#3/8 C#3/8 F#2/4 C#3/8 E3/8 | G#2/8! G#2/8 G#3/8 D#3/8 G#2/4 D#3/8 F#3/8
triangle: A2/8! A2/8 A3/8 E3/8 A2/4 E3/8 G#3/8 | B2/8! B2/8 F#3/8 B3/8 A3/8 F#3/8 D#3/8 B2/8
pulse1: C#5/8 E5/8 F#5/4 r/8 A5/8 F#5/4 | D#5/8 F#5/8 G#5/4 r/8 B5/8 G#5/4
pulse1: E5/8 F#5/8 A5/4 r/8 C#6/8@0.83 A5/4 | B5/4. A5/8 F#5/4 r/8 B4/8
pulse2: A4/4. F#3:037/8 A4/4 E4/4 | B4/4. G#3:037/8 B4/4 F#4/4
pulse2: C#5/4. A3:047/8 C#5/4 E4/4 | D#5/4 F#4/4 A4/8 B4/8 D#5/8 r/8
noise: [k/4 s/8 h/8@0.42 k/4 s/8 k/8 |]x3 k/8 k/8 s/8 k/8 s/8 t/8 s/8 o/8@0.45

section: B
chords: A | B7 | G#m7 | C#m7 | F#m7 | B7 | E7 | E7
duty pulse1: 0.25
triangle: A2/4 E3/8 A3/8 E3/4 C#3/4 | B2/4 F#3/8 B3/8 A3/4 F#3/4 | G#2/4 D#3/8 G#3/8 D#3/4 B2/4 | C#3/4 G#2/8 C#3/8 E3/4 G#3/4
triangle: F#2/4 C#3/8 F#3/8 E3/4 C#3/4 | B2/4 F#3/8 B3/8 A3/4 F#3/4 | E2/4 B2/8 E3/8 G#3/4 B2/4 | E2/8 E3/8 D3/8 B2/8 E2/4 D3/4
pulse1: C#5/4 E5/8 A5/8~ A5/2v | B5/4. A5/8 F#5/4 D#5/4 | B4/4 D#5/8 G#5/8~ G#5/2v | E5/2. r/4
pulse1: A5/4 F#5/8 E5/8 C#5/4 E5/8 F#5/8 | B5/4. A5/8 F#5/4 D#5/4 | E5/2.v r/8 B4/8 | D5/8 E5/4 G#5/8 B5/4 r/4
pulse2: A3/8 E4/8 A4/8 C#5/8 E5/8 C#5/8 A4/8 E4/8 | B3/8 F#4/8 B4/8 D#5/8 B4/8 A4/8 F#4/8 D#4/8
pulse2: G#3/8 D#4/8 G#4/8 B4/8 D#5/8 B4/8 G#4/8 D#4/8 | C#4/8 E4/8 G#4/8 B4/8 C#5/8 B4/8 G#4/8 E4/8
pulse2: A4/4 C#5/8 A4/8 F#4/4 C#4/4 | F#4/4 A4/8 D#5/8 B4/4 F#4/4 | G#4/8 B4/8 D5/8 B4/8 G#4/4 E4/4 | B3/4 D4/4 E4/8 G#4/8 B4/8 D5/8
noise: [k/4 h/8@0.35 k/8 s/4 h/8@0.3 o/8@0.41 |]x3 k/4 h/8@0.3 h/8@0.35 s/4 t/8 t/8
noise: [k/4 h/8@0.35 k/8 s/4 h/8@0.3 o/8@0.41 |]x3 k/8 k/8 t/8 t/8 s/8 s/8 t/8 r/8

section: break
chords: E5 | E5 | D5 | D5
duty pulse2: 0.25
triangle: E2/8! E2/4 B2/8 E3/4 E2/4 | E2/8! E2/4 B2/8 E3/8! E3/8 D3/8 B2/8
triangle: D2/8! D2/4 A2/8 D3/4 D2/4 | D2/8! D2/8 A2/8 D3/8 F#3/8 E3/8 D3/8 B2/8
pulse2: B4/4 G#4/8 A4/8 r/8 E4/8 D4/4 | E4/4. B3/8 r/2
pulse2: A4/4 F#4/8 G#4/8 r/8 D4/8 C#4/4 | D4/4. A3/8 D4/8 F#4/8 A4/8 B4/8
noise: [k/4 t/8@0.6 k/8 t/4 t/8@0.7 t/8@0.45 |]x3 k/4 t/8 k/8 s/16@0.6 s/16@0.75 s/8 s/8 c/8@0.7

section: B2
chords: A | B7 | G#m7 | C#m7 | F#m7 | B7 | C | D
duty pulse1: voice
triangle: A2/8! A2/8 E3/8 A3/8 C#3/4 E3/8 A3/8 | B2/8! B2/8 F#3/8 B3/8 A3/4 F#3/8 B2/8
triangle: G#2/8! G#2/8 D#3/8 G#3/8 B2/4 D#3/8 G#3/8 | C#3/8! C#3/8 G#2/8 C#3/8 E3/4 G#3/8 C#3/8
triangle: F#2/8! F#2/8 C#3/8 F#3/8 A2/4 C#3/8 E3/8 | B2/8! B2/8 F#3/8 B3/8 A3/4 F#3/8 D#3/8
triangle: C3/8! C3/8 G2/8 C3/8 E3/8 G3/8 E3/8 C3/8 | D3/8! D3/8 A2/8 D3/8 F#3/8 E3/8 D3/8 B2/8
pulse1: C#5/4 E5/8 A5/8~ A5/2v | B5/4. A5/8 F#5/4 D#5/4 | B4/4 D#5/8 G#5/8~ G#5/2v | E5/4. G#5/8 C#6/4@0.85 r/4
pulse1: A5/4 F#5/8 E5/8 C#5/4 E5/8 F#5/8 | B5/4. A5/8 F#5/4 D#5/4 | E5/4 G5/8 C6/8~ C6/2v@0.83 | D6/4.@0.82 A5/8 F#5/4 r/4
pulse2: A4/4 C#5/8 E5/8~ E5/2 | F#5/4. D#5/8 B4/4 A4/4 | G#4/4 B4/8 D#5/8~ D#5/2 | C#5/4. E5/8 G#5/4 E5/8 C#5/8
pulse2: C#5/4 A4/8 G#4/8 A4/4 C#5/4 | D#5/4. F#5/8 D#5/4 B4/4 | C5/4 E5/8 G5/8~ G5/2 | A5/4. F#5/8 D5/4 A4/8 F#4/8
noise: [k/8 h/8@0.35 s/8 h/8@0.35 k/8 k/8 s/8 o/8@0.45 |]x3 k/4 s/8 k/8 k/4 s/16 s/16@0.6 t/8
noise: [k/8 h/8@0.35 s/8 h/8@0.35 k/8 k/8 s/8 o/8@0.45 |]x3 k/4 s/8 k/8 t/8 t/8 s/8 s/8

section: A2
chords: E7 | D | A6 | E | E7 | D | A | B7
duty pulse2: voice
triangle: E2/8! E2/8 B2/8 E2/8 E3/4 D3/8 B2/8 | D2/8! D2/8 A2/8 D3/8 F#3/4 E3/8 D3/8
triangle: A2/8! A2/8 E3/8 A2/8 A3/4 F#3/8 E3/8 | E2/8! E2/8 B2/8 E3/8 G#3/4 F#3/8 E3/8
triangle: E2/8! E2/8 B2/8 E2/8 E3/4 D3/8 B2/8 | D2/8! D2/8 A2/8 D3/8 F#3/4 E3/8 D3/8
triangle: A2/8! A2/8 E3/8 A2/8 A3/8 G#3/8 F#3/8 E3/8 | B2/8! B2/8 F#3/8 B3/8 A3/8 F#3/8 D#3/8 B2/8
pulse1: B5/4 G#5/8 A5/8 r/8 E5/8 D5/4 | F#5/4. D5/8 A4/4 r/8 E5/8
pulse1: A5/4 F#5/8 G#5/8 r/8 C#5/8 B4/4 | E5/8 F#5/4 G#5/8 B5/4 r/4
pulse1: B5/4 G#5/8 A5/8 r/8 E5/8 D5/4 | F#5/4. A5/8 D6/4@0.82 C#6/8 B5/8
pulse1: A5/4 C#6/8 B5/8 A5/4 E5/4 | F#5/4. D#5/8 B4/4 r/4
echo pulse2: pulse1 delay=0.75 level=0.58
noise: [k/8 h/8@0.35 s/8 k/8 k/8 h/8@0.35 s/8 k/8 |]x3 k/4 s/8 k/8 k/8 t/8 s/8 t/8
noise: [k/8 h/8@0.35 s/8 k/8 k/8 h/8@0.35 s/8 k/8 |]x3 k/4 s/8 k/8 t/16 t/16 t/8 s/8 r/8

section: turn
chords: C | D | E7 | E7 | C | D | A | B7
duty pulse1: 0.25
duty pulse2: 0.5
triangle: C3/4 G2/8 C3/8 E3/4 C3/4 | D3/4 A2/8 D3/8 F#3/4 D3/4 | E2/4 B2/8 E3/8 D3/4 B2/4 | E2/4 B2/8 E3/8 G#3/8 F#3/8 E3/8 D3/8
triangle: C3/8! C3/8 G2/8 C3/8 E3/4 G3/4 | D3/8! D3/8 A2/8 D3/8 F#3/4 A3/4 | A2/4 E3/8 A2/8 A3/4 E3/4 | B2/4 F#3/8 B2/8 B3/8 A3/8 F#3/8 D#3/8
pulse1: G5/4 E5/8 F#5/8 r/8 C5/8 B4/4 | A5/4 F#5/8 G#5/8 r/8 D5/8 C#5/4
pulse1: B5/2.v r/4 | r/2 B5/8 A5/8 G#5/8 E5/8
pulse1: G5/4 E5/8 C5/8 r/2 | F#5/4 D5/8 A4/8 r/2
pulse1: A4/8 D5/8 E5/8 A5/2 r/8 | B4/8 E5/8 F#5/8 B5/2 A5/8
pulse2: E4/4 C4/4 G4/4 E4/4 | F#4/4 D4/4 A4/4 F#4/4
pulse2: E4/8 G#4/8 B4/8 D5/8 E5/4 G#4/8 B4/8 | D5/8 B4/8 G#4/8 E4/8 B4/4 G#4/4
pulse2: r/2 G4/4 E4/8 C4/8 | r/2 F#4/4 D4/8 A3/8
pulse2: C#4/4. A3:047/8 E4/8 C#4/8 A3:047/8 E4/8 | D#4/4. B3:047/8 F#4/8 D#4/8 B3:047/8 F#4/8
noise: [k/4 h/8@0.36 k/8 s/4 h/8@0.33 o/8@0.42 |]x3 k/4 t/8 t/8 k/4 s/8 s/8
noise: [k/4 s/8 k/8 t/4 t/8 t/8@0.55 |]x2 k/8 k/8 s/8 h/8@0.3 k/4 s/8 o/8@0.47 | k/8 h/8@0.35 s/8 k/8 s/8 t/16 t/16 s/8 r/8
`;

export const cloudreachFive: Song = parseSong(source);
