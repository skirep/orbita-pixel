'use strict';

const orcAnimationFrames = {idle:[0], walk:[0,3,6,9], attack:[0,2,4,6,8,10,12]};
const orcTypes = {
  butcher: {
    name: 'Orc destraler', health: 102, damage: 24,
    pace: 1.65, windup: .78, recovery: .92, reach: 2.08, color: '#ffc16e'
  },
  scout: {
    name: 'Orc saquejador', health: 68, damage: 15,
    pace: 2.48, windup: .46, recovery: .66, reach: 1.72, color: '#ff805b'
  }
};

function createOrcEncounter({player, zoneAt, walkable, receiveDamage}) {
  const size = .82;
  const spawn = [
    {type:'butcher',x:25,z:-3.8,facing:.7},
    {type:'scout',x:34,z:3.3,facing:-1.6},
    {type:'butcher',x:-4.6,z:31.6,facing:2.1},
    {type:'scout',x:4.7,z:24.4,facing:-.75}
  ];
  const orcs = spawn.map(point => ({...point, room:zoneAt(point.x,point.z), y:0}));
  function reset(){
    orcs.forEach((orc,i)=>Object.assign(orc,spawn[i],{
      health:orcTypes[orc.type].health, phase:'idle', age:0, stride:0, swingHit:false
    }));
  }
  function blocks(x,z){
    return orcs.some(orc=>orc.health && Math.hypot(x-orc.x,z-orc.z)<size);
  }
  function clearPath(x,z,orc){
    const steps=Math.ceil(Math.hypot(orc.x-x,orc.z-z)*2);
    for(let i=1;i<steps;i++){
      const t=i/steps;
      if(!walkable(x+(orc.x-x)*t,z+(orc.z-z)*t,.08))return false;
    }
    return true;
  }
  function visibleFrom(x,z,orc){
    return Math.hypot(x-orc.x,z-orc.z)<24 && clearPath(x,z,orc);
  }
  function target(){
    const room=zoneAt(player.x,player.z);
    let closest=null, best=2.65;
    for(const orc of orcs){
      if(!orc.health || orc.room!==room)continue;
      const distance=Math.hypot(orc.x-player.x,orc.z-player.z);
      if(distance<best && clearPath(player.x,player.z,orc)){
        closest=orc;
        best=distance;
      }
    }
    return closest;
  }
  function enter(orc,phase){
    orc.phase=phase;
    orc.age=0;
  }
  function advance(orc,travel,angle){
    const x=orc.x+Math.sin(angle)*travel,z=orc.z+Math.cos(angle)*travel;
    if(zoneAt(x,z)!==orc.room || !walkable(x,z,.67) || Math.hypot(x-player.x,z-player.z)<size ||
      orcs.some(other=>other!==orc && other.health && Math.hypot(other.x-x,other.z-z)<1.02))return false;
    orc.x=x;
    orc.z=z;
    orc.stride+=travel;
    return true;
  }
  function tick(dt,swingTime){
    const room=zoneAt(player.x,player.z);
    for(const orc of orcs){
      orc.age+=dt;
      if(!player.health || !orc.health)continue;
      if(swingTime===null || swingTime<orc.lastSwing)orc.swingHit=false;
      orc.lastSwing=swingTime;
      const dx=player.x-orc.x,dz=player.z-orc.z;
      const distance=Math.hypot(dx,dz),aim=Math.atan2(dx,dz);
      const nearby=room===orc.room && distance<3 && clearPath(player.x,player.z,orc);
      if(!orc.swingHit && swingTime!==null && swingTime>=.24){
        orc.swingHit=true;
        if(nearby && swingTime<.46 && distance<=2.3 && player.y<1.05 &&
          Math.cos(aim+Math.PI-player.facing)>=.36){
          orc.health=Math.max(0,orc.health-34);
          enter(orc,orc.health?'hurt':'fallen');
          continue;
        }
      }
      const type=orcTypes[orc.type];
      switch(orc.phase){
        case 'windup':
          if(orc.age>=type.windup)enter(orc,'strike');
          break;
        case 'strike':
          if(room===orc.room)advance(orc,dt*(orc.type==='butcher'?2.15:3.1),orc.facing);
          if(orc.age>=.11){
            if(nearby && distance<=type.reach && player.y<.68 && Math.cos(aim-orc.facing)>.59)
              receiveDamage(type.damage,type.name);
            enter(orc,'recover');
          }
          break;
        case 'hurt':
          if(orc.age>=.24)enter(orc,'recover');
          break;
        case 'recover':
          if(orc.age>=type.recovery)enter(orc,'idle');
          break;
        default:
          if(room!==orc.room || distance>12){
            if(orc.phase!=='idle')enter(orc,'idle');
            break;
          }
          orc.facing=aim;
          if(nearby && distance<type.reach-.21){
            enter(orc,'windup');
          }else{
            if(orc.phase!=='walk')enter(orc,'walk');
            const move=dt*type.pace;
            if(!advance(orc,move,aim) && !advance(orc,move,aim+.76))advance(orc,move,aim-.76);
          }
      }
    }
  }
  reset();
  return {orcs, reset, tick, target, blocks, visibleFrom};
}

