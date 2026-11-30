'use strict';

// Boundaries shared by the rendered chambers, movement and the orbital camera.
const castle = (() => {
  const chambers=[
    {name:'Sala dels penons',x:0,z:0,color:'#983e42',emblem:0},
    {name:'Armeria',x:30,z:0,color:'#4b7882',emblem:1},
    {name:'Capella',x:30,z:28,color:'#675592',emblem:2},
    {name:'Biblioteca',x:0,z:28,color:'#657246',emblem:3}
  ];
  const zones=chambers.map(c=>({...c,hx:10,hz:9,h:6.8}));
  const passages=[[0,1],[1,2],[2,3],[3,0]];
  for(const [a,b] of passages){
    const p=chambers[a],q=chambers[b],horizontal=p.z===q.z;
    zones.push({name:'Passadís',x:(p.x+q.x)/2,z:(p.z+q.z)/2,
      hx:horizontal?5:3.1,hz:horizontal?3.1:5,h:4.7,color:'#5b5652'});
  }
  const contains=(s,x,z)=>Math.abs(x-s.x)<=s.hx+.00001 && Math.abs(z-s.z)<=s.hz+.00001;
  const zoneAt=(x,z)=>zones.find(s=>contains(s,x,z));
  const edges=[], surfaces=[];
  const orrery=[-3.10,3.22,-4.55];
  function face(points,color,material=0){
    surfaces.push({points,color,material});
  }
  function floorRect(x,z,hx,hz,y,color,material){
    face([[x-hx,y,z-hz],[x+hx,y,z-hz],[x+hx,y,z+hz],[x-hx,y,z+hz]],color,material);
  }
  function band(x,z,y,r,thickness,color,material=0,point=null){
    const sample=point ?? ((a,d)=>[x+Math.cos(a)*d,y,z+Math.sin(a)*d]);
    for(let i=0;i<64;i++){
      const a=i*Math.PI/32,b=(i+1)*Math.PI/32;
      face([sample(a,r),sample(b,r),sample(b,r-thickness),sample(a,r-thickness)],color,material);
    }
  }
  for(const s of zones){
    const hall=s.emblem!==undefined;
    floorRect(s.x,s.z,s.hx,s.hz,0,hall?['#7f7062','#696c70','#77718a','#756554'][s.emblem]:'#71665c',1);
    floorRect(s.x,s.z,s.hx,s.hz,s.h,hall?'#574638':'#514946',2);
    if(hall){
      const accent=['#654037','#3e5863','#514264','#4d5239'][s.emblem];
      for(const side of [-1,1]){
        floorRect(s.x+side*(s.hx-.76),s.z,.24,s.hz-.55,.011,accent,1);
        floorRect(s.x+side*(s.hx-1.10),s.z,.036,s.hz-.6,.012,'#b99966',0);
        floorRect(s.x,s.z+side*(s.hz-.76),s.hx-.55,.24,.011,accent,1);
        floorRect(s.x,s.z+side*(s.hz-1.10),s.hx-.6,.036,.012,'#b99966',0);
      }
      floorRect(s.x,s.z,2.38,6.45,.013,'#c7a46c',0);
      floorRect(s.x,s.z,2.27,6.34,.021,s.color,0);
      for(let j=-5;j<=5;j+=2){
        for(const k of [-1,1]) {
          const x=s.x+k*2.08,z=s.z+j;
          face([[x,.027,z-.43],[x+.09,.027,z],[x,.027,z+.43],[x-.09,.027,z]],'#ceaf74');
        }
      }
    }
    for(const [nx,nz] of [[0,-1],[1,0],[0,1],[-1,0]]){
      const dx=-nz,dz=nx, extent=nx?s.hz:s.hx;
      const wx=s.x+nx*s.hx,wz=s.z+nz*s.hz;
      const local=(u,y,inset=0)=>[wx+dx*u-nx*inset,y,wz+dz*u-nz*inset];
      const panel=(pairs,color,mat=0,inset=0)=>face(pairs.map(([u,y])=>local(u,y,inset)),color,mat);
      const rect=(a,y,b,h,col,mat=0,inset=0)=>panel([[a,y],[b,y],[b,h],[a,h]],col,mat,inset);
      const connects=Boolean(zoneAt(wx+nx*.08,wz+nz*.08));
      const opening=connects?(hall?3.1:extent):0;
      const fixtureWidth=[3.35,3.2,2.38,4.35][s.emblem] ?? 0;
      const spans=connects?[[-extent,-opening],[opening,extent]]:[[-extent,extent]];
      for(const [a,b] of spans){
        if(b-a<.01) continue;
        edges.push([local(a,0),local(b,0)]);
        rect(a,0,b,s.h,'#968676',3);
        rect(a,0,b,.48,'#756859',3,.026);
        rect(a,.44,b,.55,'#ab987d',0,.061);
        rect(a,s.h-.54,b,s.h-.24,'#716252',3,.03);
        rect(a,s.h-.48,b,s.h-.42,'#ba9b70',0,.065);
        for(let u=a+1.25;u<b-.55;u+=3.8){
          if(!connects && Math.abs(u)<fixtureWidth)continue;
          rect(u-.27,.48,u+.27,s.h-.27,'#97816c',3,.08);
          rect(u-.17,.79,u+.16,s.h-.88,'#b4a38c',3,.19);
          rect(u-.22,.81,u-.16,s.h-.89,'#d0b694',0,.20);
          rect(u-.37,.48,u+.37,.81,'#9b8b76',3,.23);
          rect(u-.39,.79,u+.39,.88,'#c9ad8b',0,.26);
          rect(u-.39,s.h-.96,u+.39,s.h-.56,'#bdab91',3,.24);
          rect(u-.43,s.h-.67,u+.43,s.h-.54,'#736251',0,.28);
        }
      }
      if(connects && hall){
        // Voussoirs follow the vaulted mouth, leaving the central opening clear.
        for(let i=0;i<18;i++){
          const a=Math.PI*i/18,b=Math.PI*(i+1)/18;
          const point=(angle,r)=>[r*Math.cos(angle),2.68+r*.61*Math.sin(angle)];
          const l=point(a,3.1),r=point(b,3.1);
          panel([l,r,[r[0],s.h],[l[0],s.h]],'#968676',3);
          panel([l,r,point(b,3.46),point(a,3.46)],i%2?'#beac8f':'#a99980',0,.055);
        }
        for(const k of [-1,1]){
          rect(k*3.1,0,k*3.46,2.69,'#b4a38a',3,.06);
          rect(k*3.17,.23,k*3.38,2.65,'#d3b88a',3,.09);
          rect(k*3.11,2.48,k*3.48,2.61,'#806653',0,.11);
        }
      }
      if(!connects && hall){
        // Each closed wall carries a fixture identifying the chamber.
        if(s.emblem===3){
          rect(-4,.13,4,3.65,'#47342a',2,.16);
          for(let row=0;row<4;row++){
            for(let j=0;j<28;j++){
              const u=-3.8+j*.27,y=.34+row*.79;
              rect(u,y,u+.235,y+.39+(j*17%19)*.013,['#834943','#77714a','#5a6963','#8f684b'][(j+row*3)%4],0,.21);
              rect(u+.024,y+.11,u+.211,y+.136,'#c9ac71',0,.23);
            }
            rect(-4,.21+row*.79,4,.32+row*.79,'#886345',2,.24);
          }
        }else if(s.emblem===2){
          for(let j=-1;j<=1;j++){
            const u=j*1.35;
            panel([[u-.58,1.4],[u+.58,1.4],[u+.58,4.35],[u,5.25],[u-.58,4.35]],'#d5ba85',0,.08);
            panel([[u-.49,1.49],[u+.49,1.49],[u+.49,4.32],[u,5.07],[u-.49,4.32]],j?'#3ea8bb':'#705ac0',5,.11);
            for(let k=0;k<4;k++){
              const y=1.62+k*.63;
              panel([[u,y],[u+.36,y+.35],[u,y+.68],[u-.36,y+.35]],'#444355',0,.15);
              panel([[u,y+.072],[u+.287,y+.35],[u,y+.608],[u-.287,y+.35]],j?'#73dbd3':'#e5a56a',5,.16);
            }
            rect(u-.49,2.735,u+.49,2.77,'#656078',0,.17);
            rect(u-.49,4.18,u+.49,4.22,'#656078',0,.17);
            rect(u-.025,1.52,u+.025,4.34,'#656078',0,.17);
          }
        }else if(s.emblem===1){
          rect(-3,1.48,3,1.71,'#674c37',2,.095);
          rect(-3,2.84,3,3.07,'#674c37',2,.095);
          for(let j=-3;j<=3;j++){
            const u=j*.74;
            rect(u-.044,.69,u+.044,3.74,'#b1895e',2,.16);
            panel([[u-.14,3.65],[u,4.32],[u+.14,3.65],[u,3.46]],'#c4c6bc',0,.19);
          }
        }else{
          for(const j of [-1,0,1]){
            const u=j*2.36,y=j?4.95:5.48;
            panel([[u-.75,y],[u+.75,y],[u+.75,2.54],[u,2.03],[u-.75,2.54]],j?'#355460':s.color,0,.12);
            panel([[u,4.33],[u+.34,3.67],[u,3.02],[u-.34,3.67]],'#dbbd7b',0,.14);
            rect(u-.91,y,u+.91,y+.085,'#b99b62',0,.16);
          }
        }
      }
      if(hall || !connects){
        for(const u of hall?[-extent+1.6,extent-1.6]:[0]){
          rect(u-.12,1.72,u+.12,2.29,'#4e4135',0,.14);
          panel([[u-.07,2.02],[u+.07,2.02],[u+.18,2.54],[u-.18,2.54]],'#775940',0,.23);
          panel([[u-.115,2.54],[u-.135,2.79],[u+.01,3.05],[u+.035,2.85],[u+.12,2.93],[u+.105,2.58]],'#ffa34f',4,.26);
          panel([[u-.073,2.54],[u+.015,2.81],[u+.064,2.54]],'#ffdf91',4,.28);
        }
      }
    }
  }
  const [ox,oy,oz]=orrery;
  face(Array.from({length:64},(_,i)=>[
    ox+Math.cos(i*Math.PI/32)*2.09,.035,oz+Math.sin(i*Math.PI/32)*2.09
  ]),'#393f46',1);
  band(ox,oz,.039,2.04,.10,'#b58d57');
  band(ox,oz,.042,1.86,.035,'#c7a773');
  band(ox,oz,.044,1.16,.045,'#ae8050');
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const mark=(r,t)=>[ox+Math.cos(a+t)*r,.048,oz+Math.sin(a+t)*r];
    face([mark(1.33,0),mark(1.58,-.06),mark(1.75,0),mark(1.58,.06)],'#c6a575');
  }
  for(const [index,r,color] of [[0,1.16,'#dc9c55'],[1,.89,'#fbd794'],[2,.65,'#7dbdc2']]){
    const tilt=[.46,-.68,1.06][index],material=6+index;
    const ring=(a,d)=>[ox+d*Math.cos(a),oy+d*Math.sin(a)*Math.sin(tilt),oz+d*Math.sin(a)*Math.cos(tilt)];
    band(ox,oz,oy,r,.054,color,material,ring);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      face([ring(a-.028,r-.006),ring(a+.028,r-.006),ring(a+.024,r-.105),ring(a-.024,r-.105)],color,material);
    }
  }
  const crown=[ox,oy+.46,oz],tip=[ox,oy-.51,oz];
  const facets=[[ox+.28,oy,oz],[ox,oy,oz+.28],[ox-.28,oy,oz],[ox,oy,oz-.28]];
  for(let i=0;i<4;i++){
    const next=facets[(i+1)%4];
    face([crown,facets[i],next],i%2?'#fff0bd':'#f6b85f',9);
    face([tip,facets[i],next],i%2?'#ec8e50':'#ffd491',9);
  }
  for(let i=0;i<30;i++){
    const a=i*2.39996,r=.35+(i%11)*.125,y=oy+Math.sin(i*1.73)*.86;
    const x=ox+Math.cos(a)*r,z=oz+Math.sin(a)*r,d=.013+(i%4)*.006;
    face([[x-d,y,z],[x,y+d*1.8,z],[x+d,y,z],[x,y-d*1.8,z]],'#ffd598',10);
  }
  function walkable(x,z,radius){
    if(!zoneAt(x,z))return false;
    return edges.every(([[ax,,az],[bx,,bz]])=>{
      const dx=x-Math.max(Math.min(ax,bx),Math.min(x,Math.max(ax,bx)));
      const dz=z-Math.max(Math.min(az,bz),Math.min(z,Math.max(az,bz)));
      return dx*dx+dz*dz>=radius*radius;
    });
  }
  return {surfaces,orrery,zoneAt,walkable};
})();

