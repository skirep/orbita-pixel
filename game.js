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
const attackDuration = .57;
const actors = {explorador: 'Dàmar', exploradora: 'Iria'};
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

function rasterTriangle(bytes, depth, stride, [ax, ay, az], [bx, by, bz], [cx, cy, cz],
  color, lightA, lightB=lightA, lightC=lightA) {
  const determinant = (by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
  if(determinant > -.001) return;
  const minX = Math.max(0, Math.floor(Math.min(ax,bx,cx)));
  const maxX = Math.min(stride-1, Math.ceil(Math.max(ax,bx,cx)));
  const minY = Math.max(0, Math.floor(Math.min(ay,by,cy)));
  const maxY = Math.min(spriteHeight-1, Math.ceil(Math.max(ay,by,cy)));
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
      const light=Math.round(tone*42)/42;
      const pixel=i*4;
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
  const stride=spriteSize(action);
  const a=angle*RAD;
  const sin=Math.sin(a), cos=Math.cos(a);
  const image=new ImageData(stride,spriteHeight);
  const {data}=image;
  const depth=new Float32Array(stride*spriteHeight).fill(-Infinity);
  for(const {color,points,surfaces,vertexLight} of pose(actor,action,frame)){
    const projected=points.map(([x,y,z])=>{
      const forward=x*sin+z*cos;
      return [stride/2+(x*cos-z*sin)*spriteScale,
        spriteFoot-(y*cosPitch-forward*sinPitch)*spriteScale,forward*cosPitch+y*sinPitch];
    });
    for(const {indices:[a,b,c,d],light} of surfaces){
      const p=projected[a],q=projected[b],r=projected[c],t=projected[d];
      const la=vertexLight?.[a]??light, lb=vertexLight?.[b]??light;
      const lc=vertexLight?.[c]??light, ld=vertexLight?.[d]??light;
      rasterTriangle(data,depth,stride,p,q,r,color,la,lb,lc);
      rasterTriangle(data,depth,stride,p,r,t,color,la,lc,ld);
    }
  }
  for(let y=1;y<spriteHeight-1;y++){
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
  surface.width = spriteSize(action);
  surface.height = spriteHeight;
  surface.getContext('2d').putImageData(spriteFrame(actor,action,frame,angle),0,0);
  if (sprites.size >= 64) sprites.delete(sprites.keys().next().value);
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
const anglesPerSheet=8;
const maxFramesPerSheet=10;
let exportJob;
const angleLabel=angle=>String(angle).padStart(3,'0');
for(let angle=0;angle<360;angle+=anglesPerSheet) {
  angles.add(new Option(`${angleLabel(angle)}°–${angleLabel(angle+anglesPerSheet-1)}°`,angle));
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
  const framesPerSheet=Math.ceil(count/Math.ceil(count/maxFramesPerSheet));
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
      for(let first=0;first<count;first+=framesPerSheet) {
        const last=Math.min(count,first+framesPerSheet);
        sheet.height=(last-first)*spriteHeight;
        for(let frame=first;frame<last;frame++) {
          signal.throwIfAborted();
          for(let column=0;column<anglesPerSheet;column++) {
            output.putImageData(spriteFrame(actor,action,frame,start+column),
              column*stride,(frame-first)*spriteHeight);
          }
          exportStatus.textContent=`Generant ${++completed} de ${total} files…`;
          await new Promise(requestAnimationFrame);
        }
        const blob=await new Promise(resolve=>sheet.toBlob(resolve,'image/png'));
        if(!blob) throw new Error('No s’ha pogut codificar el PNG.');
        files.push({name:`${base}-${angleLabel(start)}-${angleLabel(start+anglesPerSheet-1)}-f${first+1}-${last}.png`,blob});
      }
    }
    const multiple=files.length>1;
    const blob=multiple ? await zipSheets(files) : files[0].blob;
    signal.throwIfAborted();
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;
    const range=all ? '360' : `${angleLabel(starts[0])}-${angleLabel(starts[0]+anglesPerSheet-1)}`;
    link.download=multiple ? `${base}-${range}.zip` : files[0].name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30_000);
    exportStatus.textContent=`${count*starts.length*anglesPerSheet} imatges · ${files.length} PNG`;
  } catch(error) {
    if(!signal.aborted) exportStatus.textContent=error.message;
  } finally {
    exportButton.disabled=false;
    exportJob=null;
  }
});
