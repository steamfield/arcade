/**
 * A pool of small flying shapes for one board: confetti in the game colours and dust puffs. Every
 * particle is an image made once; a launch reuses a finished one, and when all are in flight the
 * launch is dropped, which caps the count. Motion is visual only, advanced by wall time.
 */
import { createRng } from '@arcade/core';
import type Phaser from 'phaser';
import type { Colour } from '../../logic/types.ts';
import { confettiKeysFor, DUST_KEY } from './textures.ts';

const MAX_PARTICLES = 150;
const PARTICLE_MS = 700;
/** Gravity in cells per second squared. */
const GRAVITY = 30;
const DUST_PER_PUFF = 4;
/** Dust lives this share of a confetti piece's life. */
const DUST_LIFE = 0.4;

interface Particle {
  image: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  spin: number;
  age: number;
  life: number;
}

/** Confetti and dust over one board. */
export class ParticlePool {
  private readonly rng = createRng(0x85ebca6b);
  private readonly particles: Particle[] = [];
  private cell = 0;

  /** Makes the particle images inside `layer`, so they move with it; positions are in its space. */
  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Container) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const image = scene.add.image(0, 0, '__DEFAULT').setVisible(false);
      layer.add(image);
      this.particles.push({ image, vx: 0, vy: 0, spin: 0, age: 0, life: 0 });
    }
  }

  /** Sets the board's cell size, which scales speeds and gravity. */
  setCell(cell: number): void {
    this.cell = cell;
  }

  /** Throws `count` confetti shapes in one colour up and out from a point, at `speed` cells per second. */
  confetti(x: number, y: number, colour: Colour, count: number, speed: number): void {
    const keys = confettiKeysFor(colour);
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (this.rng.next() - 0.5) * Math.PI * 1.2;
      const v = speed * (0.6 + this.rng.next() * 0.6);
      const key = keys[this.rng.int(0, keys.length - 1)] as string;
      this.launch(key, x, y, Math.cos(angle) * v, Math.sin(angle) * v, 1);
    }
  }

  /** A small puff of dust kicked out to both sides of a point. */
  dust(x: number, y: number): void {
    for (let i = 0; i < DUST_PER_PUFF; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.launch(DUST_KEY, x, y, side * (2 + this.rng.next() * 3), -1 - this.rng.next() * 2, DUST_LIFE);
    }
  }

  /** Moves every particle in flight on by real time, fading it out at the end of its life. */
  update(deltaMs: number): void {
    const dt = deltaMs / 1000;
    const gravity = GRAVITY * this.cell;
    for (const particle of this.particles) {
      if (particle.age >= particle.life) continue;
      particle.age += deltaMs;
      particle.vy += gravity * dt;
      const { image } = particle;
      image.setPosition(image.x + particle.vx * dt, image.y + particle.vy * dt);
      image.setRotation(image.rotation + particle.spin * dt);
      const left = 1 - particle.age / particle.life;
      image.setAlpha(Math.min(1, left * 3));
      if (left <= 0) image.setVisible(false);
    }
  }

  /** Ends every particle in flight and hides it. */
  reset(): void {
    for (const particle of this.particles) {
      particle.age = particle.life;
      particle.image.setVisible(false);
    }
  }

  /** Removes every particle image. */
  destroy(): void {
    for (const particle of this.particles) particle.image.destroy();
  }

  /** A particle that has finished its flight, or undefined when all are in flight. An index loop, so a launch allocates nothing. */
  private freeParticle(): Particle | undefined {
    for (let i = 0; i < this.particles.length; i++) {
      const particle = this.particles[i];
      if (particle && particle.age >= particle.life) return particle;
    }
    return undefined;
  }

  /** Starts a free particle with a velocity in cells per second. */
  private launch(key: string, x: number, y: number, vx: number, vy: number, lifeShare: number): void {
    const particle = this.freeParticle();
    if (!particle) return;
    particle.vx = vx * this.cell;
    particle.vy = vy * this.cell;
    particle.spin = (this.rng.next() - 0.5) * 12;
    particle.age = 0;
    particle.life = PARTICLE_MS * lifeShare * (0.7 + this.rng.next() * 0.6);
    particle.image
      .setTexture(key)
      .setPosition(x, y)
      .setRotation(this.rng.next() * Math.PI)
      .setAlpha(1)
      .setVisible(true);
  }
}
