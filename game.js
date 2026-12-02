'use strict';

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const turn = angle => (angle % TAU + TAU) % TAU;
const approach = (value, goal, response, dt) => goal + (value - goal) * Math.exp(-response * dt);
const canvas = document.querySelector('#scene');
const ctx = canvas.getContext('2d', {alpha: false});
const telemetry = document.querySelector('#telemetry');
const frameCounts = {idle: 6, walk: 12, run: 14, jump: 12, attack: 14};
const names = {idle: 'Repòs', walk: 'Caminar', run: 'Córrer', jump: 'Saltar', attack: 'Espasa'};
const spriteWidth = 264;
const attackWidth = 480;
const spriteHeight = 384;
const spriteScale = 144;
const spriteFoot = 322;
const orcSpriteScale = 132;
const orcSpriteFoot = 382;
const orcSpriteHeight = 432;
const attackDuration = .57;
const iriaLandingDuration = .19;
const actors = {explorador: 'Dàmar', exploradora: 'Iria', selena: 'Selena', bruna: 'Bruna'};
const actorFrameCounts = actor => actor==='selena' ? selenaFrames : frameCounts;
const spriteSize = (action,actor) => actor==='selena' ? selenaRaster.width : action==='attack' ? attackWidth : spriteWidth;
const spriteCanvasHeight = actor => actor==='selena' ? selenaRaster.height : spriteHeight;
const pitch = 0.22;
const sinPitch = Math.sin(pitch);
const cosPitch = Math.cos(pitch);
const sprites = new Map();


let width, height;
function resize() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  const scale = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
addEventListener('resize', resize);
resize();

const faces = [
  {indices: [0, 3, 2, 1], light: .69},
  {indices: [4, 5, 6, 7], light: 1.04},
  {indices: [0, 1, 5, 4], light: .60},
  {indices: [3, 7, 6, 2], light: 1.24},
  {indices: [0, 4, 7, 3], light: .79},
  {indices: [1, 2, 6, 5], light: .92}
];