function createCastleRenderer(){
  const target=document.createElement('canvas');
  const gl=target.getContext('webgl',{alpha:false,antialias:true});
  if(!gl || gl.isContextLost())return null;
  const vert=`
  attribute vec3 p,c;
  attribute float m;
  uniform vec3 eye,orrery;
  uniform vec2 yaw,tilt,scale,shift;
  uniform float time;
  varying vec3 pos,col;
  varying float mat,dist;
  void main(){
    vec3 world=p;
    if(m>3.5 && m<4.5){
      float crown=max(p.y-2.54,0.);
      world.x+=crown*.18*sin(time*9.+p.x+p.z);
      world.z+=crown*.14*cos(time*7.+p.x-p.z);
      world.y+=crown*.16*sin(time*13.+p.x+p.z);
    }
    if(m>5.5){
      vec3 offset=p-orrery;
      float spin=time*(m<6.5?.24:m<7.5?-.44:m<8.5?.66:.69)+(m-6.)*.76;
      offset.xz=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*offset.xz;
      offset.y+=.10*sin(time*1.35);
      if(m>9.5)offset.y+=.18*sin(time*1.9+p.x*4.+p.z*3.);
      world=orrery+offset;
    }
    vec3 v=world-eye;
    float f=-dot(v.xz,yaw),z=f*tilt.y-v.y*tilt.x;
    vec2 xy=vec2(dot(v.xz,vec2(yaw.y,-yaw.x)),v.y*tilt.y+f*tilt.x);
    gl_Position=vec4(xy*scale+shift*z,1.002*z-.36,z);
    pos=world;col=c;mat=m;dist=z;
  }`;
  const frag=`
  precision highp float;
  uniform vec3 eye,orrery;
  uniform float time;
  varying vec3 pos,col;
  varying float mat,dist;
  float noise(vec2 v){return fract(sin(dot(mod(v,128.),vec2(12.73,78.19)))*4375.5);}
  float lantern(vec2 offset){
    float range=length(vec3(offset,pos.y-2.73));
    float phase=dot(pos.xz-offset,vec2(2.17,4.23));
    float flicker=.90+.064*sin(time*7.7+phase)+.036*sin(time*12.8+phase*1.6);
    return exp(-range*.83)*flicker;
  }
  float torchlight(){
    vec2 room=vec2(30.,28.)*step(vec2(15.,14.),pos.xz);
    vec2 delta=pos.xz-room,side=2.*step(0.,delta)-1.,p=abs(delta);
    if(p.x<10.01 && p.y<9.01){
      return lantern(delta-side*vec2(8.4,8.73))+lantern(delta-side*vec2(9.73,7.4));
    }
    if(p.x>10.){
      return lantern(vec2(pos.x-15.,delta.y-side.y*2.83));
    }
    return lantern(vec2(delta.x-side.x*2.83,pos.z-14.));
  }
  vec3 stainedLight(vec3 p){
    float run=39.85-p.x;
    if(run<0. || run>10.4)return vec3(0.);
    float vertical=(p.y-3.85+.48*run)/(.68+.062*run);
    float across=(p.z-28.+.14*run)/(1.+.085*run);
    float extent=1.-smoothstep(8.1,10.4,run);
    float shape=extent*(1.-smoothstep(.42,1.,abs(vertical)));
    float teal=1.-smoothstep(.15,.43,min(abs(across-1.11),abs(across+1.11)));
    float lilac=1.-smoothstep(.19,.50,abs(across));
    return shape*(teal*vec3(.09,.61,.80)+lilac*vec3(.61,.33,.79));
  }
  vec3 chapelLight(){
    vec3 light=stainedLight(pos)*.76;
    float across=pos.x-eye.x;
    if(abs(across)<.0001)return light;
    vec2 span=(vec2(29.45,39.85)-eye.x)/across;
    float start=max(0.,min(span.x,span.y)),end=min(1.,max(span.x,span.y));
    if(end<=start)return light;
    vec3 ray=pos-eye;
    float stride=(end-start)/6.;
    vec3 mist=vec3(0.);
    for(int i=0;i<6;i++){
      vec3 p=eye+ray*(start+stride*(float(i)+.5));
      float ripple=.87+.13*sin(time*.8+p.x*1.4+p.y*2.+p.z*2.7);
      mist+=stainedLight(p)*ripple;
    }
    return light+mist*min(.34,length(ray)*stride*.075);
  }
  void main(){
    vec3 color=col;
    if(mat>.5 && mat<3.5){
      vec2 uv=pos.xz;
      if(mat>2.5)uv=vec2(pos.x+pos.z,pos.y)*vec2(.75,1.93);
      else if(mat<1.5)uv*=vec2(.67,1.06);
      else uv=vec2(pos.x+pos.z,pos.y+pos.z*.11)*vec2(.37,3.);
      uv.x+=mod(floor(uv.y),2.)*.5;
      vec2 cell=floor(uv),edge=min(fract(uv),1.-fract(uv));
      float bevel=smoothstep(.011,.042,min(edge.x,edge.y));
      float grain=noise(floor(pos.xz*26.+pos.y*33.));
      color*=mix(.45,.81+.21*noise(cell),bevel)+.07*grain;
      color+=.035*smoothstep(.97,.995,grain)*bevel;
    }
    vec3 air=vec3(0.);
    if(mat<3.5){
      vec2 chamber=smoothstep(vec2(10.,9.),vec2(20.,19.),pos.xz);
      vec3 ambient=mix(mix(vec3(.71,.64,.59),vec3(.57,.71,.81),chamber.x),
                       mix(vec3(.70,.71,.55),vec3(.57,.57,.79),chamber.x),chamber.y);
      color*=ambient*(.87+.13*clamp(pos.y/4.,0.,1.));
      float glow=torchlight();
      color+=glow*vec3(.61,.28,.08);
    }else{
      color*=1.14;
    }
    if(eye.x>20. && eye.z>18. && pos.x>27. && pos.z>18.)air+=chapelLight();
    if(eye.x<10. && eye.z<9. && pos.x<10. && pos.z<9.){
      vec3 ray=pos-eye,center=orrery+vec3(0.,.10*sin(time*1.35),0.);
      vec3 toCore=center-eye;
      vec3 nearest=ray*clamp(dot(toCore,ray)/max(dot(ray,ray),.0001),0.,1.);
      float radius=length(toCore-nearest);
      float pulse=.88+.12*sin(time*1.8);
      float halo=exp(-radius*radius*3.)*.28+exp(-radius*radius*.7)*.07;
      float floorRadius=length(pos.xz-orrery.xz);
      float wave=abs(floorRadius-mod(time*.80,2.4));
      float trace=exp(-18.*wave)*exp(-floorRadius*.35)*(1.-smoothstep(.05,.25,pos.y));
      float bounce=exp(-length((pos-orrery)*vec3(.64,.39,.64))*1.65);
      air+=vec3(.96,.54,.23)*pulse*(halo+bounce*.48+trace*.32);
    }
    float fog=smoothstep(7.,46.,dist)*.73;
    gl_FragColor=vec4(mix(color,vec3(.12,.112,.14),fog)+air*(1.-fog*.75),1.);
  }`;
  function shader(type,src){
    const obj=gl.createShader(type);gl.shaderSource(obj,src);gl.compileShader(obj);return obj;
  }
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,vert));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,frag));
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
  gl.useProgram(program);
  const data=[];
  for(const {points,color,material} of castle.surfaces){
    const rgb=parseInt(color.slice(1),16);
    for(let i=1;i<points.length-1;i++)for(const p of [points[0],points[i],points[i+1]])
      data.push(...p,(rgb>>16)/255,(rgb>>8&255)/255,(rgb&255)/255,material);
  }
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
  for(const [name,n,offset] of [['p',3,0],['c',3,12],['m',1,24]]){
    const attr=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,n,gl.FLOAT,false,28,offset);
  }
  const loc=Object.fromEntries(['eye','yaw','tilt','scale','shift','time','orrery'].map(key=>[key,gl.getUniformLocation(program,key)]));
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  gl.uniform3fv(loc.orrery,castle.orrery);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(.12,.11,.13,1);
  return time=>{
    if(gl.isContextLost())return false;
    if(!width || !height)return false;
    const density=Math.min(1.35,Math.sqrt(1000000/(width*height)));
    const w=Math.max(1,Math.min(canvas.width,Math.round(width*density)));
    const h=Math.max(1,Math.min(canvas.height,Math.round(height*density)));
    if(w!==target.width||h!==target.height){target.width=w;target.height=h;gl.viewport(0,0,w,h);}
    gl.uniform1f(loc.time,reducedMotion.matches?0:time);
    gl.uniform3f(loc.eye,camera.x,camera.y,camera.z);gl.uniform2f(loc.yaw,sinCam,cosCam);gl.uniform2f(loc.tilt,sinPitch,cosPitch);
    gl.uniform2f(loc.scale,2*camera.focal/width,2*camera.focal/height);gl.uniform2f(loc.shift,2*centerX/width-1,1-2*centerY/height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,data.length/7);
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(target,0,0,width,height);return true;
  };
}
