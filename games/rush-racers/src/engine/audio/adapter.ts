/**
 * Turns the game's drained events into sound: an effect per event that concerns the local racer
 * (the slot this screen follows), and the music each screen wants (title theme, race theme from GO with
 * a tempo lift on the final stretch, a win or lose jingle into the results
 * loop). Enemies are heard when they are within about a screen of the local racer: a shark's
 * wind-up and an eel's warning, a bonk and a defeat; an enemy getting the local racer always is.
 * The sky set pieces sound too: the local racer's flaps, bounces and rings, a storm zone's warning
 * when the zone is near the camera, and its strike from a little farther (one strike per drain, so
 * zones striking together don't stack). Item fires sound by kind and in the world's flavour; the
 * local racer's own movement sounds by medium (`move-cues.ts`). Every sound that actually starts is announced once as `audio.played`,
 * on the game's tick, so tests can hear the game. Nothing plays or is announced
 * while the AudioContext is not running (before the first gesture).
 */
import type { EventSink, Rng, Stamped } from '@arcade/core';
import { courseOf } from '../../logic/courses/index.ts';
import { RING } from '../../logic/powerups/tuning.ts';
import { ENEMY_KINDS, type EnemyKind, type HitCause, type RacerId, type World } from '../../logic/types.ts';
import { localOf } from '../local-racer.ts';
import type { RuntimeEvent } from '../runtime.ts';
import { createAttackSfx, HEARING_PX } from './attack-sfx.ts';
import { type EffectKey, playEffect } from './effects.ts';
import type { AudioPort } from './index.ts';
import { isItemSfx, itemSfxKey } from './item-sfx.ts';
import { createMoveCues } from './move-cues.ts';
import { createMusicCues } from './music-cues.ts';
import type { Sequencer } from './sequencer.ts';
import { setPieceCue } from './setpiece-cues.ts';
import type { SfxKey } from './sfx.ts';
import { type SongName, songs } from './songs/index.ts';
import type { Synth } from './synth.ts';
import { flavourFor, NEUTRAL_FLAVOUR, type WorldFlavour } from './world-flavour.ts';

/** What the adapter drives. */
export interface AdapterOptions {
  synth: Synth;
  sequencer: Sequencer;
  /** The gain stage effects play into. */
  sfxBus: AudioNode;
  /** The runtime's log, where `audio.played` goes. */
  events: EventSink<RuntimeEvent>;
  /** Cosmetic randomness for effect pitch; never shared with gameplay. */
  rng: Rng;
  /**
   * Receives effects that WebAudio refused to schedule: once per failed play, since each
   * effect is a one-off (unlike songs, which the sequencer stops after one report).
   */
  onError(error: unknown): void;
  /** Whether racer `id` is near enough the local racer to hear what it does; every racer is when omitted. */
  audibleFromLocal?(id: RacerId): boolean;
  /** Whether enemy `index` (in `world.enemies`) is near enough the local racer to hear; every enemy is when omitted. */
  enemyAudible?(index: number): boolean;
  /** Whether storm zone `zone` (in `level.lightning`) is within `reachPx` across of the local racer; every zone is when omitted. */
  stormAudible?(zone: number, reachPx: number): boolean;
  /** The slot the screen follows, whose own moments sound; 'player' when omitted. */
  localRacer?(): RacerId;
  /** The track the current race plays from the course's set. Read once when each race starts. */
  raceSong(): SongName;
  /**
   * The world being raced, or null off the race screen. Read once a drain for the local racer's
   * movement sounds and once a fire for the world's flavour; without it neither plays.
   */
  raceWorld?(): World | null;
}

/** Random pitch spread for effects: ±5%. */
const PITCH_SPREAD = 0.05;
/** Musical cues that must stay in tune with each other, so they skip the random pitch. */
const STEADY: ReadonlySet<EffectKey> = new Set<SfxKey>([
  'countdown',
  'go',
  'menu.confirm',
  'powerup.gain',
  'shield.pop',
  'squid.lock',
  'squid.dodge',
]);

/** A storm zone's warning is heard within about a screen, like a rival's attack. */
const STORM_WARN_REACH_PX = HEARING_PX;
/** A strike's thunder carries twice as far as its warning. */
const STORM_STRIKE_REACH_PX = 2 * HEARING_PX;

