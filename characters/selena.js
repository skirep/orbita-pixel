'use strict';

const selenaFrames = Object.freeze({idle:32,walk:32,run:32,jump:40,attack:40});
const selenaDirections = 16;
const selenaJumpFrames = 31;
const selenaLandingDuration = .26;
const selenaRaster = {scale:120,foot:325,height:366};

function sculptSelena(action,frame,{box,segment,shaped,strip,sculpt,basis}){
  const count=selenaFrames[action];
  const phase=frame/count*TAU;
  const walking=action==='walk', running=action==='run';
  const gait=running?1:walking?.65:0;
  const airborne=action==='jump' && frame<selenaJumpFrames;
  const flight=airborne ? frame/(selenaJumpFrames-1) : 0;
  const landing=action==='jump' && !airborne ? (frame-selenaJumpFrames+1)/(count-selenaJumpFrames) : 0;
  const tuck=Math.sin(flight*Math.PI)**1.4;
  const brace=Math.sin(landing*Math.PI)**1.2;
  const attack=action==='attack'?frame/(count-1):0;
  const wind=Math.sin(Math.min(1,attack/.43)*Math.PI/2)*(1-Math.max(0,attack-.72)/.28);
  const slash=Math.sin(attack*TAU);
  const breath=action==='idle'?Math.sin(phase):0;
  const sway=Math.sin(phase)*gait;
  const hipX=.060*sway+.030*breath;
  const hipY=.93+.033*gait*Math.cos(phase*2)-.12*brace-.09*tuck-.063*wind;
  const roll=.125*sway+.055*breath-.17*slash;
  const twist=-.17*sway+.12*breath-.73*slash;
  const lean=.08*gait+.15*tuck+.22*brace+.12*wind;
  const skin=0xb87569, warmSkin=0xd4917e, shadowSkin=0x96536a;
  const silk=0x187883, satin=0x48a8a7, dark=0x28213d;
  const bronze=0xd49d60, gold=0xf5c579, jade=0x75dfc8;
  const hair=0xd3c6f1, hairShadow=0x7f6d9d;
  const identity=([x,y,z])=>[x,y,z];
  const torso=([x,y,z])=>{
    const upper=Math.max(0,y-.20);
    const follow=(.049*Math.sin(phase-.85)*gait+.021*breath)*upper;
    const recoil=(.061*Math.sin(flight*Math.PI*2)-.168*brace+.048*slash)*upper;
    const angle=twist*(.35+y*.95);
    const width=x*Math.cos(angle)+z*Math.sin(angle);
    return [hipX+follow+width*Math.cos(roll)-y*Math.sin(roll),hipY+recoil+width*Math.sin(roll)+y*Math.cos(roll),
      z*Math.cos(angle)-x*Math.sin(angle)+lean*y];
  };
  shaped([[-.10,.176,.129],[-.045,.233,.162],[.045,.224,.165],
    [.15,.158,.121],[.25,.134,.106],[.39,.215,.132],
    [.49,.243,.139],[.56,.185,.103],[.59,.092,.075]],skin,torso,undefined,24);
  shaped([[-.12,.174,.127],[-.056,.236,.166],[.02,.244,.173],
    [.083,.203,.146]],dark,torso,(a,r,n)=>r===n-1?.05*Math.abs(Math.cos(a)):0,24);
  shaped([[.043,.239,.169],[.076,.224,.153],[.094,.208,.143]],
    bronze,torso,(a)=>.027*Math.abs(Math.cos(a)),24);
  sculpt(0,.067,.169,.054,.041,.023,jade,torso);
  strip([[0,.12,.129],[0,.192,.112],[0,.235,.112]],.012,shadowSkin,torso);
  sculpt(0,.196,.117,.013,.012,.008,bronze,torso);

  shaped([[.335,.148,.127,.019,.016],[.37,.19,.159,.036,.08],
    [.419,.245,.173,.046,.169],[.477,.224,.164,.052,.156],
    [.523,.194,.134,.031,.071],[.55,.173,.115,.013,.016]],
    silk,torso,(a,r,n)=>r===n-1 ? -.059*Math.max(0,Math.sin(a))**4:0,32);
  for(const side of [-1,1]){
    strip([[side*.055,.476,.32],[side*.103,.503,.31],[side*.153,.539,.25],
      [side*.182,.565,.128],[side*.171,.568,.012],[side*.144,.537,-.099]],.018,gold,torso);
    strip([[side*.026,.374,.196],[side*.106,.383,.252],[side*.191,.415,.216],
      [side*.226,.449,.145]],.013,bronze,torso);
  }
  for(const side of [-1,1]){
    strip([[side*.076,.435,.288],[side*.106,.453,.321],[side*.135,.442,.310]],
      .012,satin,torso);
  }
  sculpt(0,.435,.291,.025,.048,.019,bronze,torso);
  sculpt(0,.444,.312,.014,.028,.012,jade,torso);

  for(const side of [-1,1]){
    const beat=phase+(side===1?Math.PI:0);
    const footY=.096+Math.max(0,Math.sin(beat))*gait*.20+tuck*(side===1?.44:.25);
    const footZ=.04+Math.cos(beat)*gait*(running?.51:.35)+tuck*side*.17+side*.20*wind;
    const hip=torso([side*.132,-.042,0]);
    const knee=[hipX+side*(.14+.027*gait+wind*.057),
      (hip[1]+footY)*.50+.035+tuck*.055,footZ*.46+.08+tuck*.33];
    const ankle=[hipX+side*(.126+.020*gait+wind*.095),footY,footZ];
    segment(hip,knee,.237,.245,skin);
    segment(knee,ankle,.159,.184,skin,(length,bone)=>{
      shaped([[-length,.091,.089],[-length*.79,.09,.102],
        [-length*.52,.094,.112],[-length*.32,.088,.103]],dark,bone);
      for(const row of [.35,.42,.73]) shaped([[-length*row-.014,.097,.117],[-length*row,.096,.116]],bronze,bone);
    });
    const boot=([x,y,z])=>[x+ankle[0],y+ankle[1],z+ankle[2]];
    shaped([[-.085,.067,.152,.04],[-.062,.085,.164,.048],[-.01,.087,.154,.048],
      [.055,.073,.099],[.075,.061,.084]],dark,boot);
    strip([[-.068,-.043,.149],[0,-.045,.199],[.068,-.043,.149]],.016,gold,boot);
    const ribbon=([x,y,z])=>torso([x+side*.219+.062*Math.sin(beat+y*6)*(-y*2),
      y,z-y*(.27+gait*.65)]);
    shaped([[-.45,.017,.024,-.027],[-.31,.068,.024],[-.11,.102,.017],[.047,.062,.015]],
      side===1?satin:silk,ribbon,(a,r)=>r===0?-.065*Math.cos(a):0,14);

    const lifting=Math.sin(Math.PI*attack)**2;
    const shoulder=torso([side*.207,.488,.014]);
    const elbow=torso([side*(.263+.095*wind),.227+.16*tuck+.18*lifting,
      -.035+.23*Math.cos(beat)*gait+side*.10*slash]);
    const palm=torso([side*(.238+.18*wind),.092+.18*tuck+.31*lifting,
      .075+.27*Math.cos(beat)*gait+.25*wind]);
    segment(shoulder,elbow,.134,.145,warmSkin);
    segment(elbow,palm,.105,.118,skin,(length,bone)=>{
      shaped([[-length,.055,.062],[-length*.72,.055,.063],[-length*.49,.060,.066]],silk,bone);
      for(const f of [.55,.90])shaped([[-length*f,.062,.069],[-length*f-.018,.062,.069]],gold,bone);
    });
    sculpt(...palm,.053,.074,.050,skin,identity);
    if(side===1){
      for(const i of [0,1,2])box(palm[0]-.029+i*.018,palm[1]-.039,palm[2]+.036,.01,.038,.009,bronze);
      continue;
    }
    const a=-1.85+1.00*Math.cos(beat)*gait+.60*tuck+attack*TAU*.94;
    const weapon=basis(palm,[-.30-.36*wind,Math.cos(a),Math.sin(a)]);
    box(0,.014,0,.038,.205,.048,dark,weapon);
    strip([[-.13,.124,0],[0,.086,0],[.13,.124,0]],.04,gold,weapon);
    shaped([[.11,.057,.020],[.27,.064,.019,.025],[.57,.055,.016,.075],
      [.81,.044,.014,.146],[.93,.005,.006,.235]],0xb5cdd1,weapon,undefined,8);
    strip([[.053,.14,0],[.058,.29,.023],[.048,.57,.076],[.033,.80,.149],[0,.934,.237]],
      .012,0xf5dfaa,weapon);
    sculpt(0,-.10,0,.027,.039,.028,jade,weapon);
  }

  shaped([[.548,.067,.072],[.65,.066,.059],[.68,.083,.073]],warmSkin,torso);
  shaped([[.585,.067,.073],[.609,.067,.074]],bronze,torso);
  const head=([x,y,z])=>torso([1.10*x+.019*breath-x*tuck*.05,y+.662,z+.028]);
  shaped([[-.038,.052,.063,.029],[.015,.082,.08,.019],[.068,.103,.096,.007],
    [.126,.108,.096],[.184,.095,.086],[.218,.060,.062]],warmSkin,head,undefined,24);
  sculpt(0,.079,.094,.019,.049,.034,warmSkin,head);
  strip([[-.031,.02,.096],[0,.017,.108],[.031,.02,.096]],.013,0x743746,head);
  shaped([[.071,.11,.102,-.019],[.148,.116,.109,-.013],[.21,.098,.091],
    [.241,.054,.055],[.249,.012,.015]],hair,head,(a,r)=>r===0?.077*Math.max(0,Math.sin(a)):0,22);
  for(const side of [-1,1]){
    const rim=[side*.054,.109,.098];
    sculpt(...rim,.035,.020,.013,dark,head);
    sculpt(side*.053,.106,.106,.029,.015,.008,0xffeee0,head);
    sculpt(side*.050,.108,.115,.013,.017,.006,0x297a84,head);
    sculpt(side*.050,.108,.120,.006,.012,.005,0x222033,head);
    sculpt(side*.044,.115,.124,.005,.006,.004,0xffffff,head);
    strip([[side*.023,.113,.108],[side*.055,.125,.111],[side*.087,.116,.100],
      [side*.093,.123,.090]],.011,dark,head);
    strip([[side*.028,.144,.097],[side*.064,.151,.093],[side*.093,.147,.079]],
      .011,hairShadow,head);
    strip([[side*.069,.079,.095],[side*.086,.083,.086]],.011,0xd97579,head);
    sculpt(side*.101,.057,.001,.025,.044,.025,skin,head);
    sculpt(side*.115,.010,.022,.015,.037,.014,gold,head);
    strip([[side*.029,.235,.061],[side*.077,.196,.094],[side*.107,.124,.078],
      [side*.116,.065,.060]],.031,hair,head);
    strip([[side*.044,.222,.079],[side*.083,.189,.108],[side*.106,.146,.094]],
      .011,0xffedff,head);
    strip([[side*.086,.212,.048],[side*.118,.174,.017],[side*.126,.093,-.012]],
      .022,hairShadow,head);
  }
  strip([[-.092,.147,.067],[0,.193,.112],[.094,.147,.062]],.014,bronze,head);
  sculpt(0,.185,.117,.015,.029,.012,jade,head);

  for(const i of [-2,-1,0,1,2]){
    const flow=Math.sin(phase-.4+i*.52)*(.032+.052*gait)+.19*slash+.052*tuck;
    const braid=([x,y,z])=>torso([i*.041+x+flow*(.68-y),y,z-.11+y*.15-gait*(.8-y)*.34]);
    shaped([[.07,.009,.012],[.24,.037,.026],[.42,.044,.035],[.63,.045,.045],[.806,.041,.034]],
      i%2?hairShadow:hair,braid,undefined,10);
    for(const y of [.22,.32,.50])strip([[-.019,y,-.021],[0,y+.016,-.035],[.021,y+.026,-.021]],
      .009,i%2?hair:0xe9dcef,braid);
    sculpt(0,.105,-.011,.019,.026,.018,bronze,braid);
    strip([[.012,.13,-.023],[.025,.39,-.030],[.020,.68,-.032]],.009,0xe9dcef,braid);
  }
}
