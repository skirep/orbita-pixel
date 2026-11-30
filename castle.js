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
  function face(points,color,material=0){
    surfaces.push({points,color,material});
  }
  function floorRect(x,z,hx,hz,y,color,material){
    face([[x-hx,y,z-hz],[x+hx,y,z-hz],[x+hx,y,z+hz],[x-hx,y,z+hz]],color,material);
  }
  for(const s of zones){
    const hall=s.emblem!==undefined;
    floorRect(s.x,s.z,s.hx,s.hz,0,'#827564',1);
    floorRect(s.x,s.z,s.hx,s.hz,s.h,hall?'#574638':'#514946',2);
    if(hall){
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
      const spans=connects?[[-extent,-opening],[opening,extent]]:[[-extent,extent]];
      for(const [a,b] of spans){
        if(b-a<.01) continue;
        edges.push([local(a,0),local(b,0)]);
        rect(a,0,b,s.h,'#968676',3);
        rect(a,0,b,.48,'#756859',3,.026);
        rect(a,s.h-.48,b,s.h-.24,'#716252',3,.03);
        for(let u=a+1.25;u<b-.55;u+=3.8){
          rect(u-.22,.48,u+.22,s.h-.27,'#b4a38c',3,.08);
          rect(u-.34,.48,u+.34,.81,'#9b8b76',3,.11);
          rect(u-.37,s.h-.96,u+.37,s.h-.51,'#bdab91',3,.12);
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
        for(const k of [-1,1]) rect(k*3.1,0,k*3.46,2.69,'#b4a38a',3,.06);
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
            panel([[u-.49,1.49],[u+.49,1.49],[u+.49,4.32],[u,5.07],[u-.49,4.32]],j?'#688d9f':'#b16b78',0,.11);
            for(let k=0;k<4;k++){
              const y=1.62+k*.63;
              panel([[u,y],[u+.33,y+.35],[u,y+.68],[u-.33,y+.35]],j?'#b8b597':'#d5a35b',0,.14);
            }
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
      if(hall){
        for(const k of [-1,1]){
          const u=k*(extent-1.6);
          rect(u-.12,1.72,u+.12,2.29,'#4e4135',0,.14);
          panel([[u-.07,2.02],[u+.07,2.02],[u+.18,2.54],[u-.18,2.54]],'#775940',0,.23);
          panel([[u-.115,2.54],[u-.135,2.79],[u+.01,3.05],[u+.035,2.85],[u+.12,2.93],[u+.105,2.58]],'#ffa34f',4,.26);
          panel([[u-.073,2.54],[u+.015,2.81],[u+.064,2.54]],'#ffdf91',4,.28);
        }
      }
    }
  }
  function walkable(x,z,radius){
    if(!zoneAt(x,z))return false;
    return edges.every(([[ax,,az],[bx,,bz]])=>{
      const dx=x-Math.max(Math.min(ax,bx),Math.min(x,Math.max(ax,bx)));
      const dz=z-Math.max(Math.min(az,bz),Math.min(z,Math.max(az,bz)));
      return dx*dx+dz*dz>=radius*radius;
    });
  }
  return {surfaces,zoneAt,walkable};
})();

function createCastleRenderer(){
  const target=document.createElement('canvas');
  const gl=target.getContext('webgl',{alpha:false,antialias:true});
  if(!gl || gl.isContextLost())return null;
  const vert=`attribute vec3 p,c;attribute float m;uniform vec3 eye;uniform vec2 yaw,tilt,scale,shift;
  varying vec3 pos,col;varying float mat,dist;
  void main(){vec3 v=p-eye;float f=-dot(v.xz,yaw);float z=f*tilt.y-v.y*tilt.x;
  vec2 xy=vec2(dot(v.xz,vec2(yaw.y,-yaw.x)),v.y*tilt.y+f*tilt.x);
  gl_Position=vec4(xy*scale+shift*z,1.002*z-.28,z);pos=p;col=c;mat=m;dist=z;}`;
  const frag=`precision highp float;varying vec3 pos,col;varying float mat,dist;
  float noise(vec2 v){return fract(sin(dot(mod(v,128.),vec2(12.73,78.19)))*4375.5);}
  void main(){vec3 color=col;
  if(mat>.5 && mat<3.5){
    vec2 uv=pos.xz;
    if(mat>2.5)uv=vec2(pos.x+pos.z,pos.y)*vec2(.75,1.93);
    else if(mat<1.5)uv*=vec2(.67,1.06);
    else uv=vec2(pos.x+pos.z,pos.y+pos.z*.11)*vec2(.37,3.);
    uv.x+=mod(floor(uv.y),2.)*.5;
    vec2 cell=floor(uv),edge=min(fract(uv),1.-fract(uv));
    float seam=smoothstep(.011,.045,min(edge.x,edge.y));
    color*=mix(.53,.87+.19*noise(cell),seam)+.042*noise(floor(pos.xz*17.+pos.y*23.));
  }
  float glow=0.;
  if(mat<3.5){
    vec2 cell=pos.xz-vec2(30.,28.)*clamp(floor((pos.xz+vec2(15.,14.))/vec2(30.,28.)),0.,1.);
    vec2 delta=abs(cell)-vec2(10.,9.);
    float d=min(length(delta+vec2(1.6,0.)),length(delta+vec2(0.,1.6)));
    glow=exp(-.65*length(vec2(d,pos.y-2.7)));
  }
  color=color*vec3(.86,.87,.91)+glow*vec3(.49,.22,.043);
  gl_FragColor=vec4(mix(color,vec3(.14,.125,.13),smoothstep(8.,61.,dist)*.76),1.);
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
  const loc=Object.fromEntries(['eye','yaw','tilt','scale','shift'].map(key=>[key,gl.getUniformLocation(program,key)]));
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(.12,.11,.13,1);
  return ()=>{
    if(gl.isContextLost())return false;
    const w=Math.min(canvas.width,Math.round(width*1.35)),h=Math.min(canvas.height,Math.round(height*1.35));
    if(w!==target.width||h!==target.height){target.width=w;target.height=h;gl.viewport(0,0,w,h);}
    gl.uniform3f(loc.eye,camera.x,camera.y,camera.z);gl.uniform2f(loc.yaw,sinCam,cosCam);gl.uniform2f(loc.tilt,sinPitch,cosPitch);
    gl.uniform2f(loc.scale,2*camera.focal/width,2*camera.focal/height);gl.uniform2f(loc.shift,2*centerX/width-1,1-2*centerY/height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,data.length/7);
    ctx.drawImage(target,0,0,width,height);return true;
  };
}