/** The sound each of the local racer's own sky moments makes. */
const OWN_SKY_SFX = { 'racer.flapped': 'flap', 'racer.bounced': 'bounce', 'ring.passed': 'ring' } as const;

/** The warning each enemy kind sounds when it telegraphs; a crab gives none. */
const TELL_SFX: Record<EnemyKind, SfxKey | null> = { shark: 'shark.windup', eel: 'eel.warn', crab: null };

/** Whether enemy `index` in `world` is within `HEARING_PX` of the local racer, like a racer's attack. */
export function enemyWithinHearing(world: World, index: number): boolean {
  const enemy = world.enemies[index];
  if (!enemy) return false;
  const local = localOf(world);
  const dx = enemy.at.x - (local.body.x + local.body.w / 2);
  const dy = enemy.at.y - (local.body.y + local.body.h / 2);
  return Math.hypot(dx, dy) <= HEARING_PX;
}

function isEnemy(cause: HitCause): cause is EnemyKind {
  return (ENEMY_KINDS as readonly HitCause[]).includes(cause);
}

/** The flavour item fires take in `world`'s world, the neutral one off the race screen. */
function flavourOf(world: World | null): WorldFlavour {
  return world ? flavourFor(courseOf(world)) : NEUTRAL_FLAVOUR;
}

// Choose five steps from the track's own scale, then land on the octave.
// Minor melodies skip the second and sixth. In harmonic minor avoid the leading tone too.
function pickupPitches(track: SongName | null): number[] {
  const key = songs[track ?? 'race'].key;
  if (!key) return [1];
  const { tonic, scale, mode } = key;
  const minor = scale[2] === (tonic + 3) % 12;
  const degrees = minor ? [0, 2, 3, 4, mode === 'harmonic-minor' ? 5 : 6] : [0, 1, 2, 4, 5];
  // Both chimes are written in G. Move them onto the track’s tonic.
  const notes = degrees.map((index) => ((scale[index] ?? tonic) - tonic + 12) % 12);
  return [...notes, 12].map((step) => 2 ** ((tonic - 7 + step) / 12));
}