function sculptOrc(type,action,frame,{box,segment,shaped,strip,sculpt}){
  const heavy=type==='butcher';
  const skin=heavy?0x718649:0x9b934e, shade=heavy?0x465330:0x615c33;
  const leather=heavy?0x49332b:0x43252a, trim=heavy?0xa38b59:0xa14d35;
  const steel=heavy?0x767d79:0x647571, bone=0xe6cf9e, black=0x262618;
  const size=heavy?1.13:.98, girth=heavy?1.21:.91;
  const step=action==='walk'?Math.sin(frame*Math.PI/6):0;
  const swing=action==='attack'?frame/13:0;
  const armLift=action==='attack'?Math.sin(swing*Math.PI):0;
  const turn=action==='attack'?(swing-.55)*armLift*.85:step*.075;
  const translate=([x,y,z])=>[x*girth*size,y*size,z*size];
  const body=([x,y,z])=>translate([
    x*Math.cos(turn)+z*Math.sin(turn),y+Math.abs(step)*.025,z*Math.cos(turn)-x*Math.sin(turn)
  ]);
  const leg=(a,b,w,d,color)=>segment(translate(a),translate(b),w*size,d*size,color);
  for(const side of [-1,1]){
    const x=side*.16,z=side*step*.16, lift=Math.max(0,side*step)*.055;
    const knee=[x*1.25,.40+lift*.3,z*.55+.08];
    const foot=[x*1.37,.14+lift,z-.042];
    leg([x,.78,0],knee,heavy?.235:.20,.236,leather);
    leg(knee,foot,.172,.202,shade);
    sculpt(foot[0],.083+lift,foot[2]+.051,.109,.081,.166,leather,translate);
    sculpt(knee[0],knee[1]+.028,knee[2]+.061,.107,.099,.063,steel,translate);
    for(let i=0;i<3;i++)box(foot[0],.166+i*.045+lift,foot[2]+.05,.20-i*.012,.025,.17,trim,translate);
  }
  shaped([[.65,.17,.13],[.78,.24,.155],[.92,.195,.145],[1.09,.254,.178],
    [1.32,.292,.172],[1.43,.228,.135],[1.48,.126,.112]],skin,body);
  shaped([[.65,.23,.157],[.77,.249,.163],[.87,.224,.16]],leather,body);
  shaped([[.785,.25,.165],[.855,.247,.165]],trim,body);
  box(0,.82,.172,.126,.092,.032,steel,body);
  shaped([[.95,.175,.133],[1.003,.226,.183],[1.30,.296,.183],[1.4,.258,.169],
    [1.462,.15,.13]],heavy?0x353c3a:0x664335,body);
  for(const side of [-1,1]){
    for(let row=0;row<3;row++){
      const y=1.05+row*.098;
      sculpt(side*(.10+row*.02),y,.156,.118+row*.012,.051,.041,heavy?steel:trim,body);
      box(side*.114,y,.199,.027,.028,.023,bone,body);
    }
    strip([[side*.18,1.43,.124],[side*.14,1.30,.197],[side*.086,1.02,.198],
      [side*.055,.86,.162]],heavy?.052:.071,leather,body);
  }

  for(const side of [-1,1]){
    const shield=heavy && side===1;
    const shoulder=[side*.299,1.38,.006];
    const raised=side===-1?armLift:heavy?armLift*.28:armLift*.66;
    const elbow=[side*(.35+raised*.074),1.10+raised*.31,side*step*.107+raised*.09];
    const fist=[side*(.33+raised*.10),.88+raised*.65,side*step*.139+.09+raised*.26];
    segment(body(shoulder),body(elbow),.233*size,.232*size,skin);
    segment(body(elbow),body(fist),.163*size,.176*size,leather);
    sculpt(...shoulder,heavy?.157:.136,.09,.16,heavy?steel:trim,body);
    for(let stud=0;stud<3;stud++){
      sculpt(shoulder[0]+side*.07,1.445-stud*.018,-.068+stud*.067,.026,.057,.024,bone,body);
    }
    sculpt(...fist,.082,.080,.083,skin,body);
    if(shield){
      const cover=([x,y,z])=>body([fist[0]+x,fist[1]+.18+y,fist[2]+.11+z]);
      shaped([[-.235,.06,.02],[-.18,.18,.04],[.13,.205,.048],[.23,.16,.03]],
        steel,cover,undefined,12);
      sculpt(0,.015,.04,.172,.189,.04,0x514b38,cover);
      sculpt(0,.018,.072,.077,.081,.042,trim,cover);
      continue;
    }
    const cut=(swing-.47)*armLift*1.75;
    const weapon=([x,y,z])=>body([fist[0]+x+y*.22*side,
      fist[1]+y*Math.cos(cut)-z*Math.sin(cut),fist[2]+y*Math.sin(cut)+z*Math.cos(cut)]);
    box(0,heavy?.14:.03,0,.043,heavy?.74:.27,.044,0x614532,weapon);
    if(heavy){
      shaped([[.33,.019,.027,.01],[.40,.035,.15,.09],[.53,.036,.185,.10],
        [.65,.028,.105,.063],[.67,.022,.035,0]],steel,weapon,undefined,12);
      strip([[0,.40,.233],[0,.49,.28],[0,.57,.26],[0,.64,.18]],.021,0xb7bdac,weapon);
      box(0,.46,0,.071,.103,.08,trim,weapon);
    }else{
      shaped([[.14,.033,.052],[.32,.03,.067,.017],[.48,.026,.052,.044],[.59,.01,.01,.086]],
        steel,weapon,undefined,10);
      strip([[0,.15,.048],[0,.34,.085],[0,.56,.091]],.016,0xb8c2ac,weapon);
      box(0,.128,0,.105,.038,.058,trim,weapon);
    }
  }

  const head=([x,y,z])=>body([x,y+1.57-.045*armLift,z+.063]);
  shaped([[-.048,.13,.114,.057],[.01,.161,.135,.022],[.093,.165,.135,.004],
    [.163,.173,.129],[.226,.145,.117],[.276,.082,.087]],skin,head);
  sculpt(0,.024,.141,.129,.054,.072,shade,head);
  sculpt(0,.112,.145,.050,.052,.065,skin,head);
  for(const side of [-1,1]){
    shaped([[.034,.052,.039],[.101,.075,.042],[.188,.02,.02]],
      skin,([x,y,z])=>head([side*(.142+x+y*.44),y,z-.039]),undefined,10);
    box(side*.083,.128,.139,.077,.036,.029,black,head);
    box(side*.082,.126,.156,.035,.017,.019,heavy?0xffcd6e:0xff9f63,head);
    strip([[side*.03,.158,.165],[side*.091,.163,.157],[side*.138,.167,.119]],
      .046,shade,head);
    shaped([[.012,.025,.019],[.068,.022,.015],[.109,.007,.007]],bone,
      ([x,y,z])=>head([x+side*(.087+y*.32),y,z+.181]),undefined,8);
  }
  if(heavy){
    shaped([[.157,.177,.14],[.217,.179,.146],[.282,.124,.104],[.318,.067,.07]],
      steel,head);
    box(0,.216,.134,.038,.143,.037,trim,head);
  }else{
    shaped([[.182,.063,.133],[.257,.082,.142],[.326,.054,.104],[.351,.014,.052]],0x362b24,head);
    strip([[-.15,.182,.095],[0,.194,.126],[.15,.182,.095]],.033,trim,head);
  }
}
