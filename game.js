'use strict';

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const turn = angle => (angle % TAU + TAU) % TAU;
const approach = (value, goal, response, dt) => goal + (value - goal) * Math.exp(-response * dt);
const canvas = document.querySelector('#scene');
const ctx = canvas.getContext('2d', {alpha: false});
const telemetry = document.querySelector('#telemetry');
const frameCounts = {idle: 6, walk: 12, run: 14, jump: 12};
const names = {idle: 'Repòs', walk: 'Caminar', run: 'Córrer', jump: 'Saltar'};
const spriteWidth = 44;
const spriteHeight = 64;
const spriteScale = 24;
const spriteFoot = 56;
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

function model(action, frame) {
  const boxes = [];
  const phase = frame * TAU / frameCounts[action];
  const step = Math.sin(phase);
  const pace = action === 'run' ? 1 : action === 'walk' ? .58 : 0;
  const airborne = action === 'jump';
  const progress = frame / (frameCounts.jump - 1);
  const lift = airborne ? Math.sin(progress * Math.PI) : 0;
  const compress = airborne ? (1 - lift) * .08 : 0;
  const bob = pace ? Math.abs(Math.cos(phase)) * .075 * pace : .022 * step;
  const hip = .91 + bob - compress;
  const rust = 0xd46a39, amber = 0xf5ab5f, brown = 0x823e36;
  const navy = 0x34465b, dark = 0x253041, boots = 0x202732;
  const skin = 0xd59972, cyan = 0x83e4dc, glass = 0x275d68;
  const strap = 0x303641, gold = 0xe9bb74;
  const slope = action === 'run' ? .16 : .04;
  function box(x, y, z, w, h, d, color, transform = ([px, py, pz]) => [px, py, pz]) {
    boxes.push({color, points: [
      [-1,-1,-1], [1,-1,-1], [1,1,-1], [-1,1,-1],
      [-1,-1,1], [1,-1,1], [1,1,1], [-1,1,1]
    ].map(([dx, dy, dz]) => transform([x + dx*w/2, y + dy*h/2, z + dz*d/2]))});
  }
  function segment(start, end, w, d, color, decorate) {
    const [x, y, z] = start;
    const [ex, ey, ez] = end;
    const length = Math.hypot(ey - y, ez - z);
    const upY = (y - ey) / length, upZ = (z - ez) / length;
    const transform = ([px, py, pz]) => [x + px, y + py*upY - pz*upZ, z + py*upZ + pz*upY];
    box(0, -length/2, 0, w, length+.035, d, color, transform);
    decorate?.(length, transform);
  }
  for (const side of [-1, 1]) {
    const x = side * .143;
    const stride = step * side * pace;
    const tuck = airborne ? lift * (side === 1 ? .24 : .12) : 0;
    const footY = airborne ? .105 + tuck : .09 + Math.max(0, Math.cos(phase) * side) * .22 * pace;
    const footZ = airborne ? lift * side * .25 : stride * .55;
    const knee = [x, (hip + footY)/2, footZ*.49 + .08 + tuck*.65];
    segment([x, hip+.03, 0], knee, .225, .275, navy, (len, local) => {
      box(side*.11, -len*.47, -.015, .063,.19,.17, dark, local);
      box(side*.147, -len*.39, -.006, .017,.038,.088, gold, local);
    });
    segment(knee, [x, footY+.037, footZ], .191, .221, dark, (len, local) => {
      box(0,-len*.22,.112,.14,.126,.042,navy,local);
    });
    box(x,footY,footZ+.048,.212,.145,.34,boots);
    box(x,footY-.052,footZ+.054,.222,.046,.358,0x61554a);
    box(x,footY+.033,footZ+.16,.16,.042,.092,0x515d61);
  }
  const body = ([x,y,z]) => [x, hip+y, z+y*slope];
  const torso = (x,y,z,w,h,d,c) => box(x,y,z,w,h,d,c,body);
  torso(0,.055,0,.52,.19,.34,brown);
  torso(0,.27,0,.56,.42,.38,rust);
  torso(0,.44,-.002,.61,.187,.365,amber);
  torso(0,.122,.196,.53,.056,.036,strap);
  torso(0,.123,.22,.117,.075,.045,gold);
  torso(.014,.305,.204,.039,.32,.045,brown);
  torso(-.155,.24,.197,.15,.13,.037,amber);
  torso(.152,.343,.199,.105,.058,.04,gold);
  torso(0,.35,-.235,.374,.34,.16,0x424c50);
  torso(0,.39,-.324,.284,.19,.04,0x556168);
  torso(0,.235,-.326,.271,.045,.037,gold);
  torso(-.155,.428,-.288,.104,.178,.106,0x498b88);
  torso(.197,.31,-.275,.065,.24,.125,brown);
  for (const side of [-1,1]) {
    const x = side*.355;
    const armSwing = -step*side*pace;
    const shoulder = [x, hip+.43, .03];
    const elbow = [x+side*(.028 + lift*.1), hip+.235+lift*.19, armSwing*.27 - .043];
    const hand = [elbow[0]+side*lift*.04, hip+.035+lift*.38+(pace===1 ? .072 : 0), armSwing*.41+.08+lift*.17];
    segment(shoulder, elbow,.18,.212,rust,(len,local) => {
      box(0,-len*.22,-.011,.201,.115,.232,amber,local);
    });
    segment(elbow,hand,.153,.17,rust,(len,local) => {
      box(0,-len*.78,.01,.16,.088,.177,brown,local);
      box(0,-len,.012,.145,.125,.154,strap,local);
    });
  }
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
  return boxes;
}

