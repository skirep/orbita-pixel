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

const meshSurfaces=new Map();
function model(actor, action, frame) {
  const female = actor === 'exploradora';
  const attack = action === 'attack';
  const swing = frame / (frameCounts.attack - 1);
  const wind = Math.sin(clamp(swing/.29,0,1)*Math.PI/2);
  const cut = Math.pow(clamp((swing-.29)/.29,0,1),.82);
  const recover = clamp((swing-.62)/.38,0,1);
  const strike = attack ? Math.sin(Math.PI*swing) : 0;
  const bodyYaw = attack ? (.42*wind-1.07*cut)*(1-recover) : Math.sin(frame*TAU/frameCounts[action])*(action==="run" ? .14 : action==="walk" ? .085 : .014);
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
  const bob = pace ? Math.abs(Math.cos(phase)) * .075 * pace : .009 * step;
  const hip = .91 + bob - compress - strike*.085;
  const rust = female ? 0x366c6a : 0x995233;
  const amber = female ? 0x639d93 : 0xc78351;
  const brown = female ? 0x304b47 : 0x67402e;
  const navy = female ? 0x434b43 : 0x414c56, dark = 0x2c353c, boots = 0x352e2a;
  const skin = female ? 0xbd8061 : 0xa97356;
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
  function sword(hand, direction) {
    const local = basis(hand,direction);
    shaped([[-.17,.03,.026],[-.145,.047,.044],[-.12,.028,.027],[.086,.031,.025]],
      0x6d4b36,local,undefined,8);
    for(let i=0;i<6;i++) box(0,-.117+i*.028,0,.067,.009,.06,0x9b744f,local);
    shaped([[.112,.047,.024],[.184,.063,.028],[.659,.047,.021],[.794,.012,.008],[.835,.0004,.0004]],
      0xaebabe,local,undefined,4);
    box(0,.405,0,.012,.42,.057,0xc5d3da,local);
    sculpt(0,.084,0,.142,.035,.042,0xb48954,local);
    for (const side of [-1,1]) sculpt(side*.119,.061,0,.027,.03,.034,0x896342,local);
  }
  for (const side of [-1, 1]) {
    const x = side * (female ? .152 : .143);
    const stride = step * side * pace;
    const tuck = airborne ? lift * (side === 1 ? .24 : .12) : 0;
    const footY = airborne ? .105 + tuck : .09 + Math.max(0, Math.cos(phase) * side) * .22 * pace;
    const footZ = airborne ? lift * side * .25 : stride * .55 + strike * side * .24;
    const knee = [x, (hip + footY)/2, footZ*.49 + .075 + tuck*.65 + Math.max(0,Math.cos(phase)*side)*pace*.13];
    segment([x, hip+.03, 0], knee, .213, .236, navy, (len, local) => {
      box(side*.093,-len*.49,-.006,.033,.185,.142,dark,local);
      box(side*.113,-len*.29,.003,.019,.034,.143,0x62665b,local);
      for(let j=0;j<5;j++) box(side*.115,-len*.34-j*.024,.071,.009,.012,.008,0x838376,local);
      strip([[side*.091,-len*.11,.053],[side*.11,-len*.42,.068],
        [side*.088,-len*.88,.055]],.012,0x716f60,local);
    });
    segment(knee, [x, footY+.037, footZ], .169, .185, dark, (len, local) => {
      sculpt(0,-len*.15,.085,.07,.071,.03,0x52606a,local);
      for(let j=0;j<3;j++) box(0,-len*.36-j*.06,.075,.128,.019,.032,0x5c5348,local);
      box(.054,-len*.41,.095,.034,.037,.024,0xa3865c,local);
      strip([[-.055,-len*.27,.078],[-.041,-len*.72,.085]],.009,0x737779,local);
    });
    const roll=pace*.36*Math.cos(phase)*side;
    const boot=([px,py,pz])=>[x+px,footY+py*Math.cos(roll)-pz*Math.sin(roll),
      footZ+pz*Math.cos(roll)+py*Math.sin(roll)];
    shaped([[-.075,.081,.164,.059],[-.056,.102,.177,.058],[-.024,.098,.166,.052],
      [.032,.095,.149,.044],[.086,.085,.106,.006],[.117,.074,.079,-.011]],
      boots,boot,undefined,14);
    shaped([[-.075,.087,.16,.058],[-.066,.106,.182,.06],
      [-.043,.106,.179,.06],[-.035,.099,.172,.057]],0x49403a,boot,undefined,14);
    strip([[-.092,-.043,.024],[-.091,-.039,.145],[-.059,-.039,.211],[.059,-.039,.211],
      [.091,-.039,.145],[.092,-.043,.024]],.016,0x8f7961,boot);
    for(let j=0;j<4;j++) box(0,.067-j*.009,.062+j*.025,.109-j*.01,.009,.008,0xb7a08a,boot);
  }
  const body = ([x,y,z]) => spin([x, hip+y, z+y*slope]);
  const torso = (x,y,z,w,h,d,c) => box(x,y,z,w,h,d,c,body);
  shaped([[-.055,.195,.13],[.006,.25,.153],[.088,.248,.167],[.148,.217,.154]],navy,body);
  if (female) {
    const neckline=(angle,ring,count)=>ring>=count-2 ? -.066*Math.max(0,Math.sin(angle))**8 : 0;
    shaped([[.11,.223,.156],[.202,.185,.143],[.275,.205,.174,.018,.013],
      [.313,.229,.193,.043,.048],[.361,.252,.202,.052,.082],
      [.414,.247,.19,.04,.072],[.475,.214,.163,.02,.046]],
      rust,body,neckline,30);
    shaped([[.34,.198,.155,.029,.023],[.42,.222,.177,.035,.058],
      [.451,.22,.173,.029,.048],[.486,.204,.149,.016,.011],
      [.522,.143,.105], [.542,.08,.074]],skin,body,undefined,24);
    for (const side of [-1,1]) {
      strip([[side*.17,.449,.14],[side*.181,.491,.125],
        [side*.153,.519,.039],[side*.149,.512,-.036],[side*.169,.476,-.12]],
        .053,brown,body);
      strip([[side*.014,.409,.205],[side*.063,.417,.229],[side*.096,.431,.228],
        [side*.13,.45,.194],[side*.167,.466,.149]],.012,0x93a38b,body);
      strip([[side*.107,.152,.136],[side*.126,.234,.149],
        [side*.156,.31,.21],[side*.186,.363,.225]],.009,0x819484,body);
      torso(side*.169,.476,.119,.043,.022,.021,gold);
    }
    strip([[0,.527,.078],[-.06,.506,.116],[-.067,.485,.148],[0,.457,.219],
      [.067,.485,.148],[.06,.506,.116],[0,.527,.078]],.007,0xb79364,body);
    sculpt(0,.455,.222,.016,.019,.008,0xcabc88,body);
  } else {
    shaped([[.101,.223,.156],[.158,.209,.156],[.232,.218,.159],[.315,.241,.174],
      [.413,.263,.176],[.487,.247,.157],[.525,.132,.115]],rust,body,undefined,20);
    shaped([[.48,.134,.12],[.507,.133,.12],[.548,.096,.092]],0x435655,body,undefined,14);
    strip([[.007,.142,.157],[.007,.288,.176],[.003,.419,.178],[-.027,.493,.152]],
      .016,0x4d382d,body);
    for(let j=0;j<13;j++) torso(.013,.153+j*.023,.166+Math.sin(j/12*Math.PI)*.016,
      .016,.007,.008,0x9c8b74);
    torso(.008,.431,.188,.019,.028,.012,0xd4a879);
    for (const side of [-1,1]) {
      strip([[side*.13,.19,.127],[side*.147,.24,.148],[side*.157,.293,.143]],
        .015,0x73402c,body);
      strip([[side*.077,.398,.169],[side*.164,.388,.148],[side*.219,.411,.102]],
        .025,0xba805a,body);
    }
    torso(-.113,.338,.159,.081,.033,.024,0xa99571);
    torso(-.106,.338,.174,.041,.012,.009,0x504838);
  }
  shaped([[.105,.246,.166],[.117,.249,.17],[.155,.24,.169]],0x594735,body,undefined,20);
  torso(0,.133,.176,.078,.044,.021,0x9f8160);
  torso(0,.132,.188,.044,.026,.012,0x423728);
  for(const side of [-1,1]) {
    torso(side*.181,.122,.126,.026,.049,.021,0x706956);
    strip([[side*.145,.158,-.125],[side*.212,.284,-.134],
      [side*.22,.432,-.096],[side*.18,.492,-.025],[side*.16,.478,.098]],
      .033,0x574c3b,body);
  }
  const pack=([x,y,z])=>body([x,y+.328,z-.187]);
  shaped([[-.163,.095,.078,-.06],[-.143,.163,.097,-.069],
    [-.089,.177,.103,-.065],[.111,.161,.099,-.062],[.15,.137,.074,-.051],
    [.169,.088,.031,-.044]],female ? 0x4c655a : 0x665c45,pack,undefined,16);
  sculpt(0,-.032,-.153,.123,.106,.028,0x786851,pack);
  strip([[-.097,.035,-.162],[-.064,.05,-.18],[.071,.05,-.176],[.105,.023,-.15]],
    .015,0x514839,pack);
  for(const side of [-1,1]) {
    strip([[side*.096,.127,-.12],[side*.094,.065,-.169],[side*.093,-.047,-.175],
      [side*.084,-.133,-.141]],.026,0x403c30,pack);
    box(side*.094,-.027,-.184,.033,.023,.013,0xa18559,pack);
  }
  for (const side of [-1,1]) {
    const armed = side === 1;
    const x = side*(female ? .247 : .272);
    const armSwing = -step*side*pace*(armed ? .6 : 1);
    const shoulder = [x, hip+.435, .006];
    sculpt(side*(female ? .219 : .232),.441,.0,female ? .086 : .102,.076,.113,
      female ? skin : rust,body);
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
      const sleeve=female ? .075 : .091;
      shaped([[-len*.47,sleeve*.83,.081],[-len*.42,sleeve,.099],
        [-len*.19,sleeve*1.03,.102],[.01,sleeve*.78,.076],[.032,sleeve*.55,.05]],
        female ? 0x578c83 : 0xb46c43,local,undefined,14);
      strip([[-sleeve*.62,-len*.39,.067],[0,-len*.42,.102],[sleeve*.62,-len*.39,.067]],
        .012,brown,local);
      sculpt(0,-len*.14,.094,.043,.023,.013,amber,local);
    });
    segment(spin(elbow),spin(hand),.137,.15,female ? skin : rust,(len,local) => {
      shaped([[-len-.035,.046,.043,.012],[-len-.015,.067,.066,.009],
        [-len+.045,.069,.071,.004],[-len+.092,.056,.059]],strap,local,undefined,12);
      shaped([[-len+.018,.068,.074],[-len+.039,.073,.08],
        [-len+.074,.071,.081],[-len+.087,.067,.073]],brown,local,undefined,12);
      sculpt(.023,-len+.057,.077,.025,.016,.008,0xa88459,local);
      for(let i=0;i<3;i++) sculpt(-.037+i*.033,-len-.003,.064,.012,.018,.009,0x58564c,local);
    });
    if (armed) sword(spin(hand),spin(bladeDirection));
  }
  // Tailored panels follow the shoulder or belt and drape freely below it.
  function cloth(rows, palette, transform, border) {
    const points=[], surfaces=[];
    const columns=8;
    for(let row=0;row<rows.length;row++) {
      const [left,right,ripple]=rows[row];
      for(let j=0;j<=columns;j++) {
        const t=j/columns;
        const wave=Math.sin(t*Math.PI*3.5+.4);
        points.push(transform(left.map((v,k)=>v+(right[k]-v)*t+
          (k===2 ? ripple*wave : k===1 ? -.014*Math.sin(t*Math.PI) : 0))));
      }
    }
    for(let row=0;row<rows.length-1;row++) {
      for(let j=0;j<columns;j++){
        const i=row*(columns+1)+j, next=i+columns+1;
        for(const indices of [[i,i+1,next+1,next],[next,next+1,i+1,i]]) {
          surfaces.push({indices,light:.88+.15*Math.cos((j+.5)*1.4)+row*.018});
        }
      }
    }
    boxes.push({points,surfaces,color:palette});
    const hem=points.slice(-columns-1);
    strip(hem,.013,border,p=>p);
  }
  const drift=Math.sin(phase-.6)*(.014+.042*pace)+strike*.055;
  if(female) {
    // A short indigo shoulder cape with a split gold-trimmed hem.
    cloth([
      [[-.045,.535,-.087],[-.137,.515,.098],.006],
      [[-.138,.475,-.188],[-.291,.444,.105],.013],
      [[-.149,.373,-.276],[-.337,.332,.112],.022],
      [[-.108+drift,.078,-.331-pace*.08],[-.354+drift,.19,.098],.03]
    ],0x475476,body,0xd7af68);
    sculpt(-.205,.475,.106,.034,.035,.017,0xc9a463,body);
    sculpt(-.205,.478,.12,.017,.02,.01,0x4f8e84,body);
    for(const side of [-1,1]) {
      strip([[side*.20,.149,.09],[side*.166,.115,.149],[side*.085,.086,.165],
        [0,.066,.17]],.012,0x977c50,body);
    }
    cloth([[[.085,.121,.172],[.222,.126,.091],.004],
      [[.111,.015,.167],[.238,.022,.09],.009],
      [[.13+drift,-.118,.171],[.214+drift,-.08,.105],.014]],
      0x36555a,body,0xc0a16c);
  } else {
    shaped([[.491,.125,.112],[.514,.139,.129],[.537,.117,.11],[.555,.095,.087]],
      0x874036,body,undefined,18);
    cloth([[[.05,.521,.109],[.132,.495,.049],.003],
      [[.097,.466,.165],[.169,.45,.124],.008],
      [[.123,.392,.165],[.181,.403,.135],.012],
      [[.108+drift,.322,.184],[.173+drift,.352,.155],.009]],
      0x934a39,body,0xd19763);
    strip([[.184,.473,.106],[.134,.411,.167],[.055,.334,.185],
      [-.041,.258,.17],[-.163,.153,.128]],.041,0x514135,body);
    torso(.055,.334,.202,.048,.034,.012,0xbc9967);
    for(const side of [-1,1]) {
      cloth([[[side*.045,.124,-.17],[side*.229,.121,-.063],.006],
        [[side*.041,.014,-.17],[side*.244,.015,-.074],.012],
        [[side*.056+drift,-.14,-.186-pace*.09],[side*.264+drift,-.095,-.079],.017]],
        0x845538,body,0xb78961);
    }
  }
  const headScale=female ? .92 : 1;
  const neckTurn=-bodyYaw*.49+step*pace*.025;
  const head=([x,y,z])=>body([(x*Math.cos(neckTurn)+z*Math.sin(neckTurn))*headScale,
    .522+y*headScale,(z*Math.cos(neckTurn)-x*Math.sin(neckTurn))*headScale+.004]);
  shaped([[.004,.071,.072],[.06,.074,.072],[.098,.077,.075,.004]],skin,head,undefined,16);
  const jaw=female ? .092 : .108;
  shaped([[.052,.045,.067,.021],[.065,.073,.082,.017],[.095,jaw,.093,.012],
    [.14,.124,.104,.011],[.187,.123,.106,.001],[.219,.121,.103,.002],
    [.263,.114,.096,-.006],[.295,.079,.07,-.008],[.314,.012,.016,-.011]],
    skin,head,undefined,24);
  const hair=female ? 0x543124 : 0x392e28;
  const locks=female ? 0x85543b : 0x604735;
  const hairline=(angle,ring)=>Math.sin(angle)*(ring===0 ? .085 : ring===1 ? .039 : 0);
  shaped([[.132,.118,.105,-.02],[.186,.133,.111,-.016],[.247,.132,.111,-.007],
    [.285,.118,.098,-.007],[.318,.083,.069,-.014],[.336,.029,.031,-.021],[.339,.002,.002,-.021]],
    hair,head,hairline,24);
  for(let i=0;i<8;i++){
    const x=-.101+i*.024;
    const ridge=Math.sqrt(1-(x/.139)**2);
    strip([[x-.009,.218+.025*ridge,.090*ridge],[x,.272+.028*ridge,.081*ridge],
      [x+.015,.293+.038*ridge,.035],[x+.018,.293+.036*ridge,-.031],
      [x+.012,.263+.036*ridge,-.067]],.007,i%3===0 ? locks : hair,head);
  }
  if(female) {
    // Swept fringe and loose curls frame the temples.
    for(let i=0;i<5;i++) {
      const t=i/4;
      strip([[-.075+t*.025,.293+t*.012,.07],[.019+t*.038,.274+t*.012,.103],
        [.077+t*.032,.24+t*.016,.09],[.103+t*.018,.217,.061]],.009,
        i%2 ? 0x734633 : locks,head);
    }
    strip([[-.109,.236,.059],[-.12,.212,.077],[-.122,.177,.072],
      [-.111,.151,.087]],.014,hair,head);
    sculpt(.081,.247,.084,.042,.051,.027,hair,head);
    strip([[.061,.288,.085],[.091,.267,.098],[.115,.225,.077],[.122,.176,.056]],
      .017,locks,head);
    sculpt(0,.211,-.132,.057,.055,.033,0x634332,head);
    const braid=([x,y,z])=>body([x,y,z]);
    for(let i=0;i<11;i++) {
      const t=i/10;
      const x=.016+Math.sin(1.9*i+t*phase)*.021+t*.073;
      const y=.724-t*.364;
      const z=-.155-t*(.25+pace*.125+lift*.085);
      sculpt(x,y,z,.065-t*.037,.044,.062-t*.041,i%3===0 ? locks : hair,braid);
    }
    sculpt(.101,.361,-.405-pace*.125-lift*.085,.025,.021,.028,0xb29260,braid);
  } else {
    // Tinted goggles ride on the forehead, leaving the eyes visible.
    for (const side of [-1,1]) {
      sculpt(side*.065,.249,.102,.047,.028,.019,0x453b33,head);
      sculpt(side*.065,.251,.118,.036,.021,.011,0x518179,head);
      strip([[side*.047,.256,.129],[side*.071,.262,.127]],.007,0xa3bfab,head);
      strip([[side*.103,.248,.093],[side*.123,.239,.052],[side*.132,.225,-.023],
        [side*.116,.214,-.074]],.019,0x4c3b30,head);
    }
    strip([[-.022,.248,.116],[.022,.248,.116]],.012,0x8d7355,head);
  }
  for (const side of [-1,1]) {
    sculpt(side*.117,.154,-.005,.021,.032,.02,skin,head);
    sculpt(side*.14,.153,.009,.011,.021,.011,0x814f41,head);
    sculpt(side*.078,.146,.085,.032,.024,.016,female ? 0xc48a70 : 0xaf775b,head);
    strip([[side*.022,.194,.105],[side*.048,.199,.105],[side*.075,.195,.097],
      [side*.092,.19,.085]],.011,female ? 0x674232 : 0x543f34,head);
    sculpt(side*.05,.178,.098,.034,.013,.016,0x745144,head);
    sculpt(side*.05,.178,.108,.025,.008,.011,0xd3bfaa,head);
    sculpt(side*.05,.178,.118,.009,.009,.005,female ? 0x4e6d5b : 0x534d40,head);
    sculpt(side*.049,.178,.122,.005,.006,.003,0x262521,head);
    sculpt(side*.047,.181,.124,.0036,.0028,.0024,0xe3d2b9,head);
    if(female) sculpt(side*.134,.122,.007,.012,.016,.013,0xa98a5b,head);
    else {
      strip([[side*.105,.135,.066],[side*.105,.111,.066],[side*.079,.086,.081],
        [side*.047,.076,.09],[side*.024,.075,.095]],.013,0x614838,head);
      sculpt(side*.023,.123,.113,.011,.007,.005,0x705143,head);
    }
  }
  sculpt(0,.156,.102,.019,.036,.024,skin,head);
  sculpt(0,.133,.118,.026,.011,.022,female ? 0xc88c73 : 0xb58466,head);
  strip([[-.032,.103,.104],[-.014,.105,.113],[0,.101,.116],[.017,.105,.111],
    [.033,.104,.102]],.008,female ? 0x8d514d : 0x664238,head);
  sculpt(0,.096,.108,.022,.007,.007,female ? 0xb47167 : 0xa26858,head);
  sculpt(0,.078,.098,.034,.011,.012,0xb98569,head);
  if (!female) {
    shaped([[.492,.124,.111],[.521,.122,.116],[.553,.098,.094]],0x4b615a,body,undefined,16);
    strip([[-.075,.52,.102],[.037,.517,.118],[.09,.539,.064]],
      .015,0x7b8d77,body);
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
