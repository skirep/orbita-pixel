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
const spriteWidth = 132;
const attackWidth = 240;
const spriteHeight = 192;
const spriteScale = 72;
const spriteFoot = 161;
const attackDuration = .57;
const actors = {explorador: 'Explorador', exploradora: 'Exploradora'};
const spriteSize = action => action === 'attack' ? attackWidth : spriteWidth;
const pitch = 0.22;
const sinPitch = Math.sin(pitch);
const cosPitch = Math.cos(pitch);
const sprites = new Map();
const room = {halfX: 17, halfZ: 14, height: 7.2};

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

function model(actor, action, frame) {
  const female = actor === 'exploradora';
  const attack = action === 'attack';
  const swing = frame / (frameCounts.attack - 1);
  const wind = Math.sin(clamp(swing/.29,0,1)*Math.PI/2);
  const cut = Math.pow(clamp((swing-.29)/.29,0,1),.82);
  const recover = clamp((swing-.62)/.38,0,1);
  const strike = attack ? Math.sin(Math.PI*swing) : 0;
  const bodyYaw = attack ? (.42*wind-1.07*cut)*(1-recover) : 0;
  const spin = ([x,y,z]) => [x*Math.cos(bodyYaw)+z*Math.sin(bodyYaw), y,
    z*Math.cos(bodyYaw)-x*Math.sin(bodyYaw)];
  const boxes = [];
  const phase = frame * TAU / frameCounts[action];
  const step = Math.sin(phase);
  const pace = action === 'run' ? 1 : action === 'walk' ? .58 : 0;
  const airborne = action === 'jump';
  const progress = frame / (frameCounts.jump - 1);
  const lift = airborne ? Math.sin(progress * Math.PI) : 0;
  const compress = airborne ? (1 - lift) * .08 : 0;
  const bob = pace ? Math.abs(Math.cos(phase)) * .075 * pace : .022 * step;
  const hip = .91 + bob - compress - strike*.085;
  const rust = female ? 0x398789 : 0xd46a39;
  const amber = female ? 0x74c4be : 0xf5ab5f;
  const brown = female ? 0x23505b : 0x823e36;
  const navy = 0x34465b, dark = 0x253041, boots = 0x202732;
  const skin = female ? 0xda9a78 : 0xd59972, cyan = 0x83e4dc, glass = 0x275d68;
  const strap = 0x303641, gold = 0xe9bb74;
  const slope = action === 'run' ? .16 : .04;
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
    box(0, -length/2, 0, w, length+.035, d, color, transform);
    decorate?.(length, transform);
  }
  function shaped(rings,color,transform,topCurve=()=>0,sides=12) {
    const points = rings.flatMap(([y,rx,rz,z=0], ring) => Array.from({length:sides},(_,i)=>{
      const a = i*TAU/sides;
      return transform([Math.cos(a)*rx,y+(ring===rings.length-1 ? topCurve(a) : 0),
        z+Math.sin(a)*rz]);
    }));
    const surfaces = [];
    for (let ring=0;ring<rings.length-1;ring++) {
      for (let i=0;i<sides;i++) {
        const a=ring*sides+i,b=ring*sides+(i+1)%sides;
        const light=.89+Math.sin((i+.5)*TAU/sides)*.13-Math.cos((i+.5)*TAU/sides)*.105+ring*.065;
        surfaces.push({indices:[b,a,a+sides,b+sides],light});
      }
    }
    boxes.push({color,points,surfaces});
  }
  function sword(hand, direction) {
    const local = basis(hand,direction);
    box(0,-.04,0,.069,.23,.067,0x4b3536,local);
    box(0,-.164,0,.091,.049,.088,0xd89b59,local);
    box(0,.09,0,.282,.047,.087,gold,local);
    box(0,.1,0,.094,.063,.10,0xffda8f,local);
    for (const side of [-1,1]) {
      box(side*.129,.076,0,.049,.072,.074,0x9e633e,local);
      box(0,-.111+side*.036,0,.073,.014,.071,0x92715a,local);
    }
    shaped([[.112,.064,.024],[.167,.076,.027],[.685,.051,.019],[.83,.001,.001]],
      0x9cbecb,local,()=>0,4);
    box(0,.408,0,.025,.491,.055,0xd9f4ec,local);
  }
  for (const side of [-1, 1]) {
    const x = side * (female ? .152 : .143);
    const stride = step * side * pace;
    const tuck = airborne ? lift * (side === 1 ? .24 : .12) : 0;
    const footY = airborne ? .105 + tuck : .09 + Math.max(0, Math.cos(phase) * side) * .22 * pace;
    const footZ = airborne ? lift * side * .25 : stride * .55 + strike * side * .24;
    const knee = [x, (hip + footY)/2, footZ*.49 + .08 + tuck*.65];
    segment([x, hip+.03, 0], knee, .225, .275, navy, (len, local) => {
      box(side*.11, -len*.47, -.015, .063,.19,.17, dark, local);
      box(side*.147, -len*.39, -.006, .017,.038,.088, gold, local);
    });
    segment(knee, [x, footY+.037, footZ], .191, .221, dark, (len, local) => {
      box(0,-len*.22,.112,.14,.126,.042,navy,local);
      box(0,-len*.23,.137,.117,.021,.022,female ? amber : 0x607383,local);
      box(0,-len*.30,.135,.109,.016,.017,0x24303a,local);
    });
    box(x,footY,footZ+.048,.212,.145,.34,boots);
    box(x,footY-.052,footZ+.054,.222,.046,.358,0x61554a);
    box(x,footY+.033,footZ+.16,.16,.042,.092,0x515d61);
    box(x,footY+.075,footZ+.071,.16,.021,.025,gold);
    box(x,footY+.068,footZ+.118,.13,.016,.015,0x849192);
  }
  const body = ([x,y,z]) => spin([x, hip+y, z+y*slope]);
  const torso = (x,y,z,w,h,d,c) => box(x,y,z,w,h,d,c,body);
  torso(0,.055,0,female ? .54 : .52,.19,.34,brown);
  if (female) {
    shaped([[.105,.22,.16],[.205,.193,.145],[.285,.224,.205,.027],
      [.382,.261,.235,.045],[.434,.227,.198,.028]],rust,body,a=>.047*(1-Math.max(0,Math.sin(a))**6));
    shaped([[.26,.215,.184,.016],[.38,.237,.21,.043],[.46,.205,.175,.025],
      [.514,.137,.128,.002],[.55,.082,.084]],skin,body);
    for (const side of [-1,1]) {
      const start=[side*.185,.47,.165];
      const end=[side*.129,.527,.0];
      segment(body(start),body(end),.059,.033,rust,(len,local)=>{
        box(0,-len*.35,0,.041,.043,.049,gold,local);
      });
      torso(side*.152,.14,.167,.074,.043,.046,gold);
      torso(side*.156,.324,.237,.071,.016,.03,amber);
    }
    torso(0,.12,.165,.435,.048,.044,strap);
    torso(0,.132,.195,.101,.058,.038,gold);
    torso(0,.445,.204,.028,.04,.024,gold);
  } else {
    torso(0,.27,0,.56,.42,.38,rust);
    torso(0,.44,-.002,.61,.187,.365,amber);
    torso(0,.122,.196,.53,.056,.036,strap);
    torso(0,.123,.22,.117,.075,.045,gold);
    torso(.014,.305,.204,.039,.32,.045,brown);
    torso(.014,.3,.228,.013,.29,.014,0xc48663);
    torso(.014,.381,.241,.028,.045,.021,gold);
    torso(-.155,.24,.197,.15,.13,.037,amber);
    torso(-.155,.279,.223,.122,.021,.013,brown);
    torso(.152,.343,.199,.105,.058,.04,gold);
    torso(.152,.347,.223,.072,.017,.012,brown);
  }
  torso(0,.35,-.235,.374,.34,.16,0x424c50);
  torso(0,.39,-.324,.284,.19,.04,0x556168);
  torso(0,.235,-.326,.271,.045,.037,gold);
  torso(-.155,.428,-.288,.104,.178,.106,0x498b88);
  torso(.197,.31,-.275,.065,.24,.125,brown);
  for (const side of [-1,1]) {
    const armed = side === 1;
    const x = side*(female ? .295 : .355);
    const armSwing = -step*side*pace*(armed ? .6 : 1);
    const shoulder = [x, hip+.43, .03];
    const elbow = [x+side*(.028 + lift*.1), hip+.235+lift*.19, armSwing*.27 - .043];
    const hand = [elbow[0]+side*lift*.04, hip+.045+lift*.28+(pace===1 ? .072 : 0), armSwing*.31+.11+lift*.14];
    let bladeDirection = [.09,.86,.26];
    if (attack && armed) {
      const sweep = (1.87*wind-3.31*cut)*(1-recover);
      const reach = strike*.49;
      elbow[0] = x+(Math.sin(sweep)*.24+.045)*strike;
      elbow[1] += strike*.10;
      elbow[2] += Math.cos(sweep)*strike*.21;
      hand[0] = x+Math.sin(sweep)*reach;
      hand[1] += strike*(.36-.14*cut);
      hand[2] += Math.cos(sweep)*reach;
      bladeDirection = [Math.sin(sweep)*strike, .88-.81*strike, .26+Math.cos(sweep)*strike];
    }
    segment(spin(shoulder),spin(elbow),female ? .135 : .18,.19,female ? skin : rust,(len,local) => {
      box(0,-len*.15,-.011,female ? .15 : .201,.115,.211,amber,local);
      box(0,-len*.18,.105,.108,.019,.014,brown,local);
    });
    segment(spin(elbow),spin(hand),.137,.15,female ? skin : rust,(len,local) => {
      box(0,-len*.78,.01,.16,.105,.162,brown,local);
      box(0,-len*.75,.09,.098,.025,.016,gold,local);
      box(0,-len,.012,.142,.115,.145,strap,local);
    });
    if (armed) sword(spin(hand),spin(bladeDirection));
  }
  if (female) {
    const hair=0x71352c, highlight=0xb76542;
    shaped([[.54,.08,.09],[.59,.144,.129,.036],[.68,.192,.16,.022],
      [.785,.195,.17,.016],[.85,.153,.15],[.867,.06,.074]],skin,body);
    shaped([[.722,.208,.18,-.01],[.84,.217,.19,-.018],[.926,.147,.144,-.008],
      [.947,.027,.035]],hair,body);
    torso(.145,.779,.136,.107,.163,.101,hair);
    torso(.085,.872,.172,.13,.043,.055,highlight);
    torso(-.02,.901,.153,.135,.025,.041,0x985032);
    torso(-.173,.745,-.036,.084,.231,.266,hair);
    torso(.157,.727,-.118,.11,.245,.164,hair);
    torso(0,.817,-.21,.17,.122,.144,gold);
    for (let i=0;i<6;i++) {
      const t=i/5;
      torso(.017+Math.sin(i*1.55)*.023+t*.046,.784-t*.43,-.257-t*(.18+pace*.15)-lift*t*.13,
        .16-t*.051,.113,.129,i%2 ? hair : 0x824130);
    }
    torso(.074,.338,-.452-pace*.15-lift*.13,.094,.031,.083,gold);
    for (const side of [-1,1]) {
      torso(side*.078,.73,.164,.074,.023,.029,hair);
      torso(side*.077,.695,.18,.078,.025,.029,0x382934);
      torso(side*.068,.692,.197,.034,.016,.013,0x80c9bc);
      torso(side*.071,.697,.205,.013,.008,.009,0xf0eaed);
      torso(side*.172,.653,.083,.041,.046,.051,0xd79663);
      torso(side*.186,.606,.09,.026,.056,.023,gold);
    }
    torso(0,.652,.186,.052,.05,.053,0xe1a484);
    torso(0,.605,.17,.068,.019,.031,0x9d5456);
    torso(.009,.6,.19,.035,.009,.012,0xd6867d);
  } else {
    torso(0,.526,.021,.38,.102,.317,0x418988);
    torso(-.129,.475,-.235-lift*.036,.091,.102,.167,0x50a8a0);
    torso(0,.695,.021,.399,.299,.349,skin);
    torso(0,.783,-.006,.49,.223,.43,0x422c2c);
    torso(0,.871,-.014,.415,.093,.396,0x674434);
    torso(-.112,.911,.017,.192,.062,.238,0x865238);
    torso(.123,.821,.175,.207,.126,.09,0x674434);
    torso(0,.703,.214,.462,.126,.098,strap);
    torso(-.115,.711,.27,.167,.087,.049,glass);
    torso(.115,.711,.27,.167,.087,.049,glass);
    torso(-.136,.731,.298,.119,.034,.022,cyan);
    torso(.095,.731,.298,.119,.034,.022,cyan);
    torso(0,.651,.204,.087,.064,.096,skin);
    torso(0,.603,.204,.117,.023,.025,0x693e37);
    torso(-.223,.717,.031,.072,.107,.119,gold);
    torso(.223,.717,.031,.072,.107,.119,gold);
    torso(-.17,.825,-.05,.041,.092,.319,0x754e3b);
    torso(-.103,.937,.032,.121,.022,.208,0x9b6243);
    torso(.13,.882,.141,.117,.021,.072,0x906044);
    torso(0,.697,.306,.048,.038,.022,0x577b7d);
    torso(-.145,.717,.305,.035,.054,.019,0xabfff2);
    torso(.087,.717,.305,.022,.049,.019,0xb6f7e9);
    torso(.134,.606,.165,.052,.049,.035,0xa86755);
  }
  return boxes;
}

