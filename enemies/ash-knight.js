'use strict';

function createAshKnight({arena, player, walkable, onFightChange}) {
  const maxHealth = 100;
  const windup = .56;
  const lunge = .20;
  const recovery = .68;
  const reach = 2.15;
  const bodyRadius = .82;
  const knight = {x: 0, z: 0, y: 0, facing: 0};
  const image = new Image();
  image.src = new URL('./enemies/ash-knight.webp', document.baseURI).href;
  const ready = image.decode();
  let active, phase, elapsed, stride, health, vitality, lastSwing, playerHit, impact, strikeLanded;

  function reset(isActive) {
    Object.assign(knight, {x: arena.x + .26, z: arena.z - 3.45, facing: 0});
    active = isActive;
    phase = 'guard';
    elapsed = stride = lastSwing = 0;
    health = vitality = maxHealth;
    playerHit = strikeLanded = false;
    impact = null;
    onFightChange({phase, health, vitality, active});
  }

  function enter(next) {
    phase = next;
    elapsed = 0;
    onFightChange({phase, health, vitality, active});
  }

  function clearPath(x1, z1, x2, z2) {
    const steps = Math.ceil(Math.hypot(x2 - x1, z2 - z1) * 2);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!walkable(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t, .04)) return false;
    }
    return true;
  }

  function visibleFrom(x, z) {
    return walkable(x, z, 0) && clearPath(x, z, knight.x, knight.z);
  }

  function blocks(x, z) {
    return active && phase !== 'defeated' && phase !== 'lost' &&
      Math.hypot(x - knight.x, z - knight.z) < bodyRadius;
  }

  function playerAim() {
    const dx = knight.x - player.x;
    const dz = knight.z - player.z;
    if (active && phase !== 'defeated' && phase !== 'lost' &&
        Math.hypot(dx, dz) <= 2.9 && clearPath(player.x, player.z, knight.x, knight.z)) {
      return Math.atan2(dx, dz);
    }
    return player.facing;
  }

  function withinArc(facing, dx, dz, tolerance) {
    return Math.cos(Math.atan2(dx, dz) - facing) >= tolerance;
  }

  function advance(distance, facing) {
    const x = knight.x + Math.sin(facing) * distance;
    const z = knight.z + Math.cos(facing) * distance;
    if (Math.abs(x - arena.x) <= 8 && Math.abs(z - arena.z) <= 7 &&
        walkable(x, z, .6) && Math.hypot(player.x - x, player.z - z) >= bodyRadius) {
      knight.x = x;
      knight.z = z;
      stride += distance;
    }
  }

  function hit(target, color) {
    impact = {x: target.x, y: target.y + 1.12, z: target.z, color, time: 0};
  }

  function tick(dt, swingTime) {
    elapsed += dt;
    if (impact) {
      impact.time += dt;
      if (impact.time >= .32) impact = null;
    }
    if (!active || phase === 'defeated' || phase === 'lost') return;

    const dx = player.x - knight.x;
    const dz = player.z - knight.z;
    const distance = Math.hypot(dx, dz);
    const inArena = Math.abs(player.x - arena.x) <= 8 && Math.abs(player.z - arena.z) <= 7;
    const clear = distance < 3 && clearPath(knight.x, knight.z, player.x, player.z);

    if (swingTime === null || swingTime < lastSwing) playerHit = false;
    lastSwing = swingTime ?? 0;
    if (swingTime !== null && swingTime >= .24 && !playerHit) {
      playerHit = true;
      if (swingTime < .46 && distance <= 2.3 && player.y < 1.05 && clear &&
          withinArc(player.facing, -dx, -dz, .36)) {
        health = Math.max(0, health - 34);
        hit(knight, '#ffd88a');
        enter(health === 0 ? 'defeated' : 'hurt');
        return;
      }
    }

    switch (phase) {
      case 'hurt':
        if (elapsed >= .32) enter('recover');
        break;
      case 'windup':
        if (elapsed >= windup) {
          strikeLanded = false;
          enter('strike');
        }
        break;
      case 'strike':
        advance(dt * 2.45, knight.facing);
        if (!strikeLanded && elapsed >= .09) {
          strikeLanded = true;
          if (distance <= reach && player.y < .68 && clear && withinArc(knight.facing, dx, dz, .60)) {
            vitality = Math.max(0, vitality - 22);
            hit(player, '#ff926b');
            if (vitality === 0) {
              enter('lost');
              break;
            }
            onFightChange({phase, health, vitality, active});
          }
        }
        if (elapsed >= lunge) enter('recover');
        break;
      case 'recover':
        if (elapsed >= recovery) enter('guard');
        break;
      default:
        if (!inArena) {
          if (phase !== 'guard') enter('guard');
          break;
        }
        knight.facing = Math.atan2(dx, dz);
        if (distance <= 1.76 && clear) enter('windup');
        else if (distance > 1.76) {
          if (phase !== 'walk') enter('walk');
          advance(dt * 1.86, knight.facing);
        }
    }
  }

  function sample(cameraBearing) {
    if (!image.complete || !image.naturalWidth) return null;
    const angle = cameraBearing - knight.facing;
    const direction = ((Math.round(-angle / (Math.PI / 4)) % 8) + 8) % 8;
    const frames = ashKnightFrames[direction];
    const walking = phase === 'walk' && Math.floor(stride / .32) % 2 === 1;
    const attacking = phase === 'strike' || (phase === 'recover' && elapsed < .17);
    const [x, y, w, h, left] = frames[attacking ? 2 : Number(walking)];
    return {
      image, rect: [x, y, w, h], offset: [left, -h],
      pixelsPerUnit: frames[0][3] / 1.98,
      bob: phase === 'walk' ? Math.abs(Math.sin(stride / .32 * Math.PI)) * .032 : 0,
      tilt: phase === 'defeated' ? Math.min(1, elapsed / .48) * 1.49 :
        phase === 'windup' ? Math.sin(Math.min(1, elapsed / windup) * Math.PI / 2) * -.09 :
        phase === 'hurt' ? Math.sin(elapsed / .32 * Math.PI) * .18 : 0,
      flash: phase === 'hurt' && elapsed < .13,
      alert: phase === 'windup'
    };
  }

  reset(false);
  return {knight, ready, reset, tick, blocks, playerAim, visibleFrom, sample,
    get impact() { return impact; }};
}
