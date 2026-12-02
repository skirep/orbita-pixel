'use strict';

const Bruna = (() => {
  const directions = 8;
  const raster = {width:512,height:512,foot:445,pixelsPerUnit:202};
  const landingDuration = .24;
  const flightFrames = 42;
  const frameCounts = {idle:32,walk:40,run:48,jump:56,'combo-01':48,'combo-02':56,'combo-03':64};
  const combos = {
    'combo-01': {poses:['attack','arc'],swingDuration:.36},
    'combo-02': {poses:['heavy','attack'],swingDuration:.48},
    'combo-03': {poses:['arc','attack','heavy'],swingDuration:.37}
  };
  const periods = {idle:2.4,walk:.82,run:.44,jump:.73+landingDuration};
  const chestPositions = {idle:.29,walk:.30,step:.30,run:.30,dash:.30,jump:.31,land:.39,attack:.37,heavy:.38,arc:.39};
  const poses = new Map();
  const tau = Math.PI*2;
  const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
  const pulse = (x,radius) => Math.max(0,1-Math.abs(x)/radius)**2;
  let articulation;
  let action = 'combo-01';
  let elapsed = null;

  function load() {
    for (const [name,views] of Object.entries(brunaLayout)) {
      if (poses.has(name)) continue;
      const image = new Image();
      const atlas = {views,source:null};
      poses.set(name,atlas);
      image.onload = () => {
        atlas.source = image;
        const clean = document.createElement('canvas');
        clean.width = image.naturalWidth;
        clean.height = image.naturalHeight;
        const ctx = clean.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(image,0,0);
        try {
          const pixels = ctx.getImageData(0,0,clean.width,clean.height);
          for (let i=3;i<pixels.data.length;i+=4) {
            pixels.data[i] = (pixels.data[i]-112)*255/113;
          }
          ctx.putImageData(pixels,0,0);
          atlas.source = clean;
          if(name==='idle') articulation=BrunaMotion.rig(clean,views);
        } catch (error) {
          if (error.name !== 'SecurityError') throw error;
        }
      };
      image.onerror = () => poses.delete(name);
      image.src = './characters/bruna-' + name + '.png?v=2';
    }
  }

  function ready() {
    return Object.keys(brunaLayout).every(name => poses.get(name)?.source);
  }

  function attack(combo) {
    if (elapsed !== null || !Object.hasOwn(combos,combo)) return;
    action = combo;
    elapsed = 0;
  }

  function reset() {
    elapsed = null;
  }

  function tick(dt) {
    if (elapsed === null) return;
    const combo = combos[action];
    elapsed += dt;
    if (elapsed >= combo.swingDuration * combo.poses.length) reset();
  }

  function clock() {
    if (elapsed === null) return 0;
    const combo = combos[action];
    return (elapsed % combo.swingDuration) / combo.swingDuration * .57;
  }

  function frameFor(player) {
    if (player.state === 'attack' && elapsed !== null) {
      const combo = combos[action];
      return {clip:action,frame:Math.min(frameCounts[action]-1,
        Math.floor(elapsed / (combo.swingDuration * combo.poses.length) * frameCounts[action]))};
    }
    if (player.y === 0 && player.landingClock > 0) {
      const progress = 1 - player.landingClock/landingDuration;
      return {clip:'jump',frame:flightFrames + clamp(Math.floor(progress*(frameCounts.jump-flightFrames)),0,frameCounts.jump-flightFrames-1)};
    }
    const clip = player.state === 'attack' ? 'idle' : player.state;
    if (clip === 'jump') return {clip,frame:clamp(Math.floor(player.jumpClock/.73*flightFrames),0,flightFrames-1)};
    const time = clip === 'idle' ? player.clock : player.strideClock;
    return {clip,frame:Math.floor(time/periods[clip]*frameCounts[clip])%frameCounts[clip]};
  }

  function buildMotion(clip) {
    const combo = combos[clip];
    const count = frameCounts[clip];
    const seconds = combo ? combo.poses.length*combo.swingDuration : periods[clip];
    const running = clip === 'run';
    const gait = clip === 'walk' || running;
    const looping = clip === 'idle' || gait;
    const strength = running ? 1 : .55;

    function targets(t) {
      let pose = clip, compression = 0, sway = 0, pitch = 0, rise = 0, lunge = 0, drive = 0, breath = 0;
      if (combo) {
        const step = t*combo.poses.length;
        const phase = step%1;
        const effort = Math.sin(Math.PI*phase);
        const heavy = clip === 'combo-02';
        pose = phase < .22 || phase > .90 ? 'idle' : combo.poses[Math.floor(step)];
        compression = (heavy ? 12 : 7)*effort;
        pitch = (heavy ? 15 : 10)*Math.sin(tau*(phase-.11))*effort;
        lunge = 14*pulse(phase-.48,.41);
        rise = clip === 'combo-03' ? 15*pulse(phase-.53,.40) : 0;
        drive = -26*pulse(phase-.37,.19) + 32*pulse(phase-.61,.20);
      } else if (gait) {
        const step = t*2;
        const phase = step%1;
        const stride = Math.sin(Math.PI*phase);
        pose = phase < .11 || phase > .91 ? 'idle' :
          step < 1 ? clip : running ? 'dash' : 'step';
        compression = strength*(3+6*pulse(phase-.14,.22));
        rise = running ? 8*stride**2 : 0;
        sway = (running ? 9 : 6)*Math.sin(t*tau);
        pitch = (running ? 12 : 4)*(0.55+.45*stride);
        drive = strength*(-26*pulse(phase-.10,.20) + 18*pulse(phase-.47,.27));
      } else if (clip === 'jump') {
        const airFraction = flightFrames/count;
        const air = t/airFraction;
        const landing = (t-airFraction)/(1-airFraction);
        if (t < airFraction) {
          pose = air < .11 ? 'idle' : 'jump';
          compression = 13*pulse(air-.065,.12);
          pitch = 8*Math.sin(Math.PI*air);
          drive = -28*pulse(air-.20,.23)+18*pulse(air-.83,.26);
        } else {
          pose = landing < .69 ? 'land' : 'idle';
          compression = 16*pulse(landing-.25,.68);
          pitch = 13*pulse(landing-.28,.65);
          drive = -31*pulse(landing-.15,.37)+17*pulse(landing-.65,.32);
        }
      } else {
        breath = 3.2*(.5-.5*Math.cos(t*tau));
        sway = 1.8*Math.sin(t*tau);
        drive = 1.6*breath;
      }
      return {pose,compression,sway,pitch,rise,lunge,drive,breath};
    }

    // Damped secondary motion driven by steps and impacts.
    let chest = 0, velocity = 0, side = 0, sideVelocity = 0;
    const integrate = (target,dt) => {
      velocity += (220*(target.drive*.25-chest)-17*velocity)*dt;
      chest += velocity*dt;
      sideVelocity += (180*(target.sway*.22-side)-19*sideVelocity)*dt;
      side += sideVelocity*dt;
    };
    const stepsPerFrame = Math.max(4,Math.ceil(seconds/count*240));
    const dt = seconds/count/stepsPerFrame;
    const frames = [];
    const passes = looping ? 3 : 1;
    for (let pass=0;pass<passes;pass++) {
      for (let i=0;i<count;i++) {
        const state = targets(i/count);
        if (pass===passes-1) frames.push({...state,chest,side});
        for (let j=0;j<stepsPerFrame;j++) integrate(targets((i+j/stepsPerFrame)/count),dt);
      }
    }
    return frames;
  }

  const motion = Object.fromEntries(Object.keys(frameCounts).map(clip => [clip,buildMotion(clip)]));

  function draw(ctx,clip,frame,angle,x,y,scale) {
    const state = motion[clip]?.[frame];
    if (!state) return false;
    if(articulation && (clip==='run' || Object.hasOwn(combos,clip))) {
      return BrunaMotion.draw(ctx,articulation,clip,frame/frameCounts[clip],angle,x,y,scale,state);
    }
    const pose = poses.get(state.pose);
    const atlas = pose?.source ? pose : poses.get('idle');
    if (!atlas?.source) return false;
    const direction = ((Math.round(angle/360*directions)%directions)+directions)%directions;
    const [sx,sy,sourceWidth,sourceHeight,left,top,width,height] = atlas.views[direction];
    const facing = Math.sin(direction*tau/directions);
    const frontal = Math.cos(direction*tau/directions);
    const chestY = atlas === pose ? chestPositions[state.pose] : chestPositions.idle;
    const spring = state.chest*(.80+.20*Math.abs(frontal));
    const bend = t => {
      const aboveFeet = 1-t;
      const lower = Math.max(0,(t-.46)/.54);
      const rib = Math.exp(-(((t-chestY)/.105)**2));
      const shoulder = Math.exp(-(((t-.22)/.23)**2));
      const dx = state.sway*aboveFeet*frontal + state.pitch*facing*aboveFeet**1.25 +
        state.side*rib*frontal + state.lunge*facing*aboveFeet;
      const dy = state.compression*(1-lower**1.6) - state.breath*shoulder + spring*rib;
      const widen = 1 + (.014*state.breath+.002*Math.abs(spring))*rib;
      return [dx,dy,widen];
    };
    const bands = Math.ceil(sourceHeight/14);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (let band=0;band<bands;band++) {
      const row0 = Math.floor(band*sourceHeight/bands);
      const row1 = Math.floor((band+1)*sourceHeight/bands);
      const t0 = row0/sourceHeight, t1 = row1/sourceHeight;
      const [dx,dy,widen] = bend(t0);
      const [endDx,endDy,endWiden] = bend(t1);
      const shift = (dx+endDx)/2, horizontal = (widen+endWiden)/2;
      const x0 = Math.round(x+(left*horizontal+shift)*scale);
      const x1 = Math.round(x+((left+width)*horizontal+shift)*scale);
      const y0 = Math.round(y+(top+height*t0+dy-state.rise)*scale);
      const y1 = Math.round(y+(top+height*t1+endDy-state.rise)*scale);
      if (y1>y0 && x1>x0) ctx.drawImage(atlas.source,sx,sy+row0,sourceWidth,row1-row0,x0,y0,x1-x0,y1-y0);
    }
    ctx.restore();
    return true;
  }

  function drawGame(ctx,clip,frame,angle,x,y,scale) {
    const direction = ((Math.round(angle/360*directions)%directions)+directions)%directions;
    BrunaBaked.setView(direction);
    if (!BrunaBaked.hasClip(clip)) return draw(ctx,clip,frame,angle,x,y,scale);
    if (BrunaBaked.draw(ctx,clip,frame,direction,x,y,scale)) return true;

    // Keep an unanimated, correctly oriented pose visible while the sheet loads.
    // Never fall back to procedural motion for the two baked clips.
    const atlas = poses.get('idle');
    if (!atlas?.source) return false;
    const [sx,sy,sw,sh,left,top,w,h] = atlas.views[direction];
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(atlas.source,sx,sy,sw,sh,Math.round(x+left*scale),
      Math.round(y+top*scale),Math.round(w*scale),Math.round(h*scale));
    return true;
  }

  return {directions,raster,landingDuration,frameCounts,load,ready,attack,reset,tick,clock,frameFor,draw,drawGame,
    get attacking() {return elapsed !== null;}};
})();