const meshSurfaces=new Map();
function model(actor, action, frame) {
  const boxes=[];
  function box(x, y, z, w, h, d, color, transform = ([px, py, pz]) => [px, py, pz]) {
    boxes.push({color, surfaces:faces, points: [
      [-1,-1,-1], [1,-1,-1], [1,1,-1], [-1,1,-1],
      [-1,-1,1], [1,-1,1], [1,1,1], [-1,1,1]
    ].map(([dx, dy, dz]) => transform([x + dx*w/2, y + dy*h/2, z + dz*d/2]))});
  }
  function basis(origin, axis) {
    const up = axis.map(value => value / Math.hypot(...axis));
    const anchor = Math.abs(up[2]) > .94 ? [0,1,0] : [0,0,1];
    const rawRight = [up[1]*anchor[2]-up[2]*anchor[1],-up[0]*anchor[2],up[0]*anchor[1]];
    const right = rawRight.map(value => value/Math.hypot(...rawRight));
    const forward = [right[1]*up[2]-right[2]*up[1],right[2]*up[0]-right[0]*up[2],
      right[0]*up[1]-right[1]*up[0]];
    return point => origin.map((value,index) => value + point[0]*right[index] +
      point[1]*up[index] + point[2]*forward[index]);
  }
  function segment(start, end, w, d, color, decorate) {
    const axis = start.map((value,index)=>value-end[index]);
    const length = Math.hypot(...axis);
    const transform = basis(start,axis);
    shaped([[-length-.025,w*.28,d*.28],[-length*.90,w*.37,d*.37],
      [-length*.51,w*.48,d*.48],[-length*.17,w*.49,d*.49],
      [.025,w*.32,d*.33]],color,transform,undefined,10);
    decorate?.(length, transform);
  }
  function shaped(rings,color,transform,topCurve=()=>0,sides=16) {
    const points = rings.flatMap(([y,rx,rz,z=0,contour=0], ring) => Array.from({length:sides},(_,i)=>{
      const a = i*TAU/sides;
      const front=Math.max(0,Math.sin(a));
      const cup=Math.exp(-((Math.abs(Math.cos(a))-.45)**2)/.076);
      return transform([Math.cos(a)*rx,y+topCurve(a,ring,rings.length),
        z+Math.sin(a)*rz+front*contour*(.30+.70*cup)]);
    }));
    const light=points.map((point,i)=>{
      const ring=Math.floor(i/sides), column=i%sides;
      const before=points[ring*sides+(column+sides-1)%sides];
      const after=points[ring*sides+(column+1)%sides];
      const lower=points[Math.max(0,ring-1)*sides+column];
      const upper=points[Math.min(rings.length-1,ring+1)*sides+column];
      const [x,y,z]=upper.map((value,j)=>value-lower[j]);
      const [u,v,w]=after.map((value,j)=>value-before[j]);
      const nx=y*w-z*v, ny=z*u-x*w, nz=x*v-y*u;
      const length=Math.hypot(nx,ny,nz)||1;
      return .77+.38*Math.max(0,(-nx*.43+ny*.79+nz*.43)/length)+.19*Math.max(0,(-nz*.86+ny*.43)/length);
    });
    const topologyKey=rings.length*100+sides;
    if(!meshSurfaces.has(topologyKey)) {
      const surfaces=[];
      for(let ring=0;ring<rings.length-1;ring++){
        for(let i=0;i<sides;i++){
          const a=ring*sides+i,b=ring*sides+(i+1)%sides;
          surfaces.push({indices:[b,a,a+sides,b+sides]});
        }
      }
      meshSurfaces.set(topologyKey,surfaces);
    }
    boxes.push({color,points,surfaces:meshSurfaces.get(topologyKey),vertexLight:light});
  }
  function strip(points,width,color,transform) {
    for (let i=1;i<points.length;i++) {
      const first=transform(points[i-1]), last=transform(points[i]);
      const axis=last.map((value,j)=>value-first[j]);
      const length=Math.hypot(...axis);
      if(length<.0001) continue;
      box(0,length/2,0,width,length+.003,width*.66,color,basis(first,axis));
    }
  }
  function sculpt(x,y,z,rx,ry,rz,color,transform) {
    const rings=Array.from({length:7},(_,i)=>{
      const a=-Math.PI/2+.01+i*(Math.PI-.02)/6;
      return [ry*Math.sin(a),rx*Math.cos(a),rz*Math.cos(a)];
    });
    shaped(rings,color,([px,py,pz])=>transform([px+x,py+y,pz+z]),undefined,12);
  }
  if (Object.hasOwn(orcTypes,actor)) {
    sculptOrc(actor,action,frame,{box,segment,shaped,strip,sculpt});
    return boxes;
  }
  const duelist=actor==='exploradora';
  const phase=frame*TAU/frameCounts[action];
  const gait=action==='run' ? 1 : action==='walk' ? .56 : 0;
  const jump=action==='jump' ? Math.sin(Math.PI*frame/(frameCounts.jump-1)) : 0;
  const t=action==='attack' ? frame/(frameCounts.attack-1) : 0;
  const reach=Math.sin(t*Math.PI)**1.4;
  const slash=Math.sin(t*TAU);
  const height=(duelist ? .92 : .90)+gait*.04*Math.abs(Math.sin(phase))-.10*reach+.007*Math.cos(phase);
  const twist=Math.sin(phase)*gait*.11+slash*.46;
  const body=([x,y,z])=>[x*Math.cos(twist)+z*Math.sin(twist),height+y,
    z*Math.cos(twist)-x*Math.sin(twist)+y*gait*.1];
  const clothColor=duelist ? 0x88334e : 0x234a64;
  const dark=duelist ? 0x42273c : 0x253343;
  const metal=duelist ? 0xc89655 : 0xb7bbb4;
  const gold=0xc6a06a, skin=duelist ? 0xc88b70 : 0x86563d;
  const hair=duelist ? 0x332333 : 0xbbbab1;
  const chest=duelist ? .215 : .266;
  for(const side of [-1,1]){
    const beat=side*Math.sin(phase), swing=Math.max(0,side*Math.cos(phase));
    const x=side*(duelist ? .106 : .13);
    const ankle=[x+side*reach*.083,.089+gait*swing*.21+jump*(side===1?.26:.15),
      gait*beat*.44+side*.19*reach+jump*side*.17];
    const knee=[x+side*.019,(height+ankle[1])*.5,ankle[2]*.49+.081+swing*gait*.12+jump*.13];
    segment([x,height+.03,-.01],knee,duelist?.184:.222,.209,dark);
    segment(knee,ankle,.159,.178,duelist?0x4e3034:0x435262,(length,local)=>{
      sculpt(0,-length*.24,.078,.073,.112,.027,duelist?0x664149:metal,local);
      for(const fraction of [.45,.74]) box(0,-length*fraction,.009,.152,.025,.146,0x6a5246,local);
    });
    const boot=([u,v,w])=>[ankle[0]+u,ankle[1]+v-w*gait*.22*side*Math.cos(phase),ankle[2]+w];
    shaped([[-.077,.072,.149,.04],[-.059,.088,.173,.046],[-.01,.086,.164,.049],
      [.044,.078,.126,.027],[.09,.071,.074]],0x493a36,boot);
    strip([[-.072,-.033,.135],[0,-.038,.211],[.072,-.033,.135]],.013,metal,boot);
  }
  shaped([[-.076,.221,.147],[.045,duelist?.213:.243,.14],[.16,duelist?.163:.19,.126],[.27,duelist?.177:chest,duelist?.133:.15],
    [.41,chest+.025,.167],[.49,chest,.132],[.535,.089,.083]],duelist?skin:clothColor,body);
  const sway=gait*Math.sin(phase-.65)*.025+slash*.047;
  if(duelist){
    shaped([[.095,.20,.143],[.18,.182,.14],[.26,.20,.164,.008,.03],
      [.338,.234,.192,.03,.095],[.391,.225,.178,.033,.081],[.461,.207,.146,.02,.055]],
      clothColor,body,(angle,ring,n)=>ring===n-1 ? -.057*Math.max(0,Math.sin(angle))**6 : 0,28);
    // Flared riding skirt, cut high over the leading thigh.
    shaped([[-.31,.284,.205,-.023],[-.19,.281,.196,-.017],[-.04,.249,.169],
      [.095,.207,.145]],clothColor,body,(angle,ring)=>ring===0 ?
      .12*Math.max(0,Math.cos(angle-.4))+.024*Math.cos(5*angle+phase)*gait:0,28);
    for(const side of [-1,1]){
      strip([[side*.167,.46,.126],[side*.173,.49,.068],[side*.149,.493,-.059],
        [side*.18,.412,-.098]],.039,metal,body);
      strip([[side*.114,.13,.117],[side*.122,.20,.127],[side*.172,.30,.162]],
        .013,gold,body);
    }
    for(let i=0;i<5;i++) sculpt(.015,.178+i*.026,.147+i*.011,.009,.009,.007,gold,body);
  } else {
    // A fluted cuirass above a long divided heraldic tabard.
    shaped([[.128,.208,.153],[.195,.221,.162],[.278,.257,.174,.008],
      [.377,.28,.195,.015],[.45,.265,.182],[.486,.223,.149]],metal,body);
    for(const side of [-1,1]){
      strip([[0,.176,.162],[side*.08,.266,.181],[side*.173,.374,.175],
        [side*.208,.425,.13]],.017,0x808c90,body);
      const panel=([x,y,z])=>body([x+side*.101+sway*Math.max(0,-y)*2,y,z]);
      shaped([[-.412,.079,.023,.174],[-.36,.097,.027,.169],[-.14,.097,.026,.172],
        [.102,.095,.023,.14]],clothColor,panel);
      strip([[-.063,-.37,.19],[0,-.398,.202],[.064,-.37,.19]],.014,gold,panel);
    }
    sculpt(0,.37,.206,.041,.064,.014,0x415b6a,body);
    strip([[0,.409,.221],[.022,.372,.226],[0,.341,.224],[-.022,.372,.226],[0,.409,.221]],.009,gold,body);
  }
  for(const side of [-1,1]){
    strip([[side*.167,.46,-.102],[side*.12,.391,-.145],[side*.061,.31,-.168],
      [0,.252,-.165]],duelist?.014:.032,duelist?gold:0x747f83,body);
  }
  shaped([[.075,.23,.162],[.089,.234,.166],[.131,.222,.153]],0x4d3832,body);
  box(0,.106,.166,.074,.042,.022,gold,body);
  shaped([[.473,.095,.086],[.57,.074,.069],[.601,.078,.074]],skin,body);
  for(const side of [-1,1]){
    const armed=side===1;
    const shoulder=[side*(chest+.009),.429,0];
    const lift=armed?reach:reach*.41;
    const elbow=[shoulder[0]+side*(.056+.043*lift),.235+.135*lift+jump*.056,
      -.04-side*Math.sin(phase)*gait*.15+.09*lift];
    const hand=[shoulder[0]+side*(.021+.11*lift)+slash*(armed?.21:0),
      .075+.27*lift+jump*.19,.095-side*Math.sin(phase)*gait*.178+lift*.36];
    segment(body(shoulder),body(elbow),duelist?.125:.167,.167,duelist?skin:clothColor);
    sculpt(shoulder[0],.429,0,duelist?.086:.123,duelist?.082:.112,duelist?.089:.144,
      duelist?clothColor:metal,body);
    if(!duelist) for(let j=0;j<2;j++) sculpt(shoulder[0]+side*.023,.408-j*.035,0,.108-j*.006,.031,.13,0x8e999c,body);
    segment(body(elbow),body(hand),.13,.144,dark,(len,local)=>{
      sculpt(0,-len*.51,.06,.062,.086,.027,metal,local);
      box(0,-len*.81,0,.117,.031,.13,0x785943,local);
    });
    sculpt(...hand,.061,.071,.061,0x483a39,body);
    if(armed){
      const grip=body(hand);
      const dir=[.12+slash*1.13,.91-.88*reach,.22+.82*reach];
      const local=basis(grip,dir);
      shaped([[-.128,.027,.024],[-.103,.04,.031],[.082,.031,.027]],0x584032,local);
      sculpt(0,-.135,0,.045,.039,.037,metal,local);
      strip([[-.139,.062,0],[-.085,.102,0],[.083,.102,0],[.139,.062,0]],.035,gold,local);
      if(duelist) strip([[.127,.074,0],[.135,-.012,.025],[.094,-.107,.018],[.021,-.131,0]],.017,metal,local);
      const half=duelist?.031:.06;
      shaped([[.1,half,.018],[.187,half*1.05,.023],[.714,half*.59,.012],[.81,.001,.001]],
        0xbacecf,local,undefined,4);
    }
  }
  const head=([x,y,z])=>body([x,.536+y,z+.012]);
  shaped([[.013,.044,.054,.024],[.043,duelist?.072:.091,.077,.022],[.093,.111,.095,.012],
    [.165,.12,.105],[.225,.115,.104,-.007],[.27,.086,.079,-.014],[.289,.026,.031,-.018]],
    skin,head,undefined,24);
  for(const side of [-1,1]){
    sculpt(side*.115,.137,0,.02,.027,.017,skin,head);
    sculpt(side*.052,.146,.098,.029,.009,.009,0xd3c0ac,head);
    sculpt(side*.052,.146,.107,.008,.009,.004,0x393932,head);
    strip([[side*.021,.165,.105],[side*.053,.174,.103],[side*.083,.168,.083]],.012,
      duelist?hair:0x5a4941,head);
  }
  sculpt(0,.123,.104,.017,.032,.024,skin,head);
  sculpt(0,.104,.12,.021,.011,.014,skin,head);
  strip([[-.029,.073,.097],[0,.07,.111],[.03,.074,.097]],.009,duelist?0x994e55:0x60443c,head);
  if(duelist){
    // Dark wavy bob with a gold crescent comb above the left ear.
    shaped([[.109,.123,.108,-.011],[.17,.131,.118,-.012],[.23,.13,.112,-.013],
      [.276,.104,.09,-.017],[.307,.06,.053,-.017],[.317,.008,.009,-.018]],
      hair,head,(a,ring)=>ring===0 ? Math.sin(a)*.087+.021*Math.sin(a*3):0,24);
    for(let i=0;i<12;i++){
      const a=i*TAU/12;
      if(Math.sin(a)>.58) continue;
      const x=.108*Math.cos(a),z=.096*Math.sin(a);
      sculpt(x,.128,z-.01,.036,.079,.033,i%3===0?0x4c3440:hair,head);
      sculpt(x+.009,.071,z-.003,.029,.044,.031,hair,head);
    }
    strip([[-.119,.155,.035],[-.124,.197,.028],[-.112,.222,.014]],.011,gold,head);
    sculpt(-.126,.122,.012,.013,.024,.012,0xd5ab59,head);
  } else {
    shaped([[.012,.046,.069,.021],[.033,.081,.087,.015],[.066,.099,.098,.009],[.092,.108,.094,.008]],
      hair,([x,y,z])=>head([x,y,z*.57+.049]),(a,ring,n)=>ring===n-1 ? -.021*Math.max(0,Math.sin(a))**4:0,20);
    for(let i=-3;i<=3;i++) strip([[i*.018,.060,.094-Math.abs(i)*.005],
      [i*.015,.025,.086-Math.abs(i)*.004]],.008,0x8b8982,head);
    shaped([[.192,.119,.105,-.006],[.215,.118,.106,-.006],[.222,.115,.103,-.006]],
      0x354956,head,undefined,22);
    sculpt(0,.21,.103,.015,.02,.01,gold,head);
  }
  return boxes;
}