function rasterTriangle(bytes, depth, stride, [ax, ay, az], [bx, by, bz], [cx, cy, cz], color, light) {
  const determinant = (by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
  if (Math.abs(determinant) < .001) return;
  const minX = Math.max(0, Math.floor(Math.min(ax,bx,cx)));
  const maxX = Math.min(stride-1, Math.ceil(Math.max(ax,bx,cx)));
  const minY = Math.max(0, Math.floor(Math.min(ay,by,cy)));
  const maxY = Math.min(spriteHeight-1, Math.ceil(Math.max(ay,by,cy)));
  const r = ((color >> 16) & 255) * light;
  const g = ((color >> 8) & 255) * light;
  const b = (color & 255) * light;
  for (let y=minY; y<=maxY; y++) {
    for (let x=minX; x<=maxX; x++) {
      const u = ((by-cy)*(x+.5-cx)+(cx-bx)*(y+.5-cy))/determinant;
      const v = ((cy-ay)*(x+.5-cx)+(ax-cx)*(y+.5-cy))/determinant;
      const w = 1-u-v;
      if (Math.min(u,v,w) < -1e-5) continue;
      const z = az*u+bz*v+cz*w;
      const i = y*stride+x;
      if (z <= depth[i]) continue;
      depth[i] = z;
      bytes[i*4] = r;
      bytes[i*4+1] = g;
      bytes[i*4+2] = b;
      bytes[i*4+3] = 255;
    }
  }
}

const poses = Object.fromEntries(Object.keys(actors).map(actor => [actor,
  Object.fromEntries(Object.entries(frameCounts).map(([state,count]) =>
    [state,Array.from({length:count},(_,i)=>model(actor,state,i))]))]));
function spriteFrame(actor, action, frame, angle) {
  const stride = spriteSize(action);
  const a = angle*RAD;
  const sin = Math.sin(a), cos = Math.cos(a);
  const image = new ImageData(stride,spriteHeight);
  const depth = new Float32Array(stride*spriteHeight).fill(-Infinity);
  for (const {color,points,surfaces} of poses[actor][action][frame]) {
    const projected = points.map(([x,y,z]) => {
      const forward = x*sin+z*cos;
      return [stride/2+(x*cos-z*sin)*spriteScale,
        spriteFoot-(y*cosPitch-forward*sinPitch)*spriteScale,
        forward*cosPitch+y*sinPitch];
    });
    for (const {indices, light} of surfaces) {
      const [a,b,c,d] = indices.map(index => projected[index]);
      // Only draw front-facing triangles in image coordinates.
      if ((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]) >= 0) continue;
      rasterTriangle(image.data,depth,stride,a,b,c,color,light);
      rasterTriangle(image.data,depth,stride,a,c,d,color,light);
    }
  }
  const outlined = new ImageData(stride,spriteHeight);
  for (let y=1;y<spriteHeight-1;y++) {
    for (let x=1;x<stride-1;x++) {
      const i = (y*stride+x)*4;
      if (image.data[i+3]) {
        outlined.data[i]=image.data[i];
        outlined.data[i+1]=image.data[i+1];
        outlined.data[i+2]=image.data[i+2];
        outlined.data[i+3]=255;
        continue;
      }
      if (image.data[i-1] || image.data[i+7] || image.data[i+3-stride*4] || image.data[i+3+stride*4]) {
        outlined.data.set([25,26,34,255],i);
      }
    }
  }
  return outlined;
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
  surface.width = spriteSize(action);
  surface.height = spriteHeight;
  surface.getContext('2d').putImageData(spriteFrame(actor,action,frame,angle),0,0);
  if (sprites.size >= 150) sprites.delete(sprites.keys().next().value);
  sprites.set(key,surface);
  return surface;
}

