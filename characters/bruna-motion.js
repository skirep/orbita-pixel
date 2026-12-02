'use strict';

const BrunaMotion = (() => {
  const TAU = Math.PI * 2;
  const mix = (a,b,t) => a+(b-a)*t;
  const ease = t => t*t*(3-2*t);
  // Joint positions on the normalized idle art, from front through clockwise atlas views.
  const guides = [
    {arms:[[48,87,42,138,27,194],[136,87,146,139,166,193]],legs:[[70,164,61,267,49,359],[112,164,128,267,143,359]],right:0},
    {arms:[[51,86,42,139,29,193],[123,85,142,139,160,197]],legs:[[75,163,66,270,54,362],[114,162,130,266,141,359]],right:0},
    {arms:[[49,88,36,142,28,194]],legs:[[66,161,63,269,68,361]],right:0},
    {arms:[[45,87,31,139,16,193],[104,87,118,141,137,194]],legs:[[64,163,42,275,27,360],[98,164,91,271,102,363]],right:1},
    {arms:[[46,89,37,145,17,197],[135,89,145,145,166,199]],legs:[[65,167,61,280,48,365],[115,167,121,278,134,366]],right:1},
    {arms:[[47,87,33,145,14,197],[116,87,132,144,153,198]],legs:[[66,167,56,279,47,364],[102,164,115,278,130,365]],right:1},
    {arms:[[69,86,73,145,72,194]],legs:[[52,165,49,268,42,364]],right:0},
    {arms:[[52,89,36,141,17,195],[138,88,149,143,164,195]],legs:[[69,167,64,277,49,360],[111,166,129,276,148,365]],right:0}
  ];
  const strikes = {
    'combo-01': ['slash','reverse'],
    'combo-02': ['overhead','thrust'],
    'combo-03': ['rising','reverse','overhead']
  };
  // Each attack has a wind-up, contact and follow-through. The contact aligns with enemy hit tests.
  const tracks = {
    slash:    [[-32,-40,-1.7],[73,-15,.08],[45,16,1.05]],
    reverse:  [[26,1,1.3],[71,-26,-.37],[-20,-1,-1.85]],
    overhead: [[-44,-67,-1.95],[74,-11,.53],[35,22,.95]],
    thrust:   [[-21,4,.65],[88,-12,-.03],[49,8,.50]],
    rising:   [[-31,27,1.78],[65,-41,-.66],[7,-54,-1.48]]
  };
  // The blade tapers and is offset from the fist differently in each illustration.
  const blades = [[23,22],[23,22],[19,19],[143,143],[168,173],[156,162],[83,84],[18,10]];
  const neutral = [0,0,Math.PI/2];

  function interpolate(a,b,t) {
    const phase=ease(t);
    const arc=((b[2]-a[2]+3*Math.PI)%TAU)-Math.PI;
    return [mix(a[0],b[0],phase),mix(a[1],b[1],phase),a[2]+arc*phase];
  }

  function swordMotion(clip,t) {
    const sequence=strikes[clip];
    const step=Math.min(sequence.length-.0001,t*sequence.length);
    const i=Math.floor(step), phase=step-i;
    const track=tracks[sequence[i]];
    const start=i ? tracks[sequence[i-1]][2] : neutral;
    const end=i===sequence.length-1 ? neutral : track[2];
    if(phase<.26) return interpolate(start,track[0],phase/.26);
    if(phase<.43) return interpolate(track[0],track[1],(phase-.26)/.17);
    if(phase<.78) return interpolate(track[1],track[2],(phase-.43)/.35);
    return interpolate(track[2],end,(phase-.78)/.22);
  }

  function canvas(w,h) {
    const image=document.createElement('canvas');
    image.width=w;
    image.height=h;
    return image;
  }

  function removeSpecks(image,w,h) {
    const visited=new Uint8Array(w*h), queue=new Int32Array(w*h);
    for(let i=0;i<visited.length;i++){
      if(visited[i] || !image.data[i*4+3]) continue;
      visited[i]=1;
      queue[0]=i;
      let end=1;
      for(let j=0;j<end;j++){
        const p=queue[j];
        const neighbors=[p%w ? p-1 : -1,p%w<w-1 ? p+1 : -1,p>=w ? p-w : -1,p+w];
        for(const n of neighbors){
          if(n<0 || n>=visited.length || visited[n] || !image.data[n*4+3]) continue;
          visited[n]=1;
          queue[end++]=n;
        }
      }
      if(end<18) for(let j=0;j<end;j++) image.data[queue[j]*4+3]=0;
    }
  }

  function rig(source,views) {
    return views.map(([sx,sy,sw,sh,left,top,w,h],direction)=>{
      const base=canvas(w,h), ctx=base.getContext('2d',{willReadFrequently:true});
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(source,sx,sy,sw,sh,0,0,w,h);
      const sprite=ctx.getImageData(0,0,w,h);
      const guide=guides[direction];
      const profile=guide.arms.length===1;
      const armAt=(x,y,j)=>{
        const [ax,ay,bx,by,cx,cy]=guide.arms[j];
        if(y<ay-7 || y>cy+14) return false;
        if(profile) {
          const axis=y<=by ? mix(ax,bx,(y-ay)/(by-ay)) : mix(bx,cx,(y-by)/(cy-by));
          return Math.abs(x-axis)<(y<116 ? 10 : 14);
        }
        const outer=y<by ? mix(ax,bx,(y-ay)/(by-ay)) : mix(bx,cx,Math.min(1,(y-by)/(cy-by)));
        return j===0 ? x<outer+12 : x>outer-12;
      };
      const part=(allow)=>{
        const layer=canvas(w,h), dest=layer.getContext('2d');
        const image=dest.createImageData(w,h);
        image.data.set(sprite.data);
        for(let y=0;y<h;y++)for(let x=0;x<w;x++){
          if(!allow(x,y)) image.data[(y*w+x)*4+3]=0;
        }
        removeSpecks(image,w,h);
        dest.putImageData(image,0,0);
        return layer;
      };
      const weaponArm=guide.arms[guide.right], fistX=weaponArm[4], fistY=weaponArm[5];
      const [guardX,tipX]=blades[direction];
      const weapon=(x,y)=>y>=fistY+9 && Math.abs(x-mix(guardX,tipX,Math.max(0,(y-fistY-23)/(h-fistY-23))))<(y<fistY+26 ? 27 : 13);
      const makeLimb=(j,leg)=>{
        const path=(leg ? guide.legs : guide.arms)[j];
        const [ax,ay,bx,by,cx,cy]=path;
        const split=(guide.legs[0][2]+(guide.legs[1]?.[2]??guide.legs[0][2]))/2;
        const shape=(x,y)=>!weapon(x,y) && (leg ? y>=ay-7 && (profile || (j===0 ? x<split : x>=split)) &&
          !guide.arms.some((_,i)=>armAt(x,y,i)) : armAt(x,y,j));
        return {path,
          upper:part((x,y)=>y<=by+7 && shape(x,y)),
          lower:part((x,y)=>y>=by-7 && shape(x,y))};
      };
      const torso=part((x,y)=>y<=202 && !weapon(x,y) && !guide.arms.some((_,i)=>armAt(x,y,i)));
      return {left,top,torso,arms:guide.arms.map((_,j)=>makeLimb(j,false)),legs:guide.legs.map((_,j)=>makeLimb(j,true)),
        right:guide.right,weapon:part(weapon),guardX,fistY};
    });
  }

  function segment(ctx,image,ax,ay,bx,by,from,to) {
    const dx=to[0]-from[0],dy=to[1]-from[1];
    ctx.save();
    ctx.translate(...from);
    ctx.rotate(Math.atan2(dy,dx)-Math.atan2(by-ay,bx-ax));
    const stretch=Math.max(.56,Math.min(1.34,Math.hypot(dx,dy)/Math.hypot(bx-ax,by-ay)));
    // Keep the illustrated width stable and adjust length along the bone.
    const axis=Math.atan2(by-ay,bx-ax);
    ctx.rotate(axis);
    ctx.scale(stretch,1);
    ctx.rotate(-axis);
    ctx.drawImage(image,-ax,-ay);
    ctx.restore();
  }

  function limb(ctx,part,start,joint,end) {
    const [ax,ay,bx,by,cx,cy]=part.path;
    segment(ctx,part.upper,ax,ay,bx,by,start,joint);
    segment(ctx,part.lower,bx,by,cx,cy,joint,end);
  }

  function draw(ctx,art,clip,t,angle,x,y,scale,{chest,side:sway}) {
    const running=clip==='run';
    const direction=Math.round(angle/45)%8;
    const view=art[direction];
    const profile=view.arms.length===1;
    const side=Math.sin(angle*TAU/360), face=Math.cos(angle*TAU/360);
    const [reach,handHeight,weaponAngle]=running ? [0,0,0] : swordMotion(clip,t);
    const phase=t*TAU;
    const bounce=running ? -6*Math.cos(2*phase) : -4*Math.sin(Math.PI*t);
    const lean=running ? 22 : reach*.22;
    const brace=running ? 0 : Math.abs(reach)*.20;
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(scale,scale);
    ctx.translate(view.left,view.top);
    ctx.imageSmoothingEnabled=false;

    function leg(j) {
      const part=view.legs[j%view.legs.length];
      const [ax,ay,bx,by,cx,cy]=part.path;
      const stride=phase+j*Math.PI;
      const step=(t+j*.5)%1;
      const travel=step<.5 ? 1-4*step : Math.cos(stride);
      const forward=running ? 82*travel : (j===0 ? reach*.25 : -reach*.21);
      const flight=running ? Math.max(0,-Math.sin(stride)) : 0;
      const offset=profile ? (j===0 ? -3 : 3) : 0;
      const spread=(j===0 ? -1 : 1)*brace*Math.abs(face);
      const start=[ax+offset+lean*side*.24,ay+bounce+brace];
      const joint=[bx+side*(forward*.44+flight*45)+offset+spread*.65,by-flight*33+bounce*.33+brace*.42];
      const end=[cx+side*forward+offset+spread,cy-flight*72+(running ? face*travel*14 : 0)];
      limb(ctx,part,start,joint,end);
    }

    function arm(j) {
      const part=view.arms[j%view.arms.length];
      const [ax,ay,bx,by,cx,cy]=part.path;
      const armed=j===view.right;
      const swing=Math.cos(phase+(armed ? Math.PI : 0));
      const shoulder=[ax+lean*side*.84,ay+bounce+brace];
      const forward=running ? swing*(armed?32:49) : armed ? reach : -reach*.29;
      const up=running ? -24-21*swing : armed ? handHeight : -8;
      const perspective=.38+.62*Math.abs(side);
      const projected=forward*side;
      const spread=running ? (j===0?-1:1)*5*swing :
        armed ? 48*Math.cos(weaponAngle)*face : (j===0?-1:1)*Math.abs(forward)*.15*Math.abs(face);
      const elbow=[bx+lean*side*.64+projected*.32+spread*.44,by+bounce+brace*.72+up*.40];
      const hand=[cx+lean*side*.45+projected*.83+spread,cy+bounce+brace*.50+up*perspective];
      if(armed) {
        ctx.save();
        ctx.translate(...hand);
        const turn=running ? .58*side : (weaponAngle-Math.PI/2)*(Math.abs(side)>.35?Math.sign(side):-Math.sign(face||1));
        ctx.rotate(turn);
        if(!running) {
          const directionX=-Math.sin(turn);
          const handX=view.left+hand[0];
          const clearance=(242-Math.sign(directionX)*handX)/Math.max(.01,Math.abs(directionX));
          const bladeLength=view.weapon.height-view.fistY-8;
          ctx.scale(1,Math.min(.83+.08*Math.abs(side),clearance/bladeLength));
        }
        ctx.drawImage(view.weapon,-view.guardX,-view.fistY-8);
        ctx.restore();
      }
      limb(ctx,part,shoulder,elbow,hand);
    }

    const order=Number(side>0);
    leg(1-order);
    leg(order);
    arm(1-view.right);
    ctx.save();
    ctx.transform(1,0,-lean*side*.006,1,lean*side*1.35,bounce+brace);
    const torsoWidth=view.torso.width;
    const ribs=y=>Math.exp(-(((y-110)/30)**2));
    for(let row=0;row<202;row+=10){
      const end=Math.min(row+10,202);
      const from=row+chest*ribs(row), to=end+chest*ribs(end);
      ctx.drawImage(view.torso,0,row,torsoWidth,end-row,sway*ribs((row+end)/2),from,torsoWidth,to-from);
    }
    ctx.restore();
    arm(view.right);
    ctx.restore();
    return true;
  }

  return {rig,draw};
})();