function rasterTriangle(bytes, depth, [ax, ay, az], [bx, by, bz], [cx, cy, cz], color, light) {
  const determinant = (by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
  if (Math.abs(determinant) < .001) return;
  const minX = Math.max(0, Math.floor(Math.min(ax,bx,cx)));
  const maxX = Math.min(spriteWidth-1, Math.ceil(Math.max(ax,bx,cx)));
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
      const i = y*spriteWidth+x;
      if (z <= depth[i]) continue;
      depth[i] = z;
      bytes[i*4] = r;
      bytes[i*4+1] = g;
      bytes[i*4+2] = b;
      bytes[i*4+3] = 255;
    }
  }
}

const poses = Object.fromEntries(Object.entries(frameCounts).map(([state,count]) =>
  [state, Array.from({length:count}, (_,i) => model(state,i))]));
function spriteFrame(action, frame, angle) {
  const a = angle*RAD;
  const sin = Math.sin(a), cos = Math.cos(a);
  const image = new ImageData(spriteWidth,spriteHeight);
  const depth = new Float32Array(spriteWidth*spriteHeight).fill(-Infinity);
  for (const {color, points} of poses[action][frame]) {
    const projected = points.map(([x,y,z]) => {
      const forward = x*sin+z*cos;
      return [spriteWidth/2+(x*cos-z*sin)*spriteScale,
        spriteFoot-(y*cosPitch-forward*sinPitch)*spriteScale,
        forward*cosPitch+y*sinPitch];
    });
    for (const {indices, light} of faces) {
      const [a,b,c,d] = indices.map(index => projected[index]);
      // Only draw front-facing triangles in image coordinates.
      if ((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]) >= 0) continue;
      rasterTriangle(image.data,depth,a,b,c,color,light);
      rasterTriangle(image.data,depth,a,c,d,color,light);
    }
  }
  const outlined = new ImageData(spriteWidth,spriteHeight);
  for (let y=1;y<spriteHeight-1;y++) {
    for (let x=1;x<spriteWidth-1;x++) {
      const i = (y*spriteWidth+x)*4;
      if (image.data[i+3]) {
        outlined.data[i]=image.data[i];
        outlined.data[i+1]=image.data[i+1];
        outlined.data[i+2]=image.data[i+2];
        outlined.data[i+3]=255;
        continue;
      }
      if (image.data[i-1] || image.data[i+7] || image.data[i+3-spriteWidth*4] || image.data[i+3+spriteWidth*4]) {
        outlined.data.set([25,26,34,255],i);
      }
    }
  }
  return outlined;
}

function sprite(action, frame, angle) {
  const key = `${action}/${frame}/${angle}`;
  if (sprites.has(key)) {
    const hit = sprites.get(key);
    sprites.delete(key);
    sprites.set(key,hit);
    return hit;
  }
  const surface = document.createElement('canvas');
  surface.width = spriteWidth;
  surface.height = spriteHeight;
  surface.getContext('2d').putImageData(spriteFrame(action,frame,angle),0,0);
  if (sprites.size >= 420) sprites.delete(sprites.keys().next().value);
  sprites.set(key,surface);
  return surface;
}