const player = {x:0,z:0,y:0,vy:0,vx:0,vz:0,facing:0,state:'idle',clock:0,jumpClock:0,attackClock:attackDuration,actor:'explorador'};
const camera = {x:0,y:0,z:0,theta:.63,distance:5.2,zoom:5.2,focal:1};
let sinCam, cosCam, centerX, centerY;
const decor = [];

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

function line(first,last) {
  let a = view(first), b = view(last);
  if (a[2]<near && b[2]<near) return;
  if (a[2]<near) a = intersect(a,b);
  if (b[2]<near) b = intersect(b,a);
  ctx.moveTo(...project(a));
  ctx.lineTo(...project(b));
}

function tile(x1,z1,x2,z2,color,y=0) {
  polygon([[x1,y,z1],[x2,y,z1],[x2,y,z2],[x1,y,z2]],color);
}

const walls = [
  {start:[-room.halfX,-room.halfZ], along:[1,0], length:room.halfX*2},
  {start:[room.halfX,-room.halfZ], along:[0,1], length:room.halfZ*2},
  {start:[room.halfX,room.halfZ], along:[-1,0], length:room.halfX*2},
  {start:[-room.halfX,room.halfZ], along:[0,-1], length:room.halfZ*2}
];
for (const wall of walls) {
  const {start:[x,z], along:[dx,dz],length} = wall;
  function panel(pairs,color) {
    decor.push({points:pairs.map(([u,y]) => [x+u*dx,y,z+u*dz]),color});
  }
  function rect(left,bottom,right,top,color) {
    panel([[left,bottom],[right,bottom],[right,top],[left,top]],color);
  }
  rect(0,0,length,room.height,'#565653');
  rect(0,0,length,1.1,'#303a3d');
  rect(0,1.08,length,1.23,'#1d292d');
  rect(0,1.23,length,1.29,'#9b724e');
  rect(0,5.68,length,room.height,'#30383a');
  rect(0,5.55,length,5.71,'#252e31');
  rect(0,5.48,length,5.54,'#a57d54');
  rect(0,6.3,length,6.37,'#414a49');
  const bays = Math.round(length/5);
  const stride = length/bays;
  for (let i=0;i<bays;i++) {
    const left = i*stride, right = left+stride, mid=(left+right)/2;
    rect(left+.13,1.5,right-.13,5.38,i%2 ? '#595450' : '#514e48');
    rect(left+.16,1.5,right-.16,1.58,'#65635a');
    rect(left+.05,0,left+.15,5.55,'#262f33');
    rect(left+.15,0,left+.20,5.49,'#777168');
    if (i%2===0) {
      rect(left+.50,2.73,right-.50,4.91,'#2a393e');
      rect(left+.56,2.82,right-.56,4.82,'#35545c');
      rect(left+.63,2.95,right-.63,4.21,'#486970');
      panel([[left+.63,3.15],[mid,3.7],[right-.63,3.34],[right-.63,2.95],[left+.63,2.95]],'#36515b');
      rect(left+.74,4.52,right-.74,4.64,'#7eaaa8');
      rect(mid-.06,2.77,mid+.06,4.88,'#253439');
      rect(left+.49,2.73,right-.49,2.83,'#8c7861');
      rect(left+.85,2.41,left+1.27,2.46,'#c49156');
    } else {
      rect(mid-.7,2.3,mid+.7,4.78,'#60564d');
      rect(mid-.62,2.4,mid+.62,4.67,'#363d3d');
      for (let j=0;j<7;j++) {
        rect(mid-.48,2.63+j*.253,mid+.48,2.71+j*.253,'#596361');
      }
    }
    rect(left+.31,5.20,right-.31,5.39,'#5e5143');
    rect(left+.43,5.27,right-.43,5.33,'#f0c68c');
    rect(left+.48,.35,right-.48,.41,'#506267');
  }
}

