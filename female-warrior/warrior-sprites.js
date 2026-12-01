'use strict';

const WarriorSprites = (() => {
  const qualities = {ultra: 512, high: 256, low: 128};
  const frameCounts = {
    idle: 16, walk: 16, run: 16, jump: 20, 'combat-idle': 16,
    'combo-01': 36, 'combo-02': 40, 'combo-03': 48, 'draw-sword': 12,
    'sheath-sword': 12, block: 12, damage: 12, dodge: 16, death: 24
  };
  const combos = ['combo-01', 'combo-02', 'combo-03'];
  const looping = new Set(['idle', 'walk', 'run', 'combat-idle']);
  const names = {'combat-idle': 'Guàrdia', 'combo-01': 'Combo ràpid',
    'combo-02': 'Combo pesant', 'combo-03': 'Combo acrobàtic'};
  const normalize = degrees => ((degrees % 360) + 360) % 360;

  function chooseDirection(angle, previous) {
    if (previous !== null && Math.abs(normalize(angle - previous * 22.5 + 180) - 180) <= 13) {
      return previous;
    }
    return Math.round(normalize(angle) / 22.5) % 16;
  }

  function compile(layout, character, animations) {
    if (!Array.isArray(character.pivot) || character.pivot.length !== 2 ||
      character.pivot.some(value => !Number.isFinite(value) || value <= 0 || value >= 512) ||
      !Number.isFinite(character.pixelsPerUnit) || character.pixelsPerUnit <= 0 ||
      layout.directions?.length !== 16 || layout.directions.some((angle, index) => angle !== index * 22.5)) {
      throw new Error('Invalid character pivot, scale, or directions');
    }
    const clips = {};
    for (const [id, count] of Object.entries(frameCounts)) {
      const clip = animations[id];
      if (!Array.isArray(clip?.durationsMs) || clip.durationsMs.length !== count ||
        clip.durationsMs.some(time => !Number.isFinite(time) || time <= 0)) {
        throw new Error(`Invalid frame timing: ${id}`);
      }
      let duration = 0;
      const ends = clip.durationsMs.map(time => duration += time);
      clips[id] = {...clip, loop: looping.has(id), ends, duration};
    }
    for (const id of combos) {
      const {chainWindowMs, duration} = clips[id];
      if (!Array.isArray(chainWindowMs) || chainWindowMs.length !== 2 ||
          !chainWindowMs.every(Number.isFinite) || chainWindowMs[0] < 0 ||
          chainWindowMs[0] >= chainWindowMs[1] || chainWindowMs[1] > duration) {
        throw new Error(`Invalid chain window: ${id}`);
      }
    }
    const {airborne} = clips.jump;
    if (!Array.isArray(airborne) || airborne.length !== 2 || !airborne.every(Number.isInteger) ||
        airborne[0] <= 0 || airborne[0] > airborne[1] || airborne[1] >= frameCounts.jump - 1) {
      throw new Error('Invalid airborne frame range');
    }
    for (const [quality, canvasSize] of Object.entries(qualities)) {
      const qualityLayout = layout.qualities?.[quality];
      if (qualityLayout?.canvasSize !== canvasSize) throw new Error(`Missing quality: ${quality}`);
      for (const [id, count] of Object.entries(frameCounts)) {
        const directions = qualityLayout.animations?.[id];
        if (directions?.length !== 16) throw new Error(`Missing directions: ${quality}/${id}`);
        for (const frames of directions) {
          if (frames.length !== count || frames.some((frame, index) =>
            frame?.frame !== index + 1 || !/^[a-z0-9-]+\.png$/.test(frame.atlas) ||
            frame.rect?.length !== 4 || frame.offset?.length !== 2 ||
            ![...frame.rect, ...frame.offset].every(Number.isInteger) ||
            frame.rect.some(value => value < 0) || frame.offset.some(value => value < 0) ||
            frame.rect[2] <= 0 || frame.rect[3] <= 0 ||
            frame.rect[0] + frame.rect[2] > 4096 || frame.rect[1] + frame.rect[3] > 4096 ||
            frame.offset[0] + frame.rect[2] > canvasSize || frame.offset[1] + frame.rect[3] > canvasSize)) {
            throw new Error(`Invalid atlas layout: ${quality}/${id}`);
          }
        }
      }
    }
    return {layout, character, clips};
  }

  async function load(root) {
    const read = async file => {
      const response = await fetch(new URL(`metadata/${file}.json`, root));
      if (!response.ok) throw new Error(`Missing warrior metadata: ${file}`);
      return response.json();
    };
    const character = await read('character');
    const [layout, animations] = await Promise.all([read('atlas-layout'), read('animations')]);
    return new Player(root, compile(layout, character, animations));
  }

  async function loadPreview(root, action) {
    const version = action === 'run' || action === 'jump' ? '?v=2' : '';
    const response = await fetch(new URL(`${action}.json${version}`, root));
    if (!response.ok) throw new Error(`Missing Iria frames: ${action}`);
    const {durationsMs, views, height = 1.74, airborneFrames} = await response.json();
    const image = new Image();
    image.src = new URL(`${action}.webp${version}`, root).href;
    await image.decode();
    let duration = 0;
    const ends = durationsMs.map(time => duration += time);
    // Anatomical right angles run in the opposite direction to the game camera.
    const distance = (angle, view) => Math.abs(normalize(angle - view.angle + 180) - 180);
    let direction;
    return {
      duration,
      airborneDuration: ends[(airborneFrames ?? durationsMs.length - 1) - 1],
      sample(cameraAngle, timeMs) {
        const angle = normalize(-cameraAngle);
        const nearest = views.reduce((best, view) =>
          distance(angle, view) < distance(angle, best) ? view : best);
        if (!direction || distance(angle, direction) > distance(angle, nearest) + 5) {
          direction = nearest;
        }
        const time = looping.has(action) ? timeMs % duration : timeMs;
        const index = time >= duration ? ends.length - 1 : ends.findIndex(end => time < end);
        const frame = direction.frames[index];
        return {
          image, rect: frame.rect, offset: frame.offset,
          pixelsPerUnit: direction.height / height,
          action, angle: direction.angle
        };
      },
      reset() { direction = undefined; }
    };
  }

  class Player {
    constructor(root, {layout, character, clips}) {
      this.root = root;
      this.layout = layout;
      this.character = character;
      this.clips = clips;
      this.pages = new Map();
      this.quality = 'high';
      this.reset();
    }

    reset() {
      this.action = 'idle';
      this.elapsed = 0;
      this.direction = null;
      this.readyDirection = null;
      this.currentPage = null;
      this.queued = null;
      this.guard = 0;
      this.landing = false;
      this.preparing = false;
    }

    setQuality(quality) {
      if (!Object.hasOwn(qualities, quality) || quality === this.quality) return;
      this.quality = quality;
      for (const page of this.pages.values()) {
        if (!page.ready) page.image.removeAttribute('src');
      }
      this.pages.clear();
      this.readyDirection = this.currentPage = null;
    }

    get attacking() {
      return combos.includes(this.action);
    }

    get attackTime() {
      return this.attacking ? this.elapsed / 1000 : 0;
    }

    start(action) {
      if (action === this.action) return;
      this.action = action;
      this.elapsed = 0;
      this.readyDirection = null;
    }

    prepareJump() {
      if (this.attacking || this.action === 'jump') return;
      this.start('jump');
      this.preparing = true;
      this.landing = false;
    }

    get takeoffReady() {
      return this.preparing && this.elapsed >= this.clips.jump.ends[this.clips.jump.airborne[0] - 1];
    }

    attack(combo) {
      if (this.action === 'jump' || !combos.includes(combo)) return;
      if (!this.attacking) {
        this.start(combo);
        return;
      }
      const [from, to] = this.clips[this.action].chainWindowMs;
      if (this.elapsed >= from && this.elapsed <= to) this.queued = combo;
    }

    tick(dt, state, jumpProgress) {
      const step = dt * 1000;
      this.jumpProgress = jumpProgress;
      if (this.attacking) {
        this.elapsed += step;
        this.guard = 1500;
        const remaining = this.elapsed - this.clips[this.action].duration;
        if (remaining < 0) return;
        if (this.queued) {
          this.action = this.queued;
          this.queued = null;
          this.elapsed = remaining;
          this.readyDirection = null;
          return;
        }
      }
      this.guard = Math.max(0, this.guard - step);
      if (state === 'jump') {
        this.preparing = this.landing = false;
        this.start('jump');
      } else if (this.preparing) {
        this.elapsed += step;
        return;
      } else if (this.action === 'jump') {
        const clip = this.clips.jump;
        if (!this.landing) this.elapsed = clip.ends[clip.airborne[1]];
        this.landing = true;
        if (this.elapsed + step < clip.duration) {
          this.elapsed += step;
          return;
        }
      }
      const next = state === 'idle' && this.guard > 0 ? 'combat-idle' : state;
      this.start(next);
      this.elapsed += step;
    }

    frameIndex() {
      const clip = this.clips[this.action];
      if (this.action === 'jump' && !this.landing && !this.preparing) {
        const [start, end] = clip.airborne;
        // The airborne section follows physics, even when collision changes flight time.
        const first = clip.ends[start - 1];
        const last = clip.ends[end];
        const position = first + Math.min(.99999, Math.max(0, this.jumpProgress)) * (last - first);
        return clip.ends.findIndex(time => time > position);
      }
      const time = clip.loop ? this.elapsed % clip.duration : this.elapsed;
      const index = clip.ends.findIndex(end => end > time);
      const frame = index < 0 ? clip.ends.length - 1 : index;
      return this.preparing ? Math.min(frame, clip.airborne[0] - 1) : frame;
    }

    page(name, prefetch = false) {
      if (this.pages.has(name)) {
        const page = this.pages.get(name);
        if (!prefetch) {
          this.pages.delete(name);
          this.pages.set(name, page);
        }
        return page.ready ? page.image : null;
      }
      // Bound the number of pending requests as well as decoded atlas pages.
      if (this.pages.size >= 6) {
        if (prefetch) return null;
        this.evictOldest();
      }
      const image = new Image();
      const page = {image, ready: false};
      this.pages.set(name, page);
      image.onload = () => {
        if (this.pages.get(name) !== page) return;
        page.ready = true;
        const pixelBudget = this.quality === 'ultra' ? 32 * 1024 ** 2 : 16 * 1024 ** 2;
        const decoded = () => [...this.pages.values()].reduce((pixels, entry) =>
          pixels + (entry.ready ? entry.image.naturalWidth * entry.image.naturalHeight : 0), 0);
        while (this.pages.size > 1 && decoded() > pixelBudget) {
          if (!this.evictOldest(this.currentPage, name)) this.evictOldest(this.currentPage);
        }
      };
      // Keep failed pages bounded in the cache so a bad URL is not hit every frame.
      image.src = new URL(`atlases/${name}`, this.root);
      return null;
    }

    evictOldest(...except) {
      for (const [name, page] of this.pages) {
        if (except.includes(name)) continue;
        this.pages.delete(name);
        if (!page.ready) page.image.removeAttribute('src');
        return true;
      }
      return false;
    }

    sample(cameraAngle) {
      this.direction = chooseDirection(cameraAngle, this.direction);
      const frames = this.layout.qualities[this.quality].animations[this.action];
      const index = this.frameIndex();
      let direction = this.direction;
      let frame = frames[direction][index];
      this.currentPage = frame.atlas;
      let image = this.page(frame.atlas);
      if (image) this.readyDirection = direction;
      else if (this.readyDirection !== null && this.readyDirection !== direction) {
        direction = this.readyDirection;
        frame = frames[direction][index];
        image = this.page(frame.atlas);
      }
      for (const neighbor of [(this.direction + 15) % 16, (this.direction + 1) % 16]) {
        this.page(frames[neighbor][index].atlas, true);
      }
      if (!image) return null;
      const [x, y, width, height] = frame.rect;
      if (x + width > image.naturalWidth || y + height > image.naturalHeight) return null;
      const ratio = qualities[this.quality] / 512;
      const [left, top] = frame.offset;
      const [pivotX, pivotY] = this.character.pivot;
      return {
        image, rect: frame.rect, offset: [left - pivotX * ratio, top - pivotY * ratio],
        pixelsPerUnit: this.character.pixelsPerUnit * ratio,
        angle: direction * 22.5, action: this.action
      };
    }
  }

  return {load, loadPreview, names};
})();