const player = {x:0,z:0,y:0,vy:0,vx:0,vz:0,facing:0,state:'idle',clock:0,jumpClock:0};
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
  const frame = state==='jump'
    ? clamp(Math.floor(player.jumpClock/.73*count),0,count-1)
    : Math.floor(player.clock/pace*count)%count;
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(sprite(state,frame,angle),Math.round(x-spriteWidth*pixels/2),
    Math.round(y-spriteFoot*pixels),Math.round(spriteWidth*pixels),Math.round(spriteHeight*pixels));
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
  'KeyQ','KeyE','Space','ShiftLeft','ShiftRight']);
const dialog=document.querySelector('#sprites');
const runButton=document.querySelector('#run');
const jumpButton=document.querySelector('#jump');
let jumpRequested=false, runPointer=null, drag=null;
function resetInput() {
  keys.clear();
  movement.reset();
  orbit.reset();
  runPointer=null;
  runButton.dataset.held='false';
  jumpButton.dataset.held='false';
  jumpRequested=false;
  drag=null;
}
addEventListener('blur',resetInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden) resetInput();});
addEventListener('keydown',event=>{
  if(dialog.open || !supported.has(event.code) || event.ctrlKey || event.metaKey || event.altKey ||
    event.target instanceof HTMLButtonElement) return;
  event.preventDefault();
  keys.add(event.code);
  if (event.code==='Space'&&!event.repeat) jumpRequested=true;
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
jumpButton.addEventListener('pointerdown',event=>{
  if(event.button!==0) return;
  jumpButton.setPointerCapture(event.pointerId);
  jumpButton.dataset.held='true';
  jumpRequested=true;
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) {
  jumpButton.addEventListener(type,()=>{jumpButton.dataset.held='false';});
}
jumpButton.addEventListener('click',event=>{if(event.detail===0) jumpRequested=true;});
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
  const speed=(run ? 6.2 : 2.75)*clamp((strength-.09)/.91,0,1);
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
  if (speed) {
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
  const state=player.y>0 ? 'jump' : velocity>3.15 ? 'run' : velocity>.14 ? 'walk' : 'idle';
  if (state!==player.state) player.clock=0;
  player.state=state;
  player.clock+=dt;
}

let last;
function loop(now) {
  const dt=clamp((now-(last??now))/1000,0,.05);
  last=now;
  if(!dialog.open) simulate(dt);
  placeCamera();
  drawRoom();
  drawPlayer();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

const status=document.querySelector('#exportStatus');
const exportButton=document.querySelector('#exportSprites');
document.querySelector('#openSprites').addEventListener('click',()=>{
  resetInput();
  dialog.showModal();
});

exportButton.addEventListener('click',async()=>{
  const action=document.querySelector('#action').value;
  const count=frameCounts[action];
  const columnsPerRow=90;
  const rowsPerFrame=4;
  const sheet=document.createElement('canvas');
  sheet.width=columnsPerRow*spriteWidth;
  sheet.height=count*rowsPerFrame*spriteHeight;
  const output=sheet.getContext('2d');
  exportButton.disabled=true;
  try {
    for (let frame=0;frame<count;frame++) {
      for(let row=0;row<rowsPerFrame;row++) {
        for (let column=0;column<columnsPerRow;column++) {
          const angle=row*columnsPerRow+column;
          output.putImageData(spriteFrame(action,frame,angle),column*spriteWidth,
            (frame*rowsPerFrame+row)*spriteHeight);
        }
        status.textContent=`Generant ${frame*rowsPerFrame+row+1} de ${count*rowsPerFrame} files…`;
        await new Promise(requestAnimationFrame);
      }
    }
    const blob=await new Promise(resolve=>sheet.toBlob(resolve,'image/png'));
    if(!blob) throw new Error('No s’ha pogut codificar el PNG.');
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;
    link.download=`orbita-pixel-${action}-360.png`;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30_000);
    status.textContent=`${count*360} imatges · ${sheet.width} × ${sheet.height} píxels`;
  } catch (error) {
    status.textContent=error.message;
  } finally {
    exportButton.disabled=false;
  }
});