const floorDetails = [];
for (let x=-16;x<16;x+=2) {
  for (let z=-14;z<14;z+=2) {
    const index = (x*x*9+z*z*17+Math.abs(x*z)*11)%13;
    if ((index%3)!==0) continue;
    const color = index<6 ? '#38454a' : '#414d50';
    floorDetails.push([x+.024,z+.021,x+1.975,z+1.974,color]);
  }
}

const guide = [];
for (let i=0;i<48;i++) {
  const a=i*TAU/48;
  const b=a+.034;
  for (const [r1,r2,color] of [[3.12,3.18,'#ad8c64'],[2.89,2.925,'#647373']]) {
    guide.push({points:[[r1*Math.sin(a),0,r1*Math.cos(a)],[r2*Math.sin(a),0,r2*Math.cos(a)],
      [r2*Math.sin(b),0,r2*Math.cos(b)],[r1*Math.sin(b),0,r1*Math.cos(b)]],color});
  }
}
function drawRoom() {
  const {halfX:x,halfZ:z,height:h} = room;
  ctx.fillStyle='#333b3e';
  ctx.fillRect(0,0,width,height);
  tile(-x,-z,x,z,'#343d3e',h);
  for (let i=-12;i<=12;i+=4) {
    tile(-x,i-.09,x,i+.09,'#283235',h);
    tile(-10,i-.105,-3,i-.16,'#99a49b',h-.01);
    tile(3,i-.105,10,i-.16,'#99a49b',h-.01);
  }
  for (const {points,color} of decor) polygon(points,color);
  tile(-x,-z,x,z,'#3b484c');
  for (const detail of floorDetails) tile(...detail);
  ctx.lineWidth=.7;
  ctx.strokeStyle='#263639';
  ctx.beginPath();
  for (let u=-16;u<=16;u+=2) line([u,0,-z],[u,0,z]);
  for (let v=-12;v<=12;v+=2) line([-x,0,v],[x,0,v]);
  ctx.stroke();
  for (const side of [-1,1]) {
    tile(-x,side*12.9,x,side*13.05,'#a98256');
    tile(side*15.7,-12.9,side*15.85,12.9,'#a98256');
    tile(-10,side*5.95,10,side*6.04,'#596768');
    for (let i=-10;i<10;i+=2) {
      tile(i,side*5.85,i+.37,side*6.15,'#b58c5b');
      tile(side*15.4,i,side*15.68,i+.56,'#bc8551');
      tile(i,side*12.58,i+.56,side*12.85,'#bc8551');
    }
  }
  for (const {points,color} of guide) polygon(points,color);
}