function rasterTriangle(bytes, depth, stride, height, [ax, ay, az], [bx, by, bz], [cx, cy, cz],
  color, lightA, lightB=lightA, lightC=lightA) {
  const determinant = (by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
  if(determinant > -.001) return;
  const minX = Math.max(0, Math.floor(Math.min(ax,bx,cx)));
  const maxX = Math.min(stride-1, Math.ceil(Math.max(ax,bx,cx)));
  const minY = Math.max(0, Math.floor(Math.min(ay,by,cy)));
  const maxY = Math.min(height-1, Math.ceil(Math.max(ay,by,cy)));
  const ux=(by-cy)/determinant, uy=(cx-bx)/determinant;
  const vx=(cy-ay)/determinant, vy=(ax-cx)/determinant;
  const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255;
  for(let y=minY;y<=maxY;y++){
    let u=ux*(minX+.5-cx)+uy*(y+.5-cy);
    let v=vx*(minX+.5-cx)+vy*(y+.5-cy);
    let i=y*stride+minX;
    for(let x=minX;x<=maxX;x++,i++,u+=ux,v+=vx){
      if(u<-.00001 || v<-.00001 || u+v>1.00001) continue;
      const z=cz+(az-cz)*u+(bz-cz)*v;
      if(z<=depth[i]) continue;
      depth[i]=z;
      const tone=lightC+(lightA-lightC)*u+(lightB-lightC)*v;
      const pixel=i*4;
      const light=Math.round(tone*42)/42;
      bytes[pixel]=r*light;
      bytes[pixel+1]=g*light;
      bytes[pixel+2]=b*light;
      bytes[pixel+3]=255;
    }
  }
}

const poses=new Map();
function pose(actor,action,frame) {
  const key=`${actor}/${action}/${frame}`;
  if(poses.has(key)) {
    const hit=poses.get(key);
    poses.delete(key);
    poses.set(key,hit);
    return hit;
  }
  const result=model(actor,action,frame);
  if(poses.size>=30) poses.delete(poses.keys().next().value);
  poses.set(key,result);
  return result;
}

function spriteFrame(actor, action, frame, angle) {
  const stride=spriteSize(action,actor);
  const isOrc=Object.hasOwn(orcTypes,actor);
  const size=isOrc ? orcSpriteScale : spriteScale;
  const foot=isOrc ? orcSpriteFoot : spriteFoot;
  const height=isOrc ? orcSpriteHeight : spriteCanvasHeight(actor);
  const a=angle*RAD;
  const sin=Math.sin(a), cos=Math.cos(a);
  const image=new ImageData(stride,height);
  const {data}=image;
  const depth=new Float32Array(stride*height).fill(-Infinity);
  for(const {color,points,surfaces,vertexLight} of pose(actor,action,frame)){
    const projected=points.map(([x,y,z])=>{
      const forward=x*sin+z*cos;
      return [stride/2+(x*cos-z*sin)*size,
        foot-(y*cosPitch-forward*sinPitch)*size,forward*cosPitch+y*sinPitch];
    });
    for(const {indices:[a,b,c,d],light} of surfaces){
      const p=projected[a],q=projected[b],r=projected[c],t=projected[d];
      const la=vertexLight?.[a]??light, lb=vertexLight?.[b]??light;
      const lc=vertexLight?.[c]??light, ld=vertexLight?.[d]??light;
      rasterTriangle(data,depth,stride,height,p,q,r,color,la,lb,lc);
      rasterTriangle(data,depth,stride,height,p,r,t,color,la,lc,ld);
    }
  }
  for(let y=1;y<height-1;y++){
    for(let x=1;x<stride-1;x++){
      const i=y*stride+x;
      if(depth[i]!==-Infinity) continue;
      if(depth[i-1]===-Infinity && depth[i+1]===-Infinity &&
         depth[i-stride]===-Infinity && depth[i+stride]===-Infinity) continue;
      data[i*4]=36;
      data[i*4+1]=29;
      data[i*4+2]=28;
      data[i*4+3]=255;
    }
  }
  return image;
}

function sprite(actor, action, frame, angle) {
  const key = `${actor}/${action}/${frame}/${angle}`;
  if (sprites.has(key)) {
    const hit = sprites.get(key);
    sprites.delete(key);
    sprites.set(key,hit);
    return hit;
  }
  const surface = document.createElement('canvas');
  const frameImage=spriteFrame(actor,action,frame,angle);
  surface.width = frameImage.width;
  surface.height = frameImage.height;
  surface.getContext('2d').putImageData(frameImage,0,0);
  if (sprites.size >= 64) sprites.delete(sprites.keys().next().value);
  sprites.set(key,surface);
  return surface;
}

const player = {health:100,hurt:0,fallen:0,x:0,z:0,y:0,vy:0,vx:0,vz:0,facing:0,state:'idle',clock:0,jumpClock:0,landingClock:0,strideClock:0,attackClock:attackDuration,actor:'explorador'};
const camera = {x:0,y:0,z:0,theta:.63,distance:5.2,zoom:5.2,focal:1};
const duelButton = document.querySelector('#duel');
const duelPanel = document.querySelector('#duelPanel');
const duelStatus = document.querySelector('#duelStatus');
const playerHealth = document.querySelector('#playerHealth');
const knightHealth = document.querySelector('#knightHealth');
const defeatPanel = document.querySelector('#defeat');
const defeatMessage = document.querySelector('#defeatMessage');
const retryButton = document.querySelector('#retry');
const arena = castle.zoneAt(player.x,player.z);
const orcEncounter = createOrcEncounter({player, zoneAt:castle.zoneAt, walkable:castle.walkable, receiveDamage});
const duel = createAshKnight({arena, player, walkable:castle.walkable, receiveDamage,
  onFightChange({phase, health, active}) {
    duelPanel.hidden = !active;
    knightHealth.value = health;
    const message = {
      windup:'Prepara una estocada!',
      defeated:'Has derrotat el Cavaller de Cendra.',
      lost:'El Cavaller de Cendra t’ha derrotat.'
    }[phase] ?? '';
    if (duelStatus.textContent !== message) duelStatus.textContent = message;
  }
});
function receiveDamage(amount,attacker) {
  if (!player.health || player.hurt>0) return player.health;
  player.health=Math.max(0,player.health-amount);
  player.hurt=.43;
  playerHealth.value=player.health;
  if (!player.health) {
    player.state='idle';
    player.y=player.vy=0;
    player.attackClock=attackDuration;
    defeatMessage.textContent=`T’ha derrotat: ${attacker}.`;
    defeatPanel.hidden=false;
    duelButton.disabled=true;
    resetInput();
    retryButton.focus({preventScroll:true});
  }
  return player.health;
}

let sinCam, cosCam, centerX, centerY;


function view([x,y,z]) {
  const dx = x-camera.x, dy = y-camera.y, dz = z-camera.z;
  const forward = -dx*sinCam - dz*cosCam;
  return [dx*cosCam-dz*sinCam, dy*cosPitch+forward*sinPitch, forward*cosPitch-dy*sinPitch];
}

const near = .18;
function project([x,y,z]) {
  return [centerX+camera.focal*x/z,centerY-camera.focal*y/z];
}

function intersect(a,b) {
  const t = (near-a[2])/(b[2]-a[2]);
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,near];
}