/** Builds the event-to-sound half of the `AudioPort`, and the sound test's auditions. */
export function createAdapter(options: AdapterOptions): Pick<AudioPort, 'onEvents' | 'onRaceProgress' | 'audition'> {
  const { synth, sequencer, events } = options;
  const running = () => synth.context.state === 'running';
  /**
   * The local racer's last announced place. Null until the race's first announcement, which only
   * replaces the grid order at GO, so it sets the baseline silently instead of sounding a drop.
   */
  let place: number | null = null;
  /** Whether a strike has sounded in the drain being heard, so zones striking together sound once. */
  let strikeHeard = false;

  const local = options.localRacer ?? (() => 'player');
  const attacks = createAttackSfx(options.audibleFromLocal, local);
  const moves = createMoveCues(local);
  const raceWorld = options.raceWorld ?? (() => null);
  const enemyAudible = options.enemyAudible ?? (() => true);
  const stormAudible = options.stormAudible ?? (() => true);
  const announce = (key: string, kind: 'sfx' | 'song') => events.emit({ type: 'audio.played', key, kind });
  const music = createMusicCues({ sequencer, running, announce, localRacer: local, raceSong: options.raceSong });

  let previousPearl = -Infinity;
  let pearl = 0;
  let pitches = pickupPitches(null);
  let previousRing = -Infinity;
  let ringNote = 0;
  const sfx = (key: EffectKey, transpose?: number) => {
    if (!running()) return;
    const pitch = transpose ?? (STEADY.has(key) ? 1 : 1 + (options.rng.next() * 2 - 1) * PITCH_SPREAD);
    const flavour = isItemSfx(key) ? flavourOf(raceWorld()) : NEUTRAL_FLAVOUR;
    try {
      playEffect(synth, options.sfxBus, key, synth.context.currentTime, { pitch, flavour });
    } catch (error) {
      options.onError(new Error(`Sound effect "${key}" could not be scheduled`, { cause: error }));
      return;
    }
    announce(key, 'sfx');
  };

  const hearLocalMotion = () => {
    const world = raceWorld();
    const cue = world && moves.forWorld(world);
    if (cue) sfx(cue);
  };

  const onEvent = (event: RuntimeEvent, tick: number) => {
    music.onEvent(event);
    switch (event.type) {
      case 'scene.started':
        if (event.scene === 'race') place = null;
        return;
      case 'race.countdown':
        return sfx('countdown');
      case 'race.started':
        previousPearl = -Infinity;
        pitches = pickupPitches(music.raceTrack);
        previousRing = -Infinity;
        return sfx('go');
      case 'racer.kicked':
        if (event.id === local()) sfx('kick');
        return;
      case 'racer.flapped':
      case 'racer.bounced':
        if (event.id === local()) sfx(OWN_SKY_SFX[event.type]);
        return;
      case 'ring.passed':
        if (event.id !== local()) return;
        ringNote = tick - previousRing <= RING.boostTicks ? Math.min(ringNote + 1, 4) : 0;
        previousRing = tick;
        return sfx('ring', pitches[ringNote] ?? 1);
      case 'lightning.warned':
        if (stormAudible(event.zone, STORM_WARN_REACH_PX)) sfx('lightning.warn');
        return;
      case 'lightning.struck':
        if (strikeHeard || !stormAudible(event.zone, STORM_STRIKE_REACH_PX)) return;
        strikeHeard = true;
        return sfx('lightning.strike');
      case 'pearl.collected':
      case 'loosePearl.collected':
        // A cluster of loose pearls is one pluck. A pause over 0.6 seconds ends the phrase.
        if (event.id !== local() || tick - previousPearl < 3) return;
        pearl = tick - previousPearl <= 36 ? Math.min(pearl + 1, pitches.length - 1) : 0;
        previousPearl = tick;
        return sfx('pearl', pitches[pearl] ?? 1);
      case 'pearls.dropped':
        if (event.id === local()) sfx('pearl.drop');
        return;
      case 'powerup.gained':
        if (event.id === local()) sfx('powerup.gain');
        return;
      case 'item.selected':
        if (event.id === local()) sfx('item.select');
        return;
      case 'powerup.lost':
        if (event.id === local() && event.cause === 'hit') sfx('powerup.lost');
        return;
      case 'shield.popped':
        if (event.id === local()) sfx('shield.pop');
        return;
      case 'item.used':
        if (event.id === local()) sfx(itemSfxKey(event.kind));
        return;
      case 'racer.bumped':
        if (event.a === local() || event.b === local()) sfx('bump');
        return;
      // Shared by every medium that takes racers out of play (Cloudreach's pits, Farside's black holes).
      case 'racer.fell':
        if (event.id === local()) sfx('fall');
        return;
      case 'racer.respawned':
        if (event.id === local()) sfx('respawn');
        return;
      case 'player.place':
        if (event.id !== local()) return;
        if (place !== null && event.place !== place) sfx(event.place < place ? 'place.up' : 'place.down');
        place = event.place;
        return;
      case 'racer.finished':
        if (event.id !== local()) return;
        return sfx('finish');
      case 'coral.broken':
        return sfx('coral');
      case 'enemy.telegraphed': {
        const tell = TELL_SFX[event.kind];
        if (tell && enemyAudible(event.index)) sfx(tell);
        return;
      }
      case 'enemy.bonked':
        // The bonk that beats an enemy sounds as its defeat instead.
        if (event.hpLeft > 0 && enemyAudible(event.index)) sfx('enemy.bonk');
        return;
      case 'enemy.defeated':
        if (enemyAudible(event.index)) sfx('enemy.defeat');
        return;
      case 'racer.hit':
        if (event.id === local() && isEnemy(event.cause)) sfx('enemy.bite');
        return;
      case 'menu.selected':
        return sfx('menu.confirm');
      case 'howToPlay.page':
        return sfx('menu.move');
      default: {
        const cue = attacks.forEvent(event, tick) ?? moves.forEvent(event) ?? setPieceCue(event, raceWorld(), local());
        if (cue) sfx(cue);
      }
    }
  };

  return {
    onEvents(drained: readonly Stamped<RuntimeEvent>[]) {
      strikeHeard = false;
      for (const [index, event] of drained.entries()) {
        // sufferHit emits shield.popped immediately after the hit it absorbed.
        if (event.type === 'racer.hit') {
          const next = drained[index + 1];
          if (next?.type === 'shield.popped' && next.tick === event.tick && next.id === event.id) continue;
        }
        onEvent(event, event.tick);
      }
      hearLocalMotion();
      music.sync();
    },
    onRaceProgress: music.onRaceProgress,
    audition: music.audition,
  };
}