function drawShadow() {
  const ground = view([player.x,0,player.z]);
  if (ground[2]<near) return;
  const [x,y] = project(ground);
  const unit = camera.focal/ground[2];
  const spread = 1+player.y*.13;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(unit*.42*spread,unit*.11*spread);
  const gradient=ctx.createRadialGradient(0,0,.15,0,0,1.35);
  gradient.addColorStop(0,`rgba(13,22,26,${.62-player.y*.16})`);
  gradient.addColorStop(1,'rgba(13,22,26,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(-1.4,-1.4,2.8,2.8);
  ctx.restore();
}

function drawPlayer() {
  drawShadow();
  const position = view([player.x,player.y,player.z]);
  const [x,y] = project(position);
  const pixels = camera.focal/position[2]/spriteScale;
  const angle = Math.round(turn(camera.theta-player.facing)/RAD)%360;
  const state = player.state;
  const count = frameCounts[state];
  const pace = state==='run' ? .48 : state==='walk' ? .76 : 1.7;
  const frame = state==='attack'
    ? clamp(Math.floor(player.attackClock/attackDuration*count),0,count-1)
    : state==='jump'
    ? clamp(Math.floor(player.jumpClock/.73*count),0,count-1)
    : Math.floor(player.clock/pace*count)%count;
  ctx.imageSmoothingEnabled=false;
  const image=sprite(player.actor,state,frame,angle);
  ctx.drawImage(image,Math.round(x-image.width*pixels/2),Math.round(y-spriteFoot*pixels),
    Math.round(image.width*pixels),Math.round(spriteHeight*pixels));
  const label = `${names[state]} · ${String(angle).padStart(3,'0')}°`;
  if (telemetry.value !== label) telemetry.value=label;
}

function placeCamera() {
  sinCam = Math.sin(camera.theta);
  cosCam = Math.cos(camera.theta);
  const allowed = (p,dir,boundary) => Math.abs(dir)<1e-6 ? Infinity
    : (Math.sign(dir)*(boundary-.35)-p)/dir;
  camera.distance = Math.min(camera.zoom,allowed(player.x,sinCam,room.halfX),
    allowed(player.z,cosCam,room.halfZ));
  camera.x=player.x+sinCam*camera.distance;
  camera.z=player.z+cosCam*camera.distance;
  camera.y=1.11+Math.tan(pitch)*camera.distance+player.y*.42;
  camera.focal=Math.max(height*.94,Math.min(width,height)*1.02);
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
const runButton=document.querySelector('#run');
const jumpButton=document.querySelector('#jump');
const attackButton=document.querySelector('#attack');
const character=document.querySelector('#character');
let jumpRequested=false, attackRequested=false, runPointer=null, drag=null;
character.addEventListener('change',()=>{
  if (Object.hasOwn(actors,character.value)) player.actor=character.value;
});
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
addEventListener('blur',resetInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden) resetInput();});
addEventListener('keydown',event=>{
  if(dialog.open || !supported.has(event.code) || event.ctrlKey || event.metaKey || event.altKey ||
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
  const down=(...codes)=>Number(codes.some(code=>keys.has(code)));
  camera.theta=turn(camera.theta+(orbit.input.x*2.5+down('KeyE')*1.9-down('KeyQ')*1.9)*dt);
  camera.zoom=clamp(camera.zoom+orbit.input.y*3.2*dt,3.6,8.3);

  const x=movement.input.x+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft');
  const f=-movement.input.y+down('KeyW','ArrowUp')-down('KeyS','ArrowDown');
  const strength=Math.hypot(x,f);
  const run=runPointer!==null || down('ShiftLeft','ShiftRight') || Math.hypot(movement.input.x,movement.input.y)>.87;
  if(attackRequested && player.attackClock>=attackDuration) player.attackClock=0;
  attackRequested=false;
  player.attackClock=Math.min(attackDuration,player.attackClock+dt);
  const striking=player.attackClock<attackDuration;
  const speed=(striking ? 1.2 : run ? 6.2 : 2.75)*clamp((strength-.09)/.91,0,1);
  const theta=camera.theta;
  const dx=speed ? (x*Math.cos(theta)-f*Math.sin(theta))/strength : 0;
  const dz=speed ? (-x*Math.sin(theta)-f*Math.cos(theta))/strength : 0;
  const momentum=player.y>0 ? 4.5 : 14;
  player.vx=approach(player.vx,dx*speed,momentum,dt);
  player.vz=approach(player.vz,dz*speed,momentum,dt);
  const nextX=player.x+player.vx*dt,nextZ=player.z+player.vz*dt;
  player.x=clamp(nextX,-room.halfX+2.75,room.halfX-2.75);
  player.z=clamp(nextZ,-room.halfZ+2.75,room.halfZ-2.75);
  if(player.x!==nextX) player.vx=0;
  if(player.z!==nextZ) player.vz=0;
  if (speed && (!striking || player.attackClock<.15)) {
    const target=Math.atan2(dx,dz);
    const delta=turn(target-player.facing+Math.PI)-Math.PI;
    player.facing=turn(player.facing+delta*(1-Math.exp(-16*dt)));
  }
  if(jumpRequested && player.y===0 && player.vy===0) {
    player.vy=6.1;
    player.jumpClock=0;
  }
  jumpRequested=false;
  if (player.y>0 || player.vy>0) {
    player.y=Math.max(0,player.y+player.vy*dt-8.35*dt*dt);
    player.vy-=16.7*dt;
    player.jumpClock+=dt;
    if (player.y===0) player.vy=0;
  }
  const velocity=Math.hypot(player.vx,player.vz);
  const state=striking ? 'attack' : player.y>0 ? 'jump' : velocity>3.15 ? 'run' : velocity>.14 ? 'walk' : 'idle';
  if (state!==player.state) player.clock=0;
  player.state=state;
  player.clock+=dt;
}

let last;
function loop(now) {
  const dt=clamp((now-(last??now))/1000,0,.05);
  last=now;
  if(!dialog.open) {
    simulate(dt);
    placeCamera();
    drawRoom();
    drawPlayer();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

const exportStatus=document.querySelector('#exportStatus');
const exportButton=document.querySelector('#exportSprites');
const animationSelect=document.querySelector('#action');
const angles=document.querySelector('#angles');
const anglesPerSheet=15;
let exportJob;
const angleLabel=angle=>String(angle).padStart(3,'0');
for(let angle=0;angle<360;angle+=anglesPerSheet) {
  angles.add(new Option(`${angleLabel(angle)}°–${angleLabel(angle+anglesPerSheet-1)}° (PNG)`,angle));
}

document.querySelector('#openSprites').addEventListener('click',()=>{
  resetInput();
  exportStatus.textContent='';
  dialog.showModal();
});
dialog.addEventListener('close',()=>exportJob?.abort());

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
  const count=frameCounts[action];
  const stride=spriteSize(action);
  const all=angles.value==='all';
  const starts=all ? Array.from({length:360/anglesPerSheet},(_,i)=>i*anglesPerSheet) : [Number(angles.value)];
  const sheet=document.createElement('canvas');
  sheet.width=anglesPerSheet*stride;
  sheet.height=count*spriteHeight;
  const output=sheet.getContext('2d');
  const files=[];
  const base=`orbita-pixel-${actor}-${action}`;
  exportJob=new AbortController();
  const {signal}=exportJob;
  exportButton.disabled=true;
  try {
    let completed=0;
    const total=starts.length*count;
    for(const start of starts) {
      for(let frame=0;frame<count;frame++) {
        signal.throwIfAborted();
        for(let column=0;column<anglesPerSheet;column++) {
          output.putImageData(spriteFrame(actor,action,frame,start+column),
            column*stride,frame*spriteHeight);
        }
        exportStatus.textContent=`Generant ${++completed} de ${total} files…`;
        await new Promise(requestAnimationFrame);
      }
      const blob=await new Promise(resolve=>sheet.toBlob(resolve,'image/png'));
      if(!blob) throw new Error('No s’ha pogut codificar el PNG.');
      files.push({name:`${base}-${angleLabel(start)}-${angleLabel(start+anglesPerSheet-1)}.png`,blob});
    }
    const blob=all ? await zipSheets(files) : files[0].blob;
    signal.throwIfAborted();
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;
    link.download=all ? `${base}-360.zip` : files[0].name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30_000);
    exportStatus.textContent=`${count*starts.length*anglesPerSheet} imatges · ${starts.length} PNG`;
  } catch(error) {
    if(!signal.aborted) exportStatus.textContent=error.message;
  } finally {
    exportButton.disabled=false;
    exportJob=null;
  }
});