function polygon(points,color) {
  const vertices = points.map(view);
  const clipped = [];
  for (let i=0;i<vertices.length;i++) {
    const here = vertices[i], previous = vertices[(i+vertices.length-1)%vertices.length];
    if ((previous[2]>=near) !== (here[2]>=near)) clipped.push(intersect(previous,here));
    if (here[2]>=near) clipped.push(here);
  }
  if (clipped.length<3) return;
  ctx.beginPath();
  ctx.moveTo(...project(clipped[0]));
  for (const point of clipped.slice(1)) ctx.lineTo(...project(point));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

const renderCastle=createCastleRenderer();
const reducedCastleMotion=matchMedia('(prefers-reduced-motion: reduce)');
const fallbackSurfaces=castle.surfaces.map(surface=>({...surface,center:surface.points.reduce(
  (center,p)=>center.map((value,i)=>value+p[i]/surface.points.length),[0,0,0])}));
const fallbackShafts=[[-1.58,'33,151,233'],[0,'156,92,228'],[1.58,'33,151,233']];
const orrerySpins=[.24,-.44,.66,.69,.69];

function castleHalo(position,size,color,strength){
  const point=view(position);
  if(point[2]<near)return;
  const [x,y]=project(point),radius=Math.min(height*.4,camera.focal*size/point[2]);
  const glow=ctx.createRadialGradient(x,y,0,x,y,radius);
  glow.addColorStop(0,`rgba(${color},${strength})`);
  glow.addColorStop(1,`rgba(${color},0)`);
  ctx.fillStyle=glow;
  ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
}

function drawFallbackGlass(){
  for(const [across,color] of fallbackShafts){
    const from=view([34.8,.058,27.18+across]),to=view([30.6,.058,26.8+across]);
    if(from[2]<near && to[2]<near)continue;
    const a=project(from[2]<near?intersect(from,to):from);
    const b=project(to[2]<near?intersect(to,from):to);
    const light=ctx.createLinearGradient(...a,...b);
    light.addColorStop(0,`rgba(${color},0)`);
    light.addColorStop(.48,`rgba(${color},.6)`);
    light.addColorStop(1,`rgba(${color},0)`);
    polygon([[34.8,.058,26.86+across],[30.6,.058,26.35+across],
      [30.6,.058,27.25+across],[34.8,.058,27.5+across]],light);
  }
}

function drawRoom(time) {
  time=reducedCastleMotion.matches ? 0 : time;
  if(renderCastle && renderCastle(time))return;
  const zone=castle.zoneAt(camera.x,camera.z);
  const [ox,oy,oz]=castle.orrery;
  const hover=.10*Math.sin(time*1.35);
  const rotations=orrerySpins.map((rate,i)=>{
    const angle=time*rate+i*.76;
    return [Math.cos(angle),Math.sin(angle)];
  });
  ctx.fillStyle='#252229';
  ctx.fillRect(0,0,width,height);
  for(const s of fallbackSurfaces)s.depth=view(s.center)[2];
  fallbackSurfaces.sort((a,b)=>b.depth-a.depth);
  for(const s of fallbackSurfaces){
    if(s.depth<=-12)continue;
    if(s.material>=6){
      if(zone?.emblem!==0)continue;
      const [cos,sin]=rotations[s.material-6];
      polygon(s.points.map(([x,y,z])=>[
        ox+(x-ox)*cos+(z-oz)*sin,
        y+hover+(s.material===10 ? .18*Math.sin(time*1.9+x*4+z*3) : 0),
        oz-(x-ox)*sin+(z-oz)*cos
      ]),s.color);
    }else if(s.material===4){
      polygon(s.points.map(([x,y,z])=>[
        x+Math.max(0,y-2.54)*.17*Math.sin(time*9+x+z),y,z
      ]),s.color);
    }else polygon(s.points,s.color);
  }
  if(zone?.emblem===2)drawFallbackGlass();
  if(zone?.emblem===0)castleHalo([ox,oy+hover,oz],1.2,'255,172,78',.32);
  for(const {position,zone:torchZone} of castle.torches){
    if(torchZone!==zone)continue;
    const strength=.28+.035*Math.sin(time*7.7+position[0]*2.17+position[2]*4.23);
    castleHalo(position,.95,'255,149,67',strength);
  }
}

function drawShadow(actor) {
  const ground = view([actor.x,0,actor.z]);
  if (ground[2]<near) return;
  const [x,y] = project(ground);
  const unit = camera.focal/ground[2];
  const spread = 1+actor.y*.13;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(unit*.42*spread,unit*.11*spread);
  const gradient=ctx.createRadialGradient(0,0,.15,0,0,1.35);
  gradient.addColorStop(0,`rgba(13,22,26,${.62-actor.y*.16})`);
  gradient.addColorStop(1,'rgba(13,22,26,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(-1.4,-1.4,2.8,2.8);
  ctx.restore();
}

const selenaAtlases=new Map();

function preloadSelena(){
  for(const action of Object.keys(selenaFrames)){
    if(selenaAtlases.has(action))continue;
    const image=new Image();
    const {scale,frames}=selenaLayouts[action];
    selenaAtlases.set(action,{image,scale,frames});
    image.onerror=()=>selenaAtlases.delete(action);
    image.src=new URL(`./characters/selena-${action}.webp?v=3`,document.baseURI).href;
  }
}

function selenaSprite(action,frame,angle){
  const atlas=selenaAtlases.get(action);
  if (!atlas?.image.complete || !atlas.image.naturalWidth) return null;
  const direction=Math.round(angle/360*selenaDirections)%selenaDirections;
  const [sx,sy,w,h,left,top]=atlas.frames[direction*selenaFrames[action]+frame];
  return {image:atlas.image,scale:atlas.scale,sx,sy,w,h,left,top};
}

function drawPlayer() {
  const position = view([player.x,player.y,player.z]);
  const [x,y] = project(position);
  const selena=player.actor==='selena';
  const pixels = camera.focal/position[2]/spriteScale;
  const cameraAngle = turn(camera.theta-player.facing)/RAD;
  if (player.actor==='bruna') {
    const {clip,frame}=Bruna.frameFor(player);
    const step=360/Bruna.directions;
    // Bruna's atlas lists the right-facing profile at 90°, opposite to the camera bearing.
    const angle=(360-Math.round(cameraAngle/step)*step)%360;
    Bruna.drawGame(ctx,clip,frame,angle,x,y,camera.focal/position[2]/Bruna.raster.pixelsPerUnit);
    setTelemetry(WarriorSprites.names[clip] ?? names[clip],angle);
    return;
  }
  const angleStep=360/(selena ? selenaDirections : 360);
  const angle = Math.round(cameraAngle/angleStep)*angleStep%360;
  const pose = activeWarrior()?.sample(cameraAngle) ?? sampleIriaPreview(cameraAngle);
  if (pose) {
    const [left,top] = pose.offset;
    const [, , w,h] = pose.rect;
    const scale = camera.focal/position[2]/pose.pixelsPerUnit;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(pose.image,...pose.rect,Math.round(x+left*scale),Math.round(y+top*scale),
      Math.round(w*scale),Math.round(h*scale));
    setTelemetry(WarriorSprites.names[pose.action] ?? names[pose.action],pose.angle);
    return;
  }
  const landing=selena && player.y===0 && player.landingClock>0 && player.state!=='attack';
  const state = landing ? 'jump' : player.state;
  const count = actorFrameCounts(player.actor)[state];
  const flightFrames=selena ? selenaJumpFrames : count;
  const pace = state==='run' ? .48 : state==='walk' ? .76 : 1.7;
  const frame = state==='attack'
    ? clamp(Math.floor((activeWarrior()?.attackTime ?? player.attackClock)/attackDuration*count),0,count-1)
    : landing
    ? flightFrames + clamp(Math.floor((1-player.landingClock/selenaLandingDuration)*(count-flightFrames)),0,count-flightFrames-1)
    : state==='jump'
    ? clamp(Math.floor(player.jumpClock/.73*flightFrames),0,flightFrames-1)
    : Math.floor((selena && state!=='idle' ? player.strideClock : player.clock)/pace*count)%count;
  ctx.imageSmoothingEnabled=false;
  if(selena){
    const pose=selenaSprite(state,frame,angle) ?? selenaSprite('idle',0,angle);
    if(pose){
      const {image,sx,sy,w,h,left,top}=pose;
      const scale=camera.focal/position[2]/pose.scale;
      ctx.drawImage(image,sx,sy,w,h,Math.round(x+left*scale),Math.round(y+top*scale),
        Math.round(w*scale),Math.round(h*scale));
    }
    setTelemetry(names[state],angle);
    return;
  }
  const image=sprite(player.actor,state,frame,angle);
  ctx.drawImage(image,Math.round(x-image.width*pixels/2),Math.round(y-spriteFoot*pixels),
    Math.round(image.width*pixels),Math.round(image.height*pixels));
  setTelemetry(names[state],angle);
}

function drawKnight(position) {
  const knight = duel.knight;
  const pose = duel.sample(Math.atan2(camera.x-knight.x,camera.z-knight.z));
  if (!pose) return;
  drawShadow(knight);
  const [x,y] = project(position);
  const unit = camera.focal/position[2];
  const scale = unit/pose.pixelsPerUnit;
  const [left,top] = pose.offset;
  const [,,w,h] = pose.rect;
  ctx.save();
  ctx.translate(Math.round(x),Math.round(y-pose.bob*unit));
  ctx.rotate(pose.tilt);
  ctx.imageSmoothingEnabled=false;
  if (pose.flash) ctx.filter='brightness(1.7)';
  ctx.drawImage(pose.image,...pose.rect,left*scale,top*scale,w*scale,h*scale);
  ctx.restore();
  if (pose.alert) {
    ctx.fillStyle='#ffba76';
    ctx.beginPath();
    ctx.moveTo(x,y-2.27*unit);
    ctx.lineTo(x+5,y-2.37*unit);
    ctx.lineTo(x,y-2.47*unit);
    ctx.lineTo(x-5,y-2.37*unit);
    ctx.fill();
  }
}

const orcSheets=Object.fromEntries(Object.keys(orcTypes).map(type=>{
  const image=new Image();
  image.src=new URL(`./enemies/orc-${type}.webp`,document.baseURI).href;
  return [type,image];
}));
const orcTile={width:176,height:246,foot:222,scale:75.24};

function drawOrc(orc,position) {
  if (orc.phase!=='fallen') drawShadow(orc);
  const type=orcTypes[orc.type];
  const relative=Math.atan2(camera.x-orc.x,camera.z-orc.z)-orc.facing;
  const direction=Math.round(turn(relative)/TAU*16)%16;
  let action='idle', frameIndex=0, row=0;
  if (orc.phase==='walk') {
    action='walk';
    frameIndex=Math.floor(orc.stride*5)%4;
    row=1+frameIndex;
  }
  if (orc.phase==='windup' || orc.phase==='strike' || orc.phase==='recover') {
    action='attack';
    frameIndex=orc.phase==='windup' ? Math.min(2,Math.floor(orc.age/type.windup*3)) :
      orc.phase==='strike' ? 3+Math.min(1,Math.floor(orc.age/.11*2)) :
      Math.min(7,5+Math.floor(orc.age/type.recovery*8));
    row=5+frameIndex;
    if (frameIndex===7) {
      action='idle';
      frameIndex=row=0;
    }
  }
  const image=orcSheets[orc.type];
  const [x,y]=project(position), unit=camera.focal/position[2];
  ctx.save();
  ctx.translate(Math.round(x),Math.round(y));
  if (orc.phase==='fallen') ctx.rotate(-1.54*Math.min(1,orc.age/.42));
  if (orc.phase==='hurt') {
    ctx.rotate(.17*Math.sin(orc.age/.24*Math.PI));
    if (orc.age<.14) ctx.filter='brightness(1.7)';
  }
  ctx.imageSmoothingEnabled=false;
  if (image.complete && image.naturalWidth) {
    const {width:w,height:h,foot,scale:pixelsPerUnit}=orcTile;
    const scale=unit/pixelsPerUnit;
    ctx.drawImage(image,direction*w,row*h,w,h,-w*scale/2,-foot*scale,w*scale,h*scale);
  } else {
    const procedural=sprite(orc.type,action,orcAnimationFrames[action][frameIndex],direction*22.5);
    const scale=unit/orcSpriteScale;
    ctx.drawImage(procedural,-procedural.width*scale/2,-orcSpriteFoot*scale,procedural.width*scale,procedural.height*scale);
  }
  ctx.restore();
  if ((orc.phase==='hurt' || orc.phase==='fallen') && orc.age<.24) {
    drawHitSparks({x:orc.x,y:1.04,z:orc.z,time:orc.age,color:type.color});
  }
  if (!orc.health || (orc.health===type.health && orc.phase!=='windup')) return;
  const markerY=y-unit*(orc.type==='butcher'?2.31:2.08);
  const w=Math.min(64,unit*.62);
  ctx.fillStyle='#241d24e8';
  ctx.fillRect(x-w/2-1,markerY-1,w+2,6);
  ctx.fillStyle=type.color;
  ctx.fillRect(x-w/2,markerY,w*orc.health/type.health,4);
  if (orc.phase==='windup') {
    ctx.beginPath();
    ctx.moveTo(x,markerY-16);
    ctx.lineTo(x+5,markerY-10);
    ctx.lineTo(x,markerY-5);
    ctx.lineTo(x-5,markerY-10);
    ctx.fill();
  }
}

function drawActors() {
  const playerPosition=view([player.x,player.y,player.z]);
  const actors=[{depth:playerPosition[2],draw(){
    drawShadow(player);
    if (player.health) {
      drawPlayer();
      return;
    }
    const [x,y]=project(playerPosition);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(1.54*Math.min(1,player.fallen/.48));
    ctx.translate(-x,-y);
    drawPlayer();
    ctx.restore();
  }}];
  const knight=duel.knight;
  const knightPosition=view([knight.x,0,knight.z]);
  const showKnight=knightPosition[2]>=near && duel.visibleFrom(camera.x,camera.z);
  if (showKnight) actors.push({depth:knightPosition[2],draw:()=>drawKnight(knightPosition)});
  for (const orc of orcEncounter.orcs) {
    const position=view([orc.x,0,orc.z]);
    if (position[2]>=near && orcEncounter.visibleFrom(camera.x,camera.z,orc)) {
      actors.push({depth:position[2],draw:()=>drawOrc(orc,position)});
    }
  }
  actors.sort((a,b)=>b.depth-a.depth);
  actors.forEach(actor=>actor.draw());

  const impact=duel.impact;
  if (impact && showKnight) drawHitSparks(impact);
  if (player.hurt>0) {
    const red=player.hurt/.43*.28;
    const glow=ctx.createRadialGradient(width/2,height/2,height*.21,width/2,height/2,Math.hypot(width,height)*.46);
    glow.addColorStop(0,'rgba(182,33,23,0)');
    glow.addColorStop(1,`rgba(182,33,23,${red})`);
    ctx.fillStyle=glow;
    ctx.fillRect(0,0,width,height);
  }
}

function drawHitSparks(impact) {
  const point = view([impact.x,impact.y,impact.z]);
  if (point[2] < near) return;
  const [x,y] = project(point);
  const unit = camera.focal/point[2];
  ctx.save();
  ctx.globalAlpha = 1-impact.time/.32;
  ctx.strokeStyle = impact.color;
  ctx.lineWidth = Math.max(1,unit*.016);
  ctx.beginPath();
  for (let i=0;i<9;i++) {
    const angle = i*TAU/9 + .2;
    const inner = unit*(.045+impact.time*.88);
    const outer = inner + unit*(.07+i%3*.033);
    ctx.moveTo(x+Math.cos(angle)*inner,y+Math.sin(angle)*inner);
    ctx.lineTo(x+Math.cos(angle)*outer,y+Math.sin(angle)*outer);
  }
  ctx.stroke();
  ctx.restore();
}

function sampleIriaPreview(cameraAngle) {
  if (player.actor!=='exploradora') return null;
  const landing=player.landingClock>0 && (player.state==='idle' || player.state==='walk' || player.state==='run');
  const action=landing ? 'jump' : player.state;
  const clip=warriorPreviews.get(action);
  if (!clip) return null;
  const timeMs = landing
    ? clip.airborneDuration + (1 - player.landingClock/iriaLandingDuration) * (clip.duration - clip.airborneDuration)
    : action==='attack' ? player.attackClock/attackDuration*clip.duration
    : action==='jump' ? Math.min(player.jumpClock/.73,.999)*clip.airborneDuration
    : action==='walk' || action==='run' ? player.strideClock*1000
    : player.clock*1000;
  return clip.sample(cameraAngle,timeMs);
}

function setTelemetry(action,angle) {
  const bearing=String(angle).padStart(3,'0').replace('.',',');
  const label = `${castle.zoneAt(player.x,player.z).name} · ${action} · ${bearing}°`;
  if (telemetry.value !== label) telemetry.value=label;
}

function placeCamera() {
  sinCam = Math.sin(camera.theta);
  cosCam = Math.cos(camera.theta);
  let distance=0;
  while(distance<camera.zoom){
    const next=Math.min(distance+.12,camera.zoom);
    if(!castle.walkable(player.x+sinCam*next,player.z+cosCam*next,.22))break;
    distance=next;
  }
  camera.distance=Math.max(.12,distance);
  camera.x=player.x+sinCam*camera.distance;
  camera.z=player.z+cosCam*camera.distance;
  camera.y=1.11+Math.tan(pitch)*camera.distance+player.y*.42;
  camera.focal=Math.min(Math.max(height*.94,Math.min(width,height)*1.02),height*.4*camera.distance);
  centerX=width*.5;
  centerY=height*.48;
}

function stick(element) {
  const knob=element.firstElementChild;
  const input={x:0,y:0,id:null};
  function update(event) {
    const bounds=element.getBoundingClientRect();
    const travel=bounds.width*.34;
    const dx=event.clientX-bounds.left-bounds.width/2;
    const dy=event.clientY-bounds.top-bounds.height/2;
    const length=Math.max(travel,Math.hypot(dx,dy));
    input.x=dx/length;
    input.y=dy/length;
    knob.style.transform=`translate(calc(-50% + ${input.x*travel}px),calc(-50% + ${input.y*travel}px))`;
  }
  element.addEventListener('pointerdown',event=>{
    if (input.id!==null || event.button!==0) return;
    input.id=event.pointerId;
    element.setPointerCapture(input.id);
    update(event);
  });
  element.addEventListener('pointermove',event=>{if(event.pointerId===input.id) update(event);});
  for(const type of ['pointerup','pointercancel','lostpointercapture']) {
    element.addEventListener(type,event=>{if(event.pointerId===input.id) reset();});
  }
  function reset() {
    input.id=null;
    input.x=input.y=0;
    knob.style.transform='';
  }
  return {input, reset};
}

const movement=stick(document.querySelector('#move'));
const orbit=stick(document.querySelector('#orbit'));
const keys=new Set();
const supported=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
  'KeyQ','KeyE','KeyF','Space','ShiftLeft','ShiftRight']);
const dialog=document.querySelector('#sprites');
const artDialog=document.querySelector('#iriaArt');
const modalOpen=()=>dialog.open || artDialog.open;
const runButton=document.querySelector('#run');
const jumpButton=document.querySelector('#jump');
const attackButton=document.querySelector('#attack');
const character=document.querySelector('#character');
let jumpRequested=false, attackRequested=false, runPointer=null, drag=null;
const warriorQuality=document.querySelector('#warriorQuality');
const warriorCombo=document.querySelector('#warriorCombo');
let warrior, warriorRequest, previewRequested=false;
const warriorPreviews=new Map();
const activeWarrior=()=>player.actor==='exploradora' ? warrior : undefined;
function updateWarriorControls() {
  warriorQuality.hidden=!activeWarrior();
  warriorCombo.hidden=!activeWarrior() && player.actor!=='bruna';
}
function selectCharacter() {
  if (!Object.hasOwn(actors,character.value)) return;
  const switchingBruna=character.value==='bruna' || player.actor==='bruna';
  player.actor=character.value;
  player.clock=player.strideClock=0;
  if(switchingBruna){
    player.attackClock=attackDuration;
    player.landingClock=0;
    player.state=player.y>0 ? 'jump' : 'idle';
    Bruna.reset();
  }
  activeWarrior()?.reset();
  if (player.actor==='exploradora') {
    for (const clip of warriorPreviews.values()) clip.reset();
  }
  updateWarriorControls();
  if (player.actor==='selena') preloadSelena();
  if (player.actor==='bruna') Bruna.load();
  if (player.actor!=='exploradora' || location.protocol==='file:') return;
  if (!previewRequested) {
    previewRequested=true;
    const root=new URL('./female-warrior/preview/',document.baseURI);
    for (const action of Object.keys(frameCounts)) {
      WarriorSprites.loadPreview(root,action)
        .then(clip=>warriorPreviews.set(action,clip))
        .catch(()=>{ /* The procedural sprite covers unavailable animation clips. */ });
    }
  }
  if (!warriorRequest) {
    warriorRequest=WarriorSprites.load(new URL('./female-warrior/runtime/',document.baseURI))
      .then(packedWarrior=>{
        warrior=packedWarrior;
        warrior.setQuality(warriorQuality.value);
        updateWarriorControls();
      }).catch(()=>{ /* Iria remains playable without the optional production sprites. */ });
  }
}
character.addEventListener('change',selectCharacter);
warriorQuality.addEventListener('change',()=>activeWarrior()?.setQuality(warriorQuality.value));
const requestedCharacter=new URLSearchParams(location.search).get('character');
if(requestedCharacter==='iria') character.value='exploradora';
if(requestedCharacter==='selena' || requestedCharacter==='bruna') character.value=requestedCharacter;
selectCharacter();
function resetInput() {
  keys.clear();
  movement.reset();
  orbit.reset();
  runPointer=null;
  runButton.dataset.held='false';
  jumpButton.dataset.held='false';
  attackButton.dataset.held='false';
  jumpRequested=attackRequested=false;
  drag=null;
}
let duelAvailable=false;
duel.ready.then(()=>{
  duelAvailable=true;
  duelButton.disabled=!player.health;
}).catch(()=>{
  duelButton.textContent='Duel no disponible';
});
function resetPlayer(){
  resetInput();
  Object.assign(player,{
    x:arena.x,z:arena.z,y:0,vx:0,vy:0,vz:0,
    facing:Math.PI,state:'idle',clock:0,jumpClock:0,landingClock:0,
    strideClock:0,attackClock:attackDuration
  });
  activeWarrior()?.reset();
  Bruna.reset();
}
duelButton.addEventListener('click',()=>{
  if (!player.health) return;
  resetPlayer();
  camera.theta=.30;
  duel.reset(true);
  duelButton.textContent='Reinicia el duel';
  canvas.focus({preventScroll:true});
});
retryButton.addEventListener('click',()=>{
  Object.assign(player,{health:100,hurt:0,fallen:0});
  playerHealth.value=player.health;
  defeatPanel.hidden=true;
  resetPlayer();
  player.facing=0;
  camera.theta=.63;
  duel.reset(false);
  duelButton.disabled=!duelAvailable;
  if (duelAvailable) duelButton.textContent='Duel';
  orcEncounter.reset();
  canvas.focus({preventScroll:true});
});
addEventListener('blur',resetInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden) resetInput();});
addEventListener('keydown',event=>{
  if(modalOpen() || !supported.has(event.code) || event.ctrlKey || event.metaKey || event.altKey ||
    event.target instanceof HTMLSelectElement ||
    (event.target instanceof HTMLButtonElement && event.code==='Space')) return;
  event.preventDefault();
  keys.add(event.code);
  if (event.code==='Space'&&!event.repeat) jumpRequested=true;
  if (event.code==='KeyF'&&!event.repeat) attackRequested=true;
});
addEventListener('keyup',event=>keys.delete(event.code));
runButton.addEventListener('pointerdown',event=>{
  if(runPointer!==null || event.button!==0) return;
  runPointer=event.pointerId;
  runButton.setPointerCapture(runPointer);
  runButton.dataset.held='true';
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) {
  runButton.addEventListener(type,event=>{
    if(event.pointerId!==runPointer) return;
    runPointer=null;
    runButton.dataset.held='false';
  });
}
function actionControl(button, request) {
  button.addEventListener('pointerdown',event=>{
    if(event.button!==0) return;
    button.setPointerCapture(event.pointerId);
    button.dataset.held='true';
    request();
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    button.addEventListener(type,()=>{button.dataset.held='false';});
  }
  button.addEventListener('click',event=>{if(event.detail===0) request();});
}
actionControl(jumpButton,()=>{jumpRequested=true;});
actionControl(attackButton,()=>{attackRequested=true;});
canvas.addEventListener('pointerdown',event=>{
  if(drag || event.button!==0) return;
  drag={id:event.pointerId,x:event.clientX};
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove',event=>{
  if(event.pointerId!==drag?.id) return;
  camera.theta=turn(camera.theta-(event.clientX-drag.x)*.008);
  drag.x=event.clientX;
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) {
  canvas.addEventListener(type,event=>{if(event.pointerId===drag?.id) drag=null;});
}
canvas.addEventListener('wheel',event=>{
  event.preventDefault();
  camera.zoom=clamp(camera.zoom+event.deltaY*.006,3.6,8.3);
},{passive:false});

function simulate(dt) {
  player.hurt=Math.max(0,player.hurt-dt);
  if (!player.health) {
    player.fallen+=dt;
    return;
  }
  const down=(...codes)=>Number(codes.some(code=>keys.has(code)));
  camera.theta=turn(camera.theta+(orbit.input.x*2.5+down('KeyE')*1.9-down('KeyQ')*1.9)*dt);
  camera.zoom=clamp(camera.zoom+orbit.input.y*3.2*dt,3.6,8.3);

  const x=movement.input.x+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft');
  const f=-movement.input.y+down('KeyW','ArrowUp')-down('KeyS','ArrowDown');
  const strength=Math.hypot(x,f);
  const run=runPointer!==null || down('ShiftLeft','ShiftRight') || Math.hypot(movement.input.x,movement.input.y)>.87;
  const packedWarrior=activeWarrior();
  const bruna=player.actor==='bruna' ? Bruna : null;
  bruna?.tick(dt);
  if(attackRequested) {
    if (player.y===0 && (bruna || packedWarrior ? !(bruna ?? packedWarrior).attacking : player.attackClock>=attackDuration)) {
      const target=orcEncounter.target();
      player.facing=target ? Math.atan2(target.x-player.x,target.z-player.z) : duel.playerAim();
    }
    if(bruna) {
      if(player.y===0) bruna.attack(warriorCombo.value);
    } else if(packedWarrior) packedWarrior.attack(warriorCombo.value);
    else if(player.attackClock>=attackDuration) player.attackClock=0;
  }
  attackRequested=false;
  player.attackClock=Math.min(attackDuration,player.attackClock+dt);
  const striking=bruna?.attacking ?? packedWarrior?.attacking ?? (player.attackClock<attackDuration);
  const strikeTime=bruna ? bruna.clock() : packedWarrior?.attackTime ?? player.attackClock;
  const speed=(striking ? 1.2 : run ? 6.2 : 2.75)*clamp((strength-.09)/.91,0,1);
  const theta=camera.theta;
  const dx=speed ? (x*Math.cos(theta)-f*Math.sin(theta))/strength : 0;
  const dz=speed ? (-x*Math.sin(theta)-f*Math.cos(theta))/strength : 0;
  const momentum=player.y>0 ? 4.5 : 14;
  player.vx=approach(player.vx,dx*speed,momentum,dt);
  player.vz=approach(player.vz,dz*speed,momentum,dt);
  const nextX=player.x+player.vx*dt,nextZ=player.z+player.vz*dt;
  if(castle.walkable(nextX,player.z,1.4) && !duel.blocks(nextX,player.z) && !orcEncounter.blocks(nextX,player.z))player.x=nextX;
  if(castle.walkable(player.x,nextZ,1.4) && !duel.blocks(player.x,nextZ) && !orcEncounter.blocks(player.x,nextZ))player.z=nextZ;
  if(player.x!==nextX) player.vx=0;
  if(player.z!==nextZ) player.vz=0;
  if (speed && (!striking || (!bruna && strikeTime<.15))) {
    const target=Math.atan2(dx,dz);
    const delta=turn(target-player.facing+Math.PI)-Math.PI;
    player.facing=turn(player.facing+delta*(1-Math.exp(-16*dt)));
  }
  if(jumpRequested && player.y===0 && player.vy===0 && !bruna?.attacking) {
    if(packedWarrior) packedWarrior.prepareJump();
    else {
      player.vy=6.1;
      player.jumpClock=0;
    }
  }
  if(packedWarrior?.takeoffReady) {
    player.vy=6.1;
    player.jumpClock=0;
  }
  jumpRequested=false;
  player.landingClock=Math.max(0,player.landingClock-dt);
  if (player.y>0 || player.vy>0) {
    player.y=Math.max(0,player.y+player.vy*dt-8.35*dt*dt);
    player.vy-=16.7*dt;
    player.jumpClock+=dt;
    if (player.y===0) {
      player.vy=0;
      player.landingClock=player.actor==='exploradora' ? iriaLandingDuration :
        player.actor==='selena' ? selenaLandingDuration : bruna?.landingDuration ?? .12;
    }
  }
  const velocity=Math.hypot(player.vx,player.vz);
  const movementState=player.y>0 ? 'jump' : velocity>3.15 ? 'run' : velocity>.14 ? 'walk' : 'idle';
  const state=striking ? 'attack' : movementState;
  duel.tick(dt,striking ? strikeTime : null);
  orcEncounter.tick(dt,striking ? strikeTime : null);
  if (!player.health) {
    packedWarrior?.reset();
    bruna?.reset();
    return;
  }
  packedWarrior?.tick(dt,movementState,player.jumpClock/(2*6.1/16.7));
  if (state!==player.state) {
    player.clock=0;
    player.strideClock=0;
  }
  if (state==='walk' || state==='run') {
    player.strideClock+=dt*velocity/(state==='run' ? 6.2 : 2.75);
  }
  player.state=state;
  player.clock+=dt;
}

let last, castleTime=0;
function loop(now) {
  const dt=clamp((now-(last??now))/1000,0,.05);
  last=now;
  if(!modalOpen()) {
    simulate(dt);
    placeCamera();
    castleTime+=dt;
    drawRoom(castleTime);
    drawActors();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

const exportStatus=document.querySelector('#exportStatus');
const exportButton=document.querySelector('#exportSprites');
const animationSelect=document.querySelector('#action');
const angles=document.querySelector('#angles');
const anglesPerSheet=8;
const maxFramesPerSheet=10;
let exportJob;
const angleLabel=angle=>String(angle).padStart(3,'0');
const drawnAngles=Array.from({length:selenaDirections},(_,i)=>i*360/selenaDirections);

document.querySelector('#openSprites').addEventListener('click',()=>{
  resetInput();
  exportStatus.textContent='';
  const bruna=player.actor==='bruna';
  const drawn=player.actor==='selena' || bruna;
  const actions=bruna ? Object.keys(Bruna.frameCounts) : Object.keys(frameCounts);
  const selected=animationSelect.value;
  const actionOptions=actions.map(action=>new Option(WarriorSprites.names[action] ?? names[action],action));
  if(bruna) actionOptions.unshift(new Option('Totes les animacions','all'));
  animationSelect.replaceChildren(...actionOptions);
  if(actions.includes(selected) || (bruna && selected==='all')) animationSelect.value=selected;
  const allText=drawn ? `Totes les vistes (${selenaDirections})` : '0°–359° (ZIP)';
  const options=drawn ? drawnAngles.map(angle=>new Option(`${angle}°`,angle))
    : Array.from({length:360/anglesPerSheet},(_,i)=>{
      const start=i*anglesPerSheet;
      return new Option(`${angleLabel(start)}°–${angleLabel(start+anglesPerSheet-1)}°`,start);
    });
  angles.replaceChildren(new Option(allText,'all'),...options);
  dialog.showModal();
});
dialog.addEventListener('close',()=>exportJob?.abort());

function openIriaArt() {
  resetInput();
  artDialog.showModal();
}
document.querySelector('#openIriaArt').addEventListener('click',openIriaArt);
if(new URLSearchParams(location.search).get('art')==='iria') openIriaArt();

// PNG data is already compressed, so the ZIP stores each PNG without recompressing it.
async function zipSheets(files) {
  const encoder=new TextEncoder();
  const headers=[], directories=[];
  const table=Uint32Array.from({length:256},(_,i)=>{
    for(let bit=0;bit<8;bit++) i=(i>>>1)^((i&1) ? 0xedb88320 : 0);
    return i;
  });
  let offset=0, directorySize=0;
  function header(size,signature) {
    const view=new DataView(new ArrayBuffer(size));
    view.setUint32(0,signature,true);
    return view;
  }
  for(const {name,blob} of files) {
    const filename=encoder.encode(name);
    const data=new Uint8Array(await blob.arrayBuffer());
    let crc=0xffffffff;
    for(const byte of data) crc=(crc>>>8)^table[(crc^byte)&255];
    crc=(crc^0xffffffff)>>>0;
    const local=header(30,0x04034b50);
    local.setUint16(4,20,true);
    local.setUint16(12,33,true);
    local.setUint32(14,crc,true);
    local.setUint32(18,data.length,true);
    local.setUint32(22,data.length,true);
    local.setUint16(26,filename.length,true);
    headers.push(local.buffer,filename,blob);
    const directory=header(46,0x02014b50);
    directory.setUint16(4,20,true);
    new Uint8Array(directory.buffer,6,26).set(new Uint8Array(local.buffer,4,26));
    directory.setUint32(42,offset,true);
    directories.push(directory.buffer,filename);
    offset+=30+filename.length+data.length;
    directorySize+=46+filename.length;
  }
  const end=header(22,0x06054b50);
  end.setUint16(8,files.length,true);
  end.setUint16(10,files.length,true);
  end.setUint32(12,directorySize,true);
  end.setUint32(16,offset,true);
  return new Blob([...headers,...directories,end.buffer],{type:'application/zip'});
}

exportButton.addEventListener('click',async()=>{
  const actor=player.actor;
  const action=animationSelect.value;
  const bruna=actor==='bruna' ? Bruna : null;
  const counts=bruna?.frameCounts ?? actorFrameCounts(actor);
  const clips=bruna && action==='all' ? Object.keys(counts) : [action];
  const stride=bruna?.raster.width ?? spriteSize(action,actor);
  const frameHeight=bruna?.raster.height ?? spriteCanvasHeight(actor);
  if(bruna && !bruna.ready()){
    bruna.load();
    exportStatus.textContent='Els fotogrames de la Bruna encara s’estan carregant.';
    return;
  }
  const isSelena=actor==='selena';
  if(isSelena && !selenaSprite(action,0,0)){
    preloadSelena();
    exportStatus.textContent='Els fotogrames de la Selena encara s’estan carregant.';
    return;
  }
  const all=angles.value==='all';
  const views=(isSelena || bruna)
    ? [all ? drawnAngles : [Number(angles.value)]]
    : (all ? Array.from({length:360/anglesPerSheet},(_,i)=>i*anglesPerSheet) : [Number(angles.value)])
      .map(start=>Array.from({length:anglesPerSheet},(_,i)=>start+i));
  const sheet=document.createElement('canvas');
  sheet.width=views[0].length*stride;
  const sheetLimit=bruna ? 8 : maxFramesPerSheet;
  const output=sheet.getContext('2d');
  const files=[];
  const base=`orbita-pixel-${actor}-${action}`;
  exportJob=new AbortController();
  const {signal}=exportJob;
  exportButton.disabled=true;
  try {
    let completed=0;
    const total=views.length*clips.reduce((sum,clip)=>sum+counts[clip],0);
    for(const clip of clips) {
      const count=counts[clip];
      const framesPerSheet=Math.ceil(count/Math.ceil(count/sheetLimit));
      for(const group of views) {
        for(let first=0;first<count;first+=framesPerSheet) {
          const last=Math.min(count,first+framesPerSheet);
          sheet.height=(last-first)*frameHeight;
          for(let frame=first;frame<last;frame++) {
            signal.throwIfAborted();
            for(let column=0;column<group.length;column++) {
              const x=column*stride, y=(frame-first)*frameHeight;
              if(bruna){
                bruna.draw(output,clip,frame,group[column],x+stride/2,y+bruna.raster.foot,1);
              }else if(isSelena){
                const {image,sx,sy,w,h,left,top}=selenaSprite(clip,frame,group[column]);
                output.drawImage(image,sx,sy,w,h,x+stride/2+left,y+selenaRaster.foot+top,w,h);
              }else output.putImageData(spriteFrame(actor,clip,frame,group[column]),x,y);
            }
            exportStatus.textContent=`Generant ${++completed} de ${total} files…`;
            await new Promise(requestAnimationFrame);
          }
          const blob=await new Promise(resolve=>sheet.toBlob(resolve,'image/png'));
          if(!blob) throw new Error('No s’ha pogut codificar el PNG.');
          files.push({name:`orbita-pixel-${actor}-${clip}-${angleLabel(group[0])}-${angleLabel(group.at(-1))}-f${first+1}-${last}.png`,blob});
        }
      }
    }
    const multiple=files.length>1;
    const blob=multiple ? await zipSheets(files) : files[0].blob;
    signal.throwIfAborted();
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;
    const range=all ? (isSelena || bruna ? 'totes-les-vistes' : '360') : `${angleLabel(views[0][0])}-${angleLabel(views[0].at(-1))}`;
    link.download=multiple ? `${base}-${range}.zip` : files[0].name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30_000);
    exportStatus.textContent=`${total*views[0].length} imatges · ${files.length} PNG`;
  } catch(error) {
    if(!signal.aborted) exportStatus.textContent=error.message;
  } finally {
    exportButton.disabled=false;
    exportJob=null;
  }
});
