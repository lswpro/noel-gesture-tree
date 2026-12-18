'use strict';
(()=>{
const $=id=>document.getElementById(id), TAU=2*Math.PI, {sin,cos,sqrt,exp,pow,abs,min,max,hypot,atan2,floor,round,PI}=Math;
const clamp=(v,l=0,h=1)=>min(h,max(l,v)),lerp=(a,b,k)=>a+(b-a)*k,ease=x=>x*x*(3-2*x);
let seed=241223;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296), range=(a,b)=>lerp(a,b,rand()),pick=a=>a[floor(rand()*a.length)];
const world=$('world'), back=$('night').getContext('2d'), front=$('fx').getContext('2d');
let W=0,H=0,D=1,U=1,base=0,cx=0,cy=0,t=0,dt=0,elapsed=0,now=0;
let yaw=-1.22,pitch=.065,zoom=1,turn=-1.22,tilt=.065,scale=1,spread=0,targetSpread=0,pulseAt=-10,pulse=0,flurry=0;
let C=1,S=0,A=1,B=0,theme=0,auto=true,session=null,music=false;
// Hand height is a screen-space translation, independent of 3D pitch.
// Keep the base of the tree and camera coordinates separate from the UI.
let lift=0,liftGoal=0,ground=0,panSign=1;
function panFromPalm(){
 auto=false;
 turn=(handX-.5)*3.4*panSign;
 liftGoal=clamp((handY-.5)*.31,-.102,.102);
 tilt=clamp(.055+(handY-.5)*.088,.018,.092)
}
$('reversePan').onclick=()=>{
 panSign*=-1;$('reversePan').setAttribute('aria-pressed',String(panSign<0));
 if(t-lastSeen<.28&&!session)panFromPalm();
 note('已反转左右旋转方向',1200)
};
const looks=[
 {name:'松绿鎏金',dust:['#088c68','#16d58e','#48ffc6','#abffe5','#ffedb3'],glow:'#19d7a3',gold:'#ffac3b',hot:'#ffe6a7'},
 {name:'冰蓝月光',dust:['#307adc','#32d3ff','#81e9ff','#caeaff','#fff5ed'],glow:'#59bbff',gold:'#a8baff',hot:'#e2fcff'},
 {name:'玫瑰星云',dust:['#a959ed','#fa6bac','#ff99a2','#ffd7fc','#fff6af'],glow:'#ff65b5',gold:'#ff8348',hot:'#ffddab'}
];
function canvas(w,h=w){const el=document.createElement('canvas');el.width=w;el.height=h;return el}
function fillCircle(ctx,x,y,r,col){ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill()}
function poly(ctx,pts,col){ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)ctx.lineTo(...pts[i]);ctx.closePath();ctx.fill()}
const sprites=new Map();
function soft(col){
 if(sprites.has(col))return sprites.get(col);
 let c=canvas(128),g=c.getContext('2d'),grad=g.createRadialGradient(64,64,0,64,64,64);
 for(const [x,a] of [[0,'ff'],[.11,'b0'],[.24,'66'],[.45,'27'],[.72,'0a'],[1,'00']])grad.addColorStop(x,col+a);
 g.fillStyle=grad;g.fillRect(0,0,128,128);sprites.set(col,c);return c
}
function stamp(g,img,x,y,r,a=1,ry=r){if(a<=.001||r<=0)return;g.globalAlpha=min(1,a);g.drawImage(img,x-r,y-ry,r*2,ry*2)}
function glow(g,x,y,r,col,a=1,ry=r){stamp(g,soft(col),x,y,r,a,ry)}
function gleam(g,x,y,r,col,alpha=1,angle=0){
 if(alpha<.01)return;
 g.save();g.translate(x,y);g.rotate(angle);glow(g,0,0,r*1.4,col,alpha*.76);
 g.globalAlpha=min(1,alpha);poly(g,[[0,-r],[r*.092,-r*.095],[r*.76,0],[r*.092,r*.095],[0,r],[-r*.092,r*.095],[-r*.76,0],[-r*.092,-r*.095]],'#fff9df');g.restore()
}
function resize(){
 W=innerWidth;H=innerHeight;D=min(2,devicePixelRatio||1,max(1,1900/W));
 for(const ctx of [front,back]){
  ctx.canvas.width=Math.round(W*D);ctx.canvas.height=Math.round(H*D);
  ctx.setTransform(D,0,0,D,0,0);
 }
 points.resize();cx=W*.5;
 ground=min(H*.807,H-(H<=650?88:146));base=ground;
 makeWeather();
}
let noteTimer;
function note(s,ms=2000){
 clearTimeout(noteTimer);$('toast').textContent=s;$('toast').style.opacity=1;
 noteTimer=setTimeout(()=>$('toast').style.opacity=0,ms)
}
// Particle buffer. A native Canvas renderer also works on machines without WebGL.
function particleEngine(){
 let el=$('fir'),gl=el.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,powerPreference:'low-power'}),ctx,program,screen;
 const buf=new Float32Array(131072*8);let p=0,opaqueCount=0,additive=false;
 const rgbMap=new Map();
 function rgb(s){if(!rgbMap.has(s)){let v=parseInt(s.slice(1),16);rgbMap.set(s,[(v>>16)/255,(v>>8&255)/255,(v&255)/255])}return rgbMap.get(s)}
 function fallback(){if(ctx)return;const e=document.createElement('canvas');e.id='fir';el.replaceWith(e);el=e;gl=null;ctx=e.getContext('2d');size()}
 function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));gl.attachShader(program,s)}
 if(gl)try{
  program=gl.createProgram();
  shader(gl.VERTEX_SHADER,`
   attribute vec4 xySizeType,rgba;
   uniform vec3 screen;
   varying lowp vec4 color;
   varying lowp float mode;
   void main(){
    gl_Position=vec4(xySizeType.xy/screen.xy*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
    gl_PointSize=max(1.,xySizeType.z*screen.z);
    color=rgba;mode=xySizeType.w;
   }`);
  shader(gl.FRAGMENT_SHADER,`
   precision mediump float;
   varying lowp vec4 color;
   varying lowp float mode;
   void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r2=dot(p,p);
    if(r2>1.) discard;
    float v=1.-r2;
    if(mode<.5){
     float a=v*v*color.a;gl_FragColor=vec4(color.rgb*a,a);
    } else {
     float a=mode<1.5?min(1.,v*1.65):v*v*v*v*v;
     gl_FragColor=vec4(color.rgb*a*color.a,a*color.a*.6);
    }
   }`);
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('point program');
  gl.useProgram(program);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,buf.byteLength,gl.STREAM_DRAW);
  ['xySizeType','rgba'].forEach((name,i)=>{let k=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(k);gl.vertexAttribPointer(k,4,gl.FLOAT,false,32,i*16)});
  screen=gl.getUniformLocation(program,'screen');gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  el.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()})
 }catch(err){console.warn(err);fallback()}
 else fallback();
 function size(){el.width=Math.round(W*D);el.height=Math.round(H*D);if(gl){gl.viewport(0,0,el.width,el.height);gl.uniform3f(screen,W,H,D)}else ctx.setTransform(D,0,0,D,0,0)}
 function begin(){p=opaqueCount=0;additive=false;if(ctx){ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,W,H)}}
 function add(x,y,d,col,opacity,kind=1){
  if(p>=buf.length||opacity<.009||x<-d||y<-d||x>W+d||y>H+d)return;
  if(gl){
   if(kind===0)opaqueCount++;
   const f=rgb(col);
   buf[p++]=x;buf[p++]=y;buf[p++]=d;buf[p++]=kind;
   buf[p++]=f[0];buf[p++]=f[1];buf[p++]=f[2];buf[p++]=opacity;
  }else{
   if(kind===0){stamp(ctx,soft(col),x,y,d*.77,opacity);return}
   if(!additive){ctx.globalCompositeOperation='lighter';additive=true}
   if(kind===2)stamp(ctx,soft(col),x,y,d*.6,opacity);
   else{ctx.globalAlpha=min(1,opacity*.86);ctx.fillStyle=col;ctx.fillRect(x-d*.46,y-d*.46,d*.92,d*.92)}
  }
 }
 function flush(){if(gl){gl.clear(gl.COLOR_BUFFER_BIT);gl.bufferSubData(gl.ARRAY_BUFFER,0,buf.subarray(0,p));gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.drawArrays(gl.POINTS,0,opaqueCount);
   gl.blendFunc(gl.ONE,gl.ONE);
   gl.drawArrays(gl.POINTS,opaqueCount,p/8-opaqueCount)}}
 return {begin,add,flush,resize:size}
}
const points=particleEngine();
function drawStar(g,x,y,r,rot,a,bright){
 if(a<=.003)return;
 g.save();g.translate(x,y);g.rotate(rot);g.globalCompositeOperation='lighter';
 glow(g,0,0,r*4.8,'#ff8616',a*(.62+bright*.26));glow(g,0,0,r*2,'#ffd74d',a*.88);
 gleam(g,0,0,r*(1.52+bright*.32),'#ffd76d',a*.74,.05);
 g.globalAlpha=a;g.globalCompositeOperation='source-over';
 const v=[];
 for(let j=0;j<10;j++){let angle=(j*.2-.5)*PI,d=r*(j%2?.433:1);v.push([cos(angle)*d,sin(angle)*d])}
 for(let j=0;j<10;j++){
  poly(g,[[0,0],v[j],v[(j+1)%10]],['#ffe391','#fffbc8','#ffe38b','#fffcdb','#ffbd40','#ffe677','#ffb943','#ffed9a','#fff6b8','#fffef3'][j])
 }
 g.lineWidth=max(.8,r*.039);g.strokeStyle='#fffcd2';g.beginPath();for(let v0 of v)g.lineTo(...v0);g.closePath();g.stroke();
 g.globalCompositeOperation='lighter';glow(g,0,0,r*1.25,'#ffb83a',.72*a);
 g.restore()
}
// The tree, its winding cord and the five-pointed crown are all point clouds.
const particles=[],flares=[];
const jitter=()=>rand()+rand()+rand()-1.5;
function addDot(radius,angle,h,size,kind,color,alpha,path=0){
 const r=pow(rand(),.65),u=6.5*r+floor(rand()*5)*TAU/5+(rand()-.5)*.74;
 particles.push({x:radius*cos(angle),z:radius*sin(angle),h,size,kind,color,alpha,path,
  ph:range(0,TAU),ir:1/max(.015,radius),sx:r*cos(u),sz:r*sin(u),sy:jitter()*(.115+r*.18)})
}
function radiusAt(h){return .354*pow(clamp((.964-h)/.95),.938)}
function surface(h,a){
 return radiusAt(h)*(1+.028*sin(a*5+9*h)+.023*cos(a*9-13*h)+.022*sin(a*3+h*32))
}
function needles(){
 // Each strand starts deep inside the tree before bending down and out.
 for(let row=0;row<15;row++){
  const level=.025+.061*row;
  const branches=round(29-19*row/14),rot=row*2.4+rand()*.5;
  for(let j=0;j<branches;j++){
   const a=rot+TAU*(j+range(-.2,.2))/branches;
   const foot=level+range(-.016,.016)+.011*sin(3*a+row*.64);
   const width=surface(foot,a)*range(.905,1.042),lift=min(.15,.946-foot)*range(.65,1.01);
   const curl=range(-.17,.16),tilt0=range(-.32,.32);
   const count=round(29+width*123);
   for(let i=0;i<count;i++){
    const p=pow(rand(),.75),d=1-p,rim=rand(),drift=jitter();
    const az=a+curl*d+tilt0*p*d+drift*(.074+d*.21);
    const r=(.47+.53*p)*width+range(-.004,.004);
    const h=foot+lift*(d**1.24)+.016*sin(PI*1.75*p)*p+.021*abs(drift)+jitter()*.023;
    const color=rim<.25?0:rim<.64?1:rim<.88?2:rim<.975?3:4;
    const size=.00145+.0043*rand()**2+.00125*p;
    addDot(r,az,h,size,0,color,range(.43,1)*(.58+p*.52))
   }
  }
 }
 // Scattered bright tips, with a sparse edge where the lights dissolve into space.
 for(let i=0;i<5400;i++){
  const h=.01+.935*(1-sqrt(rand())),a=rand()*TAU,fade=i<1020;
  const r=surface(h,a)*(fade?range(1,1.19):range(.74,1.02));
  const size=.0012+.0042*pow(rand(),3);
  addDot(r,a,h+jitter()*(fade?.05:.015),size,0,pick([0,1,1,2,2,3,3,4]),range(.36,.93)*(fade?.54:1))
 }
}

// A single strand, suspended at uneven intervals. Each span has its own
// slack, contact radius and height. Tangents are continuous at the ties.
function windLights(){
 const knots=[
  [0,.024],[.19,.089],[.70,.179],[1.04,.216],[1.50,.347],[1.83,.368],
  [2.16,.46],[2.73,.559],[3.02,.617],[3.33,.676],[3.85,.748],
  [4.16,.82],[4.59,.887],[4.90,.913],[5.36,.956]
 ];
 const slack=[.02,.05,.034,.058,.048,.043,.072,.036,.025,.04,.018,.029,.012,.013];
 const slope=knots.map(([x,h],i)=>{
  const [x0,h0]=knots[max(0,i-1)],[x1,h1]=knots[min(knots.length-1,i+1)];
  return (h1-h0)/(x1-x0)
 });
 const cord=[];
 let length=0;
 for(let i=0;i<knots.length-1;i++){
  const [a,y]=knots[i],[b,z]=knots[i+1],n=round(520*(b-a));
  for(let j=0;j<n;j++){
   const f=j/n,q=lerp(a,b,f),dip=pow(sin(PI*f),1.23);
   const l=1-f,span=b-a;
   const height=lerp(y,z,ease(f))+f*l*span*(l*slope[i]-f*slope[i+1]);
   const h=height-slack[i]*dip+.0028*sin(14*q+.3)+.0015*sin(26*q);
   const az=TAU*q-1.15;
   const r=(surface(h,az)*.54+radiusAt(h)*.46)*(.972+.029*dip)+.003+.0026*sin(q*15+.2);
   const p={x:r*cos(az),z:r*sin(az),h,az,r,length:0};
   if(cord.length){
    const last=cord[cord.length-1];length+=hypot(p.x-last.x,p.z-last.z,p.h-last.h)
   }
   p.length=length;cord.push(p)
  }
 }
 // Sample along the actual length, avoiding a bright solid knot at the top.
 let cursor=1,nextLight=.003;
 for(let s=0;s<length;s+=range(.0008,.0021)){
  while(cursor<cord.length-1&&cord[cursor].length<s)cursor++;
  const u=cord[cursor-1],v=cord[cursor],f=(s-u.length)/(v.length-u.length);
  const a=lerp(u.az,v.az,f),h=lerp(u.h,v.h,f),r=lerp(u.r,v.r,f),path=s/length;
  const bloom=.7+.3*sin(20*s)+.22*cos(8.6*s);
  const width=.003+.004*bloom;
  addDot(r+width*jitter(),a,h+width*jitter(),range(.00155,.00405),1,rand()>.69?1:0,range(.6,1),path);
  if(rand()<.68)addDot(r+.011*jitter(),a,h+.019*jitter(),range(.0013,.0031),1,0,range(.22,.74),path);
  if(s>=nextLight){
   addDot(r+.002,a,h,range(.0031,.0065),2,1,range(.78,1),path);
   nextLight+=range(.015,.037)
  }
 }
}
function starDust(){
 const corners=Array.from({length:10},(_,i)=>{
  const a=PI*.5+.2*PI*i,r=i%2?.405:1;return [r*cos(a),r*sin(a)]
 });
 for(let i=0;i<880;i++){
  const k=i%10,u=corners[k],v=corners[(k+1)%10],f=rand(),d=i<456?1+jitter()*.046:pow(rand(),.58);
  const x=.052*(lerp(u[0],v[0],f)*d+.032*jitter()),y=.052*(lerp(u[1],v[1],f)*d+.032*jitter());
  addDot(x,0,1+y,range(.0009,.0034),3,rand()<.66?0:1,range(.48,.94))
 }
}
needles();windLights();starDust();
// Warm, individual sparks on the outermost needles; no solid geometry.
for(let i=0;i<750;i++){
 const h=.017+.92*(1-sqrt(rand())),a=rand()*TAU;
 addDot(surface(h,a)*range(.78,1.07),a,h,range(.0016,.0058),4,0,range(.39,.98))
}
for(let i=0;i<1440;i++){
 const a=rand()*TAU,r=.42*sqrt(rand());
 addDot(r,a,jitter()*.016-.017,range(.0009,.0029),5,i%3,range(.14,.63))
}
// Leave gaps around the golden garland. Keep each little light fixed to a
// branch in 3D so its parallax and its travel into the spiral match the needles.
const lanterns=[
 ['#ff173f','#3385ff','#b94cff','#ff6230','#1bdfff','#ff3992'],
 ['#ff609a','#38c5ff','#c27aff','#ffab59','#39f7dc','#877fff'],
 ['#ff3856','#56bdff','#ac66ff','#ffaf38','#2effd9','#ff7cb2']
];
function lightTree(){
 const anchors=particles.filter(o=>o.kind===2),placed=[];
 const dist=(x,z,h,o)=>(x-o.x)**2+(z-o.z)**2+(h-o.h)**2;
 for(let i=0;i<2000&&placed.length<192;i++){
  const h=.032+.866*(1-sqrt(rand())),a=TAU*rand();
  const r=surface(h,a)*range(.96,1.042),x=r*cos(a),z=r*sin(a);
  if(anchors.some(o=>dist(x,z,h,o)<.00083)||placed.some(o=>dist(x,z,h,o)<.00255))continue;
  let hue=floor(rand()*6);
  for(let j=0;j<5&&placed.some(o=>o.color===hue&&dist(x,z,h,o)<.018);j++)hue=(hue+1)%6;
  addDot(r,a,h,range(.0047,.0073),6,hue,range(.76,1),a);
  placed.push(particles[particles.length-1])
 }
}
lightTree();
function tree(){
 const k=1-spread,P=looks[theme],wave=(t-pulseAt)*.95;
 C=cos(yaw);S=sin(yaw);A=cos(pitch);B=sin(pitch);
 const gy=base-U*.5*A;cy=gy;
 back.globalCompositeOperation='lighter';
 glow(back,cx,gy+.115*U,.61*U,P.glow,k*(.112+pulse*.06),.68*U);
 glow(back,cx,base+.016*U,.51*U,P.glow,k*.17,.073*U);
 glow(back,cx,gy,U*.32,P.gold,spread*.94);
 const peak=base-U*A;
 glow(back,cx,peak,U*.21,P.gold,k*(.35+pulse*.3));
 glow(back,cx,peak,U*.078,P.gold,k*(.54+.08*sin(t*2.1)));
 back.globalAlpha=1;
 const off=t*.16+yaw,cs=cos(off),ss=sin(off),sw=min(W*.43,U*1.25),sh=U*(.29+B*.58);
 const unit=max(320,U),n=particles.length,bead=t*.185%1;
 flares.length=0;
 for(let i=0;i<n;i++){
  const o=particles[i],kind=o.kind;
  let x=o.x*C+o.z*S,z=o.z*C-o.x*S,h=o.h;
  const dp=1+z*.102,blink=sin(o.ph+t*(1.4+.36*o.ph));
  let kick=0;
  if(wave<1.42){let d=(wave-(1-h))*7;kick=1/(1+d*d)*pulse}
  let px=cx+U*x*dp*(1+.18*kick),py=gy+U*((.5-h)*A+z*B)*dp;
  if(kind===3){px=cx+U*o.x*(1+kick*.31);py=peak-U*(h-1)*(1+kick*.31)}
  if(spread>.0001){
   const dx=sw*(o.sx*cs+o.sz*ss);
   px=lerp(px,cx+dx,spread);
   py=lerp(py,gy+sh*(o.sz*cs-o.sx*ss)+U*o.sy-dx*.177,spread)
  }
  const face=clamp(z*o.ir,-1,1);
  let d=unit*o.size*dp*(1+kick*1.5)*(1-.3*spread);
  const flicker=.76+.24*blink;
  let a=o.alpha*flicker;
  if(kind===0){
   const col=P.dust[o.color],dep=.22+.78*clamp(.40+.73*face);
   a*=lerp(dep,.59,spread)*(1+kick*.9);
   points.add(px,py,d,col,a);
   if(o.size>.0037){
    points.add(px,py,d*5.6,col,a*.235,2);
    if(blink>.87&&a>.55&&i%14===0)flares.push(px,py,d*3.6,col,a*(blink-.87)*7.4)
   }
  }else if(kind===6){
   const lamp=lanterns[theme][o.color];
   const roll=.5+.5*sin(t*1.43+h*12+o.path*.77);
   const faceLight=ease(clamp((face+.05)*1.36));
   const level=o.alpha*(.68+.22*blink+.17*roll)*lerp(.025+.975*faceLight,.6,spread);
   const size=d*(1-.39*spread)*(1+.11*roll);
   points.add(px,py,size*9.5,lamp,level*.45,2);
   points.add(px,py,size*4.7,lamp,level*.84,2);
   points.add(px,py,size*1.23,lamp,level*1.27);
   points.add(px,py,size*.52,'#fff7e7',level*1.35);
   if(k>.6&&blink>.88&&level>.67)flares.push(px,py,size*2.2,lamp,(blink-.88)*4.8*level)
  }else if(kind===4){
   let v=a*clamp(face*1.45+.24);
   points.add(px,py,d,P.hot,v*1.45);
   points.add(px,py,d*8,P.gold,v*.35,2);
   if(v>.62&&blink>.84)flares.push(px,py,d*3.6,P.hot,(blink-.84)*5*v)
  }else if(kind===5){
   const driftY=U*(.028-B+.012)*z;
   points.add(px,py+driftY*k,d,o.color===0?P.hot:P.dust[2],a);
  }else if(kind<3){
   const light=.051+.949*ease(clamp((face+.335)*1.36));
   let dpath=abs(o.path-bead);dpath=min(dpath,1-dpath);
   const flash=clamp(1-dpath*25)*k;
   const col=o.color?P.hot:P.gold;
   a*=lerp(light,.61,spread)*(1+flash*.84);
   if(kind===1){
    points.add(px,py,d,col,a);
    if(i%4===1)points.add(px,py,d*8,P.gold,a*.137,2)
   }else{
    points.add(px,py,d*12,P.gold,a*.45,2);
    points.add(px,py,d*4.8,P.gold,a*.65,2);
    points.add(px,py,d,'#fff8d5',a*1.48);
    if(blink>.76&&a>.64&&i%3===0)flares.push(px,py,d*(3.2+flash),P.hot,(blink-.76)*a*4)
   }
  }else{
   points.add(px,py,d,o.color?P.hot:P.gold,a);
   if(i%6===0)points.add(px,py,d*5,P.gold,a*.2,2)
  }
 }
 drawInk();points.flush();
 front.globalCompositeOperation='lighter';
 for(let i=0;i<flares.length;i+=5)gleam(front,flares[i],flares[i+1],flares[i+2],flares[i+3],flares[i+4],.10);
 if(k>.01){
  glow(front,cx,peak,.025*U,P.hot,k*.78);
  gleam(front,cx,peak,U*(.023+.005*sin(t*2.3)+.021*pulse),P.hot,k*.83,.045);
  glow(front,cx,peak,.132*U,P.gold,k*.45,.0026*U)
 }
 if(spread>.07)gleam(front,cx,gy,.115*U,'#ffd693',spread,-.13);
 if(wave<1.2){
  const a=clamp((1.05-wave)*2.4);
  for(let j=0;j<110;j++){
   let x=cos(j*2.4+t),z=sin(j*2.4+t),r=U*(wave*.59+.03);
   let y=lerp(peak,gy,spread)+U*wave*.96*k+z*r*(.2+.8*spread);
   glow(front,cx+r*x,y,3+(j%6),P.hot,a*.9)
  }
 }
 front.globalAlpha=1
}
// Snow in three depths: small distant snow, rotating crystals and defocused flakes.
const flakes=[],crystals=[];
let snowMode=1,weather=1;
function ice(type){
 const c=canvas(128),g=c.getContext('2d');g.translate(64,64);
 glow(g,0,0,64,'#cdecff',.55);g.globalAlpha=1;g.strokeStyle='#edfbff';g.lineWidth=type?4:3.4;
 g.lineCap='round';g.lineJoin='round';g.shadowColor='#8dcfff';g.shadowBlur=4;
 for(let i=0;i<6;i++){
  g.beginPath();g.moveTo(0,0);g.lineTo(0,-55);
  for(const d of [-1,1]){
   g.moveTo(0,-32);g.lineTo(12*d,-44);
   g.moveTo(0,-22);g.lineTo(13*d,-32);
   g.moveTo(0,-10);g.lineTo(9*d,type?-15:-5);
   if(type){g.moveTo(0,-40);g.lineTo(6*d,-47)}
  }
  g.stroke();if(!type)fillCircle(g,0,-53,3,'#fcffff');g.rotate(PI/3)
 }
 return c
}
crystals.push(ice(0),ice(1));
function makeWeather(){
 flakes.length=0;
 const count=clamp(W*H/1080,480,1900);
 for(let i=0;i<count;i++){
  let d=rand(),layer=d<.74?0:d<.968?1:2,crystal=layer===2&&rand()<.5;
  flakes.push({x:range(-22,W+22),y:range(-22,H+22),d,layer,crystal,
   size:layer===0?range(.36,1.12):layer===1?range(.7,2.1):crystal?range(5,11):range(3,8),
   speed:range(.65,1.3)*(16+d*d*80),a:range(.31,.93),phase:rand()*TAU,omega:range(-1.3,1.3),limit:rand()*2})
 }
 
}
function snowfall(foreground){
 const g=foreground?front:back;
 if(weather<.003)return;
 g.globalCompositeOperation='lighter';
 const gust=sin(.41*t)*9+cos(.85*t)*4+7+flurry*76;
 for(let i=0;i<flakes.length;i++){
  const o=flakes[i];
  if((o.layer!==0)!==foreground)continue;
  const sw=clamp((weather-o.limit)*4+.5)*clamp(weather*4);
  if(sw<=.001)continue;
  const ang=o.phase+t*o.omega;
  o.x+=dt*(gust*(.48+o.d)+sin(ang)*o.d*28+cos(t*.8+o.y*.004)*13*o.d);
  o.y+=dt*(o.speed*(1+.22*max(0,weather-1))*(1+flurry*.45)+sin(ang*1.7)*6);
  if(o.x>W+21)o.x=-21;if(o.x< -21)o.x=W+21;if(o.y>H+21){o.y=-20;o.x=rand()*W}
  const a=sw*o.a*(.6+.32*max(0,weather-1))*(.82+.18*sin(ang*1.1))*(1-.48*clamp(1-abs(o.x-cx)/(.43*U)));
  const r=o.size;
  if(o.crystal){
   g.save();g.translate(o.x,o.y);g.rotate(ang*.61);
   stamp(g,crystals[i%2],0,0,r,a*1.1,r*(.8+.2*sin(ang)));g.restore()
  }else if(o.layer===0){
   g.globalAlpha=a;fillCircle(g,o.x,o.y,r,'#d7edff')
  }else{
   glow(g,o.x,o.y,r*2.5,'#bde1ff',a*(o.layer===2?.48:.78));
   if(o.layer===1){g.globalAlpha=a*.8;fillCircle(g,o.x,o.y,r*.56,'#f6fdff')}
  }
 }
 g.globalAlpha=1
}
// A shell is aimed in screen space. Echoes, smaller ring shells and willows
// share the same ballistic renderer and a single bounded particle buffer.
const comets=[],embers=[],trails=[],rings=[];
const fireColors=['#ff4757','#38c9ff','#ff58b8','#ffb942','#36ffd0','#a280ff'];
const innerColors=['#ffc74d','#ab89ff','#ffd079','#fff3aa','#50beff','#ff75ce'];
function launch(x,y,delay=0,index=3,size=1,form='bloom'){
 const life=range(.5,.68)*(.8+.2*size);
 if(comets.length>=40){
  // Replace the most distant queued shell first, leaving active trails intact.
  let last=0;
  for(let j=1;j<comets.length;j++)if(comets[j].start>comets[last].start)last=j;
  if(comets[last].start<=t+delay)return;
  comets.splice(last,1)
 }
 const dx=clamp((cx-x)*.28,-.16*H,.16*H)+H*range(-.042,.042);
 comets.push({x,y,start:t+delay,life,dx,size,form,index,col:fireColors[index]})
}
function skyBouquet(x,y){
 const color=floor(rand()*6),r=min(H,W)*.118;
 launch(x,y,0,color,1.08,pick(['bloom','willow','double']));
 for(const side of [-1,1]){
  launch(clamp(x+r*side,.058*W,.942*W),clamp(y+side*r*.56,.085*H,.71*H),
   side<0?.29:.5,(color+(side<0?3:1))%6,.54,side<0?'ring':'bloom')
 }
}
let lastShow=-10;
function show(celebration=false){
 // Stagger the launches, leaving the centre open for the star and the wish.
 const accent=floor(rand()*6);
 // Fast successive gifts add a pair to the current display. Avoid stacking
 // twenty near-identical paths on top of one another in the same frame.
 if(t-lastShow<.82){
  fire(.08,range(.075,.255),range(.25,.49),accent,.74,'bloom');
  fire(.32,range(.75,.925),range(.18,.46),(accent+3)%6,.79,'ring');
  return
 }
 lastShow=t;
 function fire(when,u,v,hue,size,form){
  launch(W*(u+range(-.015,.015)),H*(v+range(-.018,.018)),when,hue,size,form)
 }
 fire(0,.222,.285,3,1.13,'willow');
 fire(.095,.775,.236,[1,2,5,4,1,0][accent],1.06,'double');
 fire(.34,.899,.416,1,.64,'ring');
 fire(.48,.101,.425,2,.65,'bloom');
 fire(.77,.342,.152,4,.78,'ring');
 fire(.87,.651,.152,2,.79,'bloom');
 fire(1.13,.836,.354,5,.98,'willow');
 fire(1.23,.155,.267,accent,1.02,'double');
 fire(1.58,.287,.45,1,.67,'bloom');
 fire(1.73,.714,.46,0,.68,'ring');
 if(celebration){
  fire(.19,.142,.562,0,.52,'ring');
  fire(.28,.852,.557,4,.53,'bloom');
  fire(1.46,.061,.394,3,.43,'bloom');
  fire(1.54,.939,.391,3,.43,'bloom');
  fire(2.20,.115,.51,4,.73,'double');
  fire(2.22,.885,.514,2,.74,'double')
 }
 fire(2.02,.196,.189,2,.88,'bloom');
 fire(2.14,.807,.18,1,.94,'double');
 fire(2.52,.29,.29,3,1.22,'willow');
 fire(2.60,.716,.263,3,1.2,'willow')
}
function burst(x,y,col,small=false,size=1,form='bloom',inner='#ffd36a',start=t){
 const willow=form==='willow',ring=form==='ring',double=form==='double';
 const n=small?27:round((willow?111:ring?105:159)*(.45+.55*size));
 const speed=(small?.121:willow?.324:.377)*min(H,W*.8)*size;
 const twist=range(0,TAU),tilt=range(.67,.92),az=range(-.85,.85);
 const c=cos(az),s=sin(az);
 for(let i=0;i<n;i++){
  const core=!small&&i%5===0;
  const a=(i*.618034%1)*TAU+twist+range(-.024,.024);
  const v=speed*(core?range(.075,.384):ring?range(.959,1.013):double?(i%2?range(.85,1.02):range(.45,.73)):range(.4,1.05));
  const u=cos(a)*v,w=sin(a)*v*(ring&&!core?tilt:1);
  const hue=core?inner:willow&&i%7===0?'#ffdc80':double&&i%2===0?inner:col;
  const life=small?range(.48,.92):range(1.32,1.88)*(willow?1.29:1)*(.73+.27*size)*(core?.88:1);
  const r=range(1.6,3.19)*(small?.82:.64+.36*size);
  embers.push({x,y,vx:u*c-w*s,vy:u*s+w*c,start,life,r,col:hue,
   trail:small?.065:willow?range(.45,.81):ring?.164:range(.18,.351),
   slow:willow&&!core,core,glint:rand()*TAU,flash:i%7===2,small})
 }
 rings.push({x,y,col,start,small,size});
 if(embers.length>1980)embers.splice(0,embers.length-1980);
 if(rings.length>36)rings.shift()
}
function fireworks(){
 if(!comets.length&&!embers.length&&!rings.length)return;
 const g=back;g.globalCompositeOperation='lighter';
 for(let i=comets.length-1;i>=0;i--){
  const o=comets[i],q=(t-o.start)/o.life;
  if(q<0)continue;
  if(q>=1){
   burst(o.x,o.y,o.col,false,o.size,o.form,innerColors[o.index],o.start+o.life);
   comets.splice(i,1);bell(pick([523,659,784,880,1047]),.026*o.size);continue
  }
  const bottom=max(o.y+.11*H,ground+.012*H);
  for(let k=0;k<32;k++){
   const p=1-q+k*.007;
   if(p>1)break;
   const x=o.x+p*o.dx+sin(p*PI)*o.dx*.24;
   const y=o.y+(p*p*.715+.285*p)*(bottom-o.y);
   const v=(1-k/32)**1.55;
   if(!k){
    points.add(x,y,30,o.col,.84,2);points.add(x,y,4.1,'#fff5c9',1);
    points.add(x,y,11,'#ffcc6a',.9,2)
   }else{
    const dx=sin(21.7*k+t*4)*k*.13;
    points.add(x+dx,y,2.8-k*.049,k%3?'#ffdb94':o.col,v);
    if(k%2===1)points.add(x+dx,y,13,o.col,.61*v,2)
   }
  }
 }
 for(let i=rings.length-1;i>=0;i--){
  const o=rings[i],a=(t-o.start)*(o.small?3.25:1.07);
  if(a>=1){rings.splice(i,1);continue}
  const r=min(W,H)*(o.small?.09:.33)*o.size;
  glow(g,o.x,o.y,r,o.col,.42*(1-a)**2);
  gleam(g,o.x,o.y,r*.161*(1-a)**2,o.col,(1-a)**5,.12)
 }
 // Exact solution for linear drag plus gravity. Sample the past trajectory
 // instead of the preceding frame, so tail length is independent of FPS.
 const scale=clamp(min(H,W)/810,.78,1.45);
 for(let i=embers.length-1;i>=0;i--){
  const o=embers[i],age=t-o.start;
  if(age>=o.life){embers[i]=embers[embers.length-1];embers.pop();continue}
  const drag=o.slow?1.52:2.06;
  const gravity=min(H,W)*(o.slow?.246:.163)/drag;
  const drift=(1-exp(-age*drag))/drag,fall=o.vy-gravity;
  const x=o.x+o.vx*drift,y=o.y+fall*drift+gravity*age;
  const z=age/o.life,fade=clamp((1-z)*1.54);
  const shimmer=.8+.2*sin(o.glint+30*t);
  const radius=o.r*scale*(1.13-.44*z);
  const alpha=fade*shimmer*(.5+.5*clamp(age*11));
  points.add(x,y,radius*8.2,o.col,alpha*.54,2);
  points.add(x,y,radius*1.18,o.col,alpha*1.15);
  if(!o.slow||o.flash)points.add(x,y,radius*.62,'#fff2be',.91*alpha);
  if(o.flash&&shimmer>.95&&z>.2)points.add(x,y,11*radius,'#ffdc91',alpha*.42,2);
  const steps=o.slow?21:o.small?3:o.core?6:10;
  const duration=min(age*.844,o.trail);
  const stride=duration/steps,mul=exp(drag*stride);
  let decay=1-drift*drag;
  for(let j=1;j<=steps;j++){
   decay*=mul;
   const d=(1-decay)/drag;
   let u=o.x+o.vx*d,v=o.y+fall*d+gravity*(age-stride*j);
   const m=j/(steps+1);
   let a=fade*(1-m*m)*clamp(age*6)*.92;
   if(o.slow){
    u+=sin(j*9.1+o.glint)*m*2.7;
    v+=cos(j*7+o.glint)*m*2.7;
    a*=.72+.28*sin(o.glint+26*t-2.41*j)
   }
   const color=o.slow&&j%4===0?'#ffd681':o.col;
   points.add(u,v,radius*(.93-.43*m),color,a*.89);
   if(j%4===1)points.add(u,v,radius*4.6,color,a*.25,2);
   if(o.flash&&m>.22&&j%2){
    const q=o.glint+j*2.7;
    points.add(u+cos(q)*m*11,v+sin(q)*m*11,radius*.82,'#ffdc86',fade*(.5+.47*sin(24*t+q)))
   }
  }
 }
 g.globalAlpha=1
}
const sweeps=[];
let cursor={x:0,y:0,last:-99,hand:false},lastMouse=-10;
const defaults={length:1600,seconds:1.6,gain:120},ink={...defaults};
const penPanel=$('penPanel'),penButton=$('penOpen'),penKey='noel.starlight.v1';
let pathLength=0,untilNext=0,head=null;
const inkStep=3.1;
function clearInk(){
 trails.length=0;pathLength=untilNext=0;head=null;
 cursor.last=-99
}
function inkClock(){return now>0?now*.001:t}
function trimTrail(){
 const cutoff=pathLength-ink.length,expired=inkClock()-ink.seconds;
 let skip=0;
 while(skip<trails.length&&(trails[skip].s<cutoff||trails[skip].born<=expired))skip++;
 if(skip)trails.splice(0,skip)
}
function togglePen(open,focus=false){
 penPanel.hidden=!open;
 penButton.setAttribute('aria-expanded',String(open));
 if(focus)(open?$('trailLength'):penButton).focus({preventScroll:true})
}
penButton.onclick=()=>togglePen(penPanel.hidden,true);
$('penClose').onclick=()=>togglePen(false,true);
$('eraseInk').onclick=clearInk;
document.addEventListener('pointerdown',e=>{
 if(!penPanel.hidden&&!penPanel.contains(e.target)&&!penButton.contains(e.target))togglePen(false)
});
function setupPen(){
 const inputs=[['trailLength','length','lengthValue',0,6000,50],
  ['trailDuration','seconds','timeValue',.2,10,.1],['penGain','gain','penGainValue',85,180,5]];
 function apply(save){
  const gain=ink.gain/100;
  if(gain!==sensitivity){
   sensitivity=gain;tip=head=null;
   if(cursor.hand)cursor.last=-99
  }
  for(const [name,key,out,lo,hi] of inputs){
   const el=$(name),v=ink[key];
   const label=key==='seconds'?v.toFixed(1)+' 秒':key==='length'?(v?v+' 像素':'关闭'):v+'%';
   el.value=String(v);el.style.setProperty('--pos',((v-lo)/(hi-lo)*100)+'%');
   $(out).textContent=label;el.setAttribute('aria-valuetext',label)
  }
  $('gain').value=String(ink.gain);$('readout').textContent=ink.gain+'%';
  if(!ink.length)clearInk();else trimTrail();
  if(save)try{localStorage.setItem(penKey,JSON.stringify(ink))}catch{}
 }
 let saved;
 try{saved=JSON.parse(localStorage.getItem(penKey))}catch{}
 for(const [name,key,out,lo,hi,unit] of inputs){
  const value=v=>round(clamp(round(v/unit)*unit,lo,hi)*10)/10;
  if(Number.isFinite(saved?.[key]))ink[key]=value(saved[key]);
  const bind=el=>el.oninput=()=>{ink[key]=value(Number(el.value));apply(true)};
  bind($(name));if(key==='gain')bind($('gain'))
 }
 $('penReset').onclick=()=>{Object.assign(ink,defaults);apply(true)};
 apply(false)
}
// Resample by arc length rather than by event count. Never join separate
// strokes or count the empty space between a mouse and a fingertip.
function trace(x,y,hand=false){
 if(!Number.isFinite(x+y))return;
 const p=cursor,clock=inkClock();
 const connected=t-p.last<.22&&p.hand===hand&&clock-p.clock<.22;
 const length=connected?hypot(x-p.x,y-p.y):0;
 if(session&&connected&&sweeps.length<64)sweeps.push([p.x,p.y,x,y]);
 if(!connected)untilNext=0;
 if(ink.length){
  const start=connected?p.clock:clock;
  for(;untilNext<=length;untilNext+=inkStep){
   const f=length?untilNext/length:1;
   const px=lerp(p.x,x,f),py=lerp(p.y,y,f);
   trails.push({x:px,y:py,s:pathLength+untilNext,born:lerp(start,clock,f),
    vx:range(-1,1),vy:range(-1,1),r:range(1.25,2.85),col:rand()<.38?'#91eaff':'#ffd16b',spark:rand()<.073})
  }
  untilNext-=length;pathLength+=length;trimTrail()
 }
 cursor={x,y,last:t,hand,clock};
 head=null
}
// The trail shares the tree's GPU batch. Its fall is bounded even when a
// drawing is kept on screen for many seconds.
function drawInk(){
 trimTrail();
 const time=inkClock();
 for(const o of trails){
  const age=clamp((time-o.born)/ink.seconds);
  const left=ink.length-(pathLength-o.s);
  const energy=(1-ease(age))*(1-age*.17)*ease(clamp(left/min(ink.length*.22,110)));
  if(energy<.008)continue;
  const drift=age*age*6;
  const x=o.x+drift*o.vx,y=o.y+drift*(o.vy+.58);
  const r=o.r*(1-.24*age);
  points.add(x,y,r*6.1,o.col,.6*energy,2);
  points.add(x,y,r*1.2,o.col,.94*energy);
  if(o.spark){
   const power=energy*(.72+.26*sin(o.s+t*4));
   points.add(x,y,r*1.4,'#fff4c4',power);
   if(power>.32)flares.push(x,y,r*3.8,o.col,power)
  }
 }
}
function paintTrail(){
 front.globalCompositeOperation='lighter';
 if(t-cursor.last<.17){
  const {x,y}=cursor.hand&&tip&&head?head:cursor;
  if(ink.length&&cursor.hand&&head&&tip){
   // Provisional tip only. A direction change can never leave a false hook.
   const len=min(ink.length,hypot(x-cursor.x,y-cursor.y));
   for(let d=inkStep;d<len;d+=inkStep){
    const u=lerp(cursor.x,x,d/len),v=lerp(cursor.y,y,d/len);
    glow(front,u,v,7,'#ffdf89',.85);
    front.globalAlpha=.91;fillCircle(front,u,v,1.08,'#ffedac')
   }
  }
  gleam(front,x,y,cursor.hand?16:10,'#ffe092',1,t);
  if(cursor.hand){
   front.globalAlpha=1;fillCircle(front,x,y,2.8,'#fff7e0');
   front.lineWidth=1.2;front.strokeStyle='#fff1b7d0';
   front.beginPath();front.arc(x,y,8,0,TAU);front.stroke()
  }
 }
 front.globalAlpha=1
}
// A short star-catching game works with either the index fingertip or a pointer.
const tip0=$('tip').innerHTML;
function setTip(){
 refreshWishes();
 if(session)$('tip').textContent='移动食指或鼠标，在 30 秒内接住 5 颗金星';
 else if(cameraOn)$('tip').textContent='张掌散开 · 握拳聚合 · 食指画光 · V 手势放烟花';
 else if(navigator.maxTouchPoints&&W<740)$('tip').textContent='拖动旋转 · 双指缩放 · 点夜空放烟花';
 else $('tip').innerHTML=tip0
}
function beginRound(){
 cursor.last=-99;sweeps.length=0;session={n:0,left:30,spawn:0,items:[]};
 $('score').hidden=false;$('catch').setAttribute('aria-pressed','true');$('catch').querySelector('span').textContent='结束';
 world.style.cursor='crosshair';setTip();note('用指尖或鼠标碰到 5 颗金星',2100)
}
function endRound(reason='stop'){
 if(!session)return;
 const n=session.n;session=null;
 $('score').hidden=true;$('catch').setAttribute('aria-pressed','false');$('catch').querySelector('span').textContent='接星星';
 world.style.cursor='';setTip();
 if(reason==='win'){note('5 颗星星集齐了！送你一场烟花',3300);show();flash();chord([523,659,784,1047,1319])}
 else note(reason==='time'?'时间到，这次接住了 '+n+' 颗星':'本轮结束')
}
function hitStar(x,y,r){
 if(cursor.last<-2||(cursor.hand&&t-cursor.last>.15))return false;
 if(hypot(cursor.x-x,cursor.y-y)<r)return true;
 // Collision with the whole path between two input samples prevents
 // a fast finger from skipping straight through a small target.
 for(let [x0,y0,x1,y1] of sweeps){
  const dx=x1-x0,dy=y1-y0,f=clamp(((x-x0)*dx+(y-y0)*dy)/max(.001,dx*dx+dy*dy));
  if(hypot(x-x0-dx*f,y-y0-dy*f)<r)return true
 }
 return false
}
function playRound(){
 const r=session;if(!r||$('help').open)return;
 r.left-=elapsed;r.spawn-=elapsed;
 if(r.left<=0){endRound('time');return}
 if(r.spawn<=0){
  r.spawn=1.18;r.items.push({x:range(.14,.86),y:.11,phase:rand()*TAU,v:range(.122,.166)})
 }
 const g=front;
 for(let i=r.items.length-1;i>=0;i--){
  const o=r.items[i];o.y+=o.v*elapsed;
  if(o.y>min(.806,(base+8)/H)){r.items.splice(i,1);continue}
  const x=(o.x+.033*sin(t*2.1+o.phase))*W,y=o.y*H,rad=clamp(.023*H,13,23);
  const a=clamp((o.y-.11)*22);
  g.globalCompositeOperation='source-over';glow(g,x,y,rad*3,'#052349',a*.95);
  g.strokeStyle='#ffe8ae';g.globalAlpha=.8*a;g.lineWidth=1.4;g.beginPath();g.arc(x,y,rad*1.45,0,TAU);g.stroke();
  drawStar(g,x,y,rad,sin(t*3)*.18,a,.9);
  if(hitStar(x,y,rad*1.45+21)){
   r.items.splice(i,1);r.n++;bell(523*pow(2,r.n/6),.09);burst(x,y,'#ffdf75',true);
   if(r.n>=5){endRound('win');return}
  }
 }
 g.globalAlpha=1;
 if(cursor.last>-2&&(!cursor.hand||t-cursor.last<.15)){
  g.strokeStyle='#a9fff7';g.lineWidth=1.8;g.beginPath();g.arc(cursor.x,cursor.y,21,0,TAU);g.stroke();
  glow(g,cursor.x,cursor.y,15,'#59ffe6',.67)
 }
 $('score').querySelector('b').textContent=r.n+' / 5';
 $('score').querySelector('span').textContent=Math.ceil(r.left)+' 秒'
}
// Synthesized bells are created only after the music button is pressed.
let audio,master,melody=0,beat=0;
function bell(freq,vol=.052,wait=0){
 if(!music||!audio)return;
 let start=audio.currentTime+wait;
 for(let i=0;i<3;i++){
  let v=audio.createOscillator(),amp=audio.createGain();const decay=[1.95,.75,.32][i];
  v.frequency.value=freq*[1,2.001,3.011][i];v.type='sine';
  amp.gain.setValueAtTime(.00001,start);
  amp.gain.exponentialRampToValueAtTime(vol*[1,.24,.125][i],start+.017);
  amp.gain.exponentialRampToValueAtTime(.00001,start+decay);
  v.connect(amp).connect(master);v.start(start);v.stop(start+decay+.02)
 }
}
function chord(a){a.forEach((f,i)=>bell(f,.049,i*.12))}
const song=[64,67,72,76,74,72,67,0,62,66,69,74,76,78,74,0,64,67,71,76,79,76,71,0,65,69,72,76,74,67,64,0];
function playMusic(){
 if(!music||t<beat)return;
 let m=melody++%song.length;beat=t+.44;
 if(song[m])bell(440*pow(2,(song[m]-69)/12));
 if(m%8===0)bell([130.81,146.83,164.81,174.61][m/8],.066)
}
$('music').onclick=async()=>{
 try{
  if(!audio){
   audio=new (window.AudioContext||window.webkitAudioContext)();master=audio.createGain();master.connect(audio.destination)
  }
  await audio.resume();music=!music;master.gain.setTargetAtTime(music?.76:0,audio.currentTime,.024);
  $('music').setAttribute('aria-pressed',String(music));$('mute').style.display=music?'none':'';
  if(music)beat=0
 }catch{note('当前浏览器不能播放音效')}
};
function flash(){pulseAt=t;flurry=1;chord([784,988,1175])}
// Only deliberate hand transitions and the matching two buttons advance a wish.
function pose(value){
 if(session||$('wishPanel').open||$('help').open)return;
 advanceWishes(value===1);changeShape(value);refreshWishes()
}
function changeShape(value){
 if(targetSpread===value)return;
 targetSpread=value;$('toggle').querySelector('span').textContent=value?'聚合':'散开';
 chord(value?[523,659,784,1047]:[1047,784,659,523])
}
function reset(){
 if(session)endRound();liftGoal=0;changeShape(wishes.some(w=>w.phase==='dust')?1:0);turn=-1.22;tilt=.065;scale=1;auto=true;lastMouse=t;note('已恢复初始视角',1250)
}
$('toggle').onclick=()=>pose(1-targetSpread);
$('color').onclick=()=>{theme=(theme+1)%looks.length;flash();note(looks[theme].name,1350)};
$('snow').onclick=()=>{
 snowMode=(snowMode+1)%3;$('snow').querySelector('span').textContent=['停雪','轻雪','大雪'][snowMode];
 if(snowMode)flurry=.52
};
$('reset').onclick=reset;$('fire').onclick=()=>show();
$('catch').onclick=()=>session?endRound():beginRound();
$('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{note('请按 F11 切换全屏')}
};
$('how').onclick=()=>{togglePen(false);$('help').showModal()};$('closeHelp').onclick=()=>$('help').close();
$('help').onclick=e=>{
 const d=$('help'),r=d.getBoundingClientRect();
 if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close()
};
addEventListener('keydown',e=>{
 if($('wishPanel').open||e.isComposing||e.repeat||e.altKey||e.metaKey||e.ctrlKey||$('help').open)return;
 if(e.key==='Escape'&&!penPanel.hidden){togglePen(false,true);return}
 if(e.key.toLowerCase()==='t'){togglePen(penPanel.hidden,true);return}
 if(e.target?.type==='range')return;
 if(e.key==='Escape'&&session){endRound();return}
 if(e.key===' '&&document.activeElement?.tagName==='BUTTON')return;
 let id={' ':'toggle',v:'fire',g:'catch',s:'snow',c:'color',m:'music',f:'full',r:'reset','?':'how'}[e.key.toLowerCase()];
 if(id){e.preventDefault();$(id).click()}
});
const active=new Map();
let gap=0;
function span(){let [a,b]=active.values();return hypot(a.x-b.x,a.y-b.y)}
world.addEventListener('pointerdown',e=>{
 world.setPointerCapture(e.pointerId);tip=null;
 active.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:0});lastMouse=t;
 if(active.size===2){gap=span();for(let p of active.values())p.moved=99}
 if(session)trace(e.clientX,e.clientY)
});
world.addEventListener('pointermove',e=>{
 const p=active.get(e.pointerId),x=e.clientX,y=e.clientY;
 if(!p||session){
  if(session){lastMouse=t;tip=null}
  if(session||(e.pointerType!=='touch'&&!(tip&&cursor.hand&&t-cursor.last<.14)))trace(x,y);
  return
 }
 const dx=x-p.x,dy=y-p.y;p.x=x;p.y=y;p.moved+=abs(dx)+abs(dy);lastMouse=t;
 if(active.size>1){const next=span();if(gap>1)scale=clamp(scale*next/gap,.58,1.85);gap=next}
 else{auto=false;turn+=dx*.008;tilt=clamp(tilt+dy*.003,-.21,.235)}
});
world.addEventListener('pointerup',e=>{
 const p=active.get(e.pointerId);active.delete(e.pointerId);
 if(!p||p.moved>7||session)return;
 if(p.y>base-U*1.11&&p.y<base+.018*U&&abs(p.x-cx)<U*(.09+.38*clamp((p.y-base+U)/U)))flash();
 else skyBouquet(p.x,clamp(p.y,.055*H,.72*H))
});
for(const evt of ['pointercancel','lostpointercapture'])world.addEventListener(evt,e=>active.delete(e.pointerId));
world.addEventListener('wheel',e=>{
 e.preventDefault();if(!session)scale=clamp(scale*exp(-e.deltaY*(e.deltaMode?.037:.00086)),.58,1.85)
},{passive:false});
// MediaPipe is optional. The model and runtime are loaded only on request.
const video=$('cam'),skeleton=$('handCanvas'),handCtx=skeleton.getContext('2d');
const HAND_EDGES=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
const gestures={open:'张掌 · 星河',fist:'握拳 · 聚合',point:'食指 · 星光笔',v:'V 手势 · 烟花',pinch:'捏合 · 星光脉冲',idle:'移动手掌调整视角'};
let landmarker=null,stream=null,cameraOn=false,loading=false,cameraId=0,lastVideoTime=-1;
let candidate='',stable='',frames=0,lastSeen=-99,handX=.5,handY=.5,lastV=-9,lastPinch=-9;
function dist(a,b){return hypot(a.x-b.x,a.y-b.y,a.z-b.z)}
function classify(lm,metric,ratio){
 const data=metric?.length===21?metric:lm.map(p=>({x:p.x*ratio,y:p.y,z:(p.z||0)*ratio}));
 const palm=(dist(data[0],data[9])+dist(data[5],data[17]))*.5||1e-4;
 const extended=[8,12,16,20].map(i=>{
  const [m,p,d,q]=data.slice(i-3,i+1),length=dist(m,p)+dist(p,d)+dist(d,q);
  const index=i===8, held=index&&stable==='point';
  const straight=dist(q,m)/max(.00001,length);
  const reach=(dist(q,data[0])-dist(p,data[0]))/palm;
  return straight>(held?.72:index?.77:.81)&&reach>(held?.055:index?.1:.16)
 });
 let count=extended.filter(Boolean).length;
 const gap=dist(data[8],data[4])/palm;
 // A closed fist can put the thumb very close to the curled index tip.
 if(!count&&dist(data[8],data[0])<palm*1.18)return 'fist';
 if(gap<(stable==='pinch'?.39:.295))return 'pinch';
 if(count>=3)return 'open';
 if(count===2&&extended[0]&&extended[1]&&dist(data[8],data[12])>palm*.34)return 'v';
 if(count===1&&extended[0])return 'point';
 if(count===0)return 'fist';
 return 'idle'
}
function drawHand(lm){
 const g=handCtx,w=skeleton.width,h=skeleton.height;
 g.clearRect(0,0,w,h);guide(g,w,h);if(!lm)return;
 g.lineCap='round';g.strokeStyle='#71ffda';g.lineWidth=w*.007;
 g.beginPath();
 for(const [a,b]of HAND_EDGES){g.moveTo(lm[a].x*w,lm[a].y*h);g.lineTo(lm[b].x*w,lm[b].y*h)}
 g.stroke();
 for(let i=0;i<lm.length;i++){
  const tip=i>0&&i%4===0,p=lm[i];fillCircle(g,p.x*w,p.y*h,w*(tip?.013:.008),tip?'#ffdf90':'#faffff');
  g.strokeStyle='#224458';g.lineWidth=.0026*w;g.stroke()
 }
}
// Index motion is continuous input. It bypasses the confirmation window
// used for discrete gestures such as changing shape and launching fireworks.
let sensitivity=1.20,tip=null,videoRequest=null,lastRawPoint=-10;
function bounds(){
 const width=.81/sensitivity,height=.82/sensitivity;
 return {left:(1-width)/2,top:max(.008,.412-height*.5),width,height}
}
setupPen();
function guide(g,w,h){
 const b=bounds(),x=b.left*w,y=b.top*h,u=b.width*w,v=b.height*h;
 g.save();g.strokeStyle='#fff0b188';g.setLineDash([w*.011,w*.009]);g.lineWidth=w*.003;
 g.strokeRect(x,y,u,v);g.restore()
}
// A consistent short movement is real input, even below the camera's normal
// jitter amplitude. Use screen distances so both axes feel equally responsive.
function sampleTip(p,stamp){
 const b=bounds(),x=clamp((1-p.x-b.left)/b.width),y=clamp((p.y-b.top)/b.height);
 const last=tip;
 if(!last||stamp-last.stamp>125||stamp<=last.stamp){
  tip={x,y,rx:x,ry:y,dx:0,dy:0,vx:0,vy:0,stamp,step:0,run:0};
  head=null;
  if(cursor.hand)cursor.last=-99;
  return
 }
 const sec=clamp((stamp-last.stamp)*.001,.004,.125);
 const dx=(x-last.rx)*W,dy=(y-last.ry)*H;
 const step=hypot(dx,dy),previous=hypot(last.dx,last.dy);
 const alignment=step*previous>.01?(dx*last.dx+dy*last.dy)/(step*previous):0;
 const run=alignment>.65?min(8,last.run+1):0;
 const scale=clamp(hypot(W,H)/1660,.68,2.1);
 const error=hypot((x-last.x)*W,(y-last.y)*H)/scale;
 const speed=step/(scale*sec);
 const sweeping=ease(clamp((error-3.65)/5.3));
 const steady=run>=2?ease(clamp((speed-4)/24))*.94:0;
 const turning=alignment<.43&&previous/scale>(last.run>=2?2.7:6.6)&&step/scale>2.5;
 const confidence=turning?1:max(sweeping,steady);
 const alpha=lerp(1-exp(-TAU*1.08*sec),1,confidence);
 const still=error<.39&&speed<15&&run<2;
 const nx=still?last.x:lerp(last.x,x,alpha),ny=still?last.y:lerp(last.y,y,alpha);
 // Only extrapolate coherent motion. Stop immediately for a turn, a halt,
 // a dropped frame or a jump in tracking.
 const quality=run<2?0:ease(clamp((alignment-.52)/.44))*clamp((speed-35)/110)
   *clamp((5-hypot(dx/W,dy/H)/sec)/2)*clamp(step/max(.001,previous)*1.8-.35);
 const mix=run>=2?.23:0;
 const vx=lerp((nx-last.x)/sec,last.vx,mix)*quality;
 const vy=lerp((ny-last.y)/sec,last.vy,mix)*quality;
 tip={x:nx,y:ny,rx:x,ry:y,dx,dy,vx,vy,stamp,step:sec,run}
}
function cursorAt(stamp){
 const age=max(0,stamp-tip.stamp)*.001;
 const cap=min(.024,tip.step*.88,.018/max(.001,hypot(tip.vx,tip.vy)),
  21/max(1,hypot(W*tip.vx,H*tip.vy)));
 const lead=min(cap,age)*ease(clamp((.082-age)/.023));
 return [clamp(tip.x+tip.vx*lead)*W,clamp(tip.y+tip.vy*lead)*H]
}
function moveTip(ms){
 head=null;
 if(!tip||ms-tip.stamp>82||$('help').open||active.size)return;
 if(!cursor.hand||cursor.last<0||cursor.sample!==tip.stamp){
  const x=tip.x*W,y=tip.y*H;
  if(cursor.hand&&cursor.last>=0&&hypot(x-cursor.x,y-cursor.y)<.32){
   cursor.last=t;cursor.clock=inkClock()
  }
  else trace(x,y,true);
  cursor.sample=tip.stamp
 }
 const [x,y]=cursorAt(ms);
 head={x,y}
}
function clearPose(){
 candidate=stable='';frames=0;lastSeen=lastRawPoint=-99;tip=null;
 if(cursor.hand)cursor.last=-99;
 drawHand(null)
}
function applyHand(lm,metric,stamp=t*1000){
 if(!lm){
  frames=0;tip=head=null;
  if(t-lastSeen>.14){if(stable||lastSeen>-80)clearPose();$('camGesture').textContent='请将手放入画面'}
  return
 }
 drawHand(lm);
 const raw=classify(lm,metric,video.videoWidth/video.videoHeight||4/3);
 if(raw==='point')lastRawPoint=t;
 if(raw===candidate)frames++;else{candidate=raw;frames=1}
 let changed=false;
 if((raw==='point'||frames>=4)&&stable!==candidate){stable=candidate;changed=true}
 const a=t-lastSeen>.24?1:.49;
 handX=lerp(handX,lm[9].x,a);handY=lerp(handY,lm[9].y,a);
 lastSeen=t;
 const drawing=!!session||raw==='point'||(raw==='idle'&&t-lastRawPoint<.08);
 const caption=session?'用食指接星星':drawing?gestures.point:gestures[stable]||'正在识别';
 if($('camGesture').textContent!==caption)$('camGesture').textContent=caption;
 if($('wishPanel').open){tip=null;return}
 if(active.size||$('help').open||t-lastMouse<.17){
  if(changed)stable='';tip=null;return
 }
 if(drawing){
  auto=false;
  sampleTip(lm[8],stamp);
  moveTip(stamp);return
 }
 tip=null;
 if(stable==='point')return;
 if(stable!=='v'&&stable!=='pinch'){
  panFromPalm()
 }
 if(!changed)return;
 if(stable==='open')pose(1);
 if(stable==='fist')pose(0);
 if(stable==='pinch'&&t-lastPinch>.7){flash();lastPinch=t}
 if(stable==='v'&&t-lastV>1.5){show();lastV=t}
}
// Process each fresh camera image once, without a second frame-rate gate.
function detect(mediaTime){
 if(!cameraOn||video.readyState<2||mediaTime===lastVideoTime)return;
 lastVideoTime=mediaTime;
 try{
  const stamp=performance.now(),r=landmarker.detectForVideo(video,stamp);
  applyHand(r.landmarks?.[0],r.worldLandmarks?.[0],stamp)
 }catch(error){stopCamera();note('手势识别中断，可重新开启',3500)}
}
function scheduleVideoFrame(id){
 if(!video.requestVideoFrameCallback||id!==cameraId||!cameraOn)return;
 videoRequest=video.requestVideoFrameCallback((stamp,meta)=>{
  if(id!==cameraId||!cameraOn)return;
  videoRequest=null;
  detect(meta.mediaTime);
  scheduleVideoFrame(id)
 })
}
function stopCamera(){
 liftGoal=0;cameraId++;cameraOn=loading=false;lastVideoTime=-1;
 if(videoRequest!==null)video.cancelVideoFrameCallback?.(videoRequest);
 videoRequest=null;
 if(stream)stream.getTracks().forEach(track=>track.stop());
 stream=null;video.srcObject=null;
 if(landmarker){try{landmarker.close()}catch{}landmarker=null}
 clearPose();$('camWrap').hidden=true;$('start').querySelector('span').textContent='开启手势';setTip()
}
async function loadHands(){
 const cdn='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
 const vision=await import(cdn+'/+esm');
 const files=await vision.FilesetResolver.forVisionTasks(cdn+'/wasm');
 const modelAssetPath='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
 const resp=await fetch(modelAssetPath);if(!resp.ok)throw Error('Missing hand model');
 const modelAssetBuffer=new Uint8Array(await resp.arrayBuffer());
 const create=delegate=>vision.HandLandmarker.createFromOptions(files,{
  baseOptions:{modelAssetBuffer:modelAssetBuffer.slice(),delegate},
  runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.59,minHandPresenceConfidence:.59,minTrackingConfidence:.58
 });
 try{return await create('GPU')}catch{return await create('CPU')}
}
async function startCamera(){
 if(cameraOn||loading){stopCamera();return}
 if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){note('请在 Chrome 或 Edge 中用 localhost 打开，再允许摄像头权限。',5200);return}
 const id=++cameraId,btn=$('start').querySelector('span');loading=true;btn.textContent='取消加载';
 let timer,requestPending=false;
 try{
  note('正在联网加载手势模型…',2600);
  const timed=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Timeout')),27000)});
  const ready=loadHands().then(engine=>{if(id!==cameraId){engine.close();return null}return engine});
  const engine=await Promise.race([ready,timed]);clearTimeout(timer);
  if(id!==cameraId||!engine)return;landmarker=engine;requestPending=true;
  btn.textContent='取消开启';note('请允许浏览器使用摄像头');
  let media=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:60,max:60}},audio:false});
  if(id!==cameraId){media.getTracks().forEach(track=>track.stop());return}
  stream=media;video.srcObject=media;await video.play();if(id!==cameraId)return;
  skeleton.width=video.videoWidth;skeleton.height=video.videoHeight;$('feed').style.aspectRatio=skeleton.width+'/'+skeleton.height;
  stream.getVideoTracks()[0].onended=()=>{if(id===cameraId)stopCamera()};
  loading=false;cameraOn=true;scheduleVideoFrame(id);btn.textContent='关闭手势';$('camWrap').hidden=false;setTip();note('手势已开启，试试比个 V')
 }catch(err){
  if(id!==cameraId)return;stopCamera();
  const msg={NotAllowedError:'摄像头被禁用，请在浏览器中允许访问',NotFoundError:'未找到摄像头',NotReadableError:'摄像头可能正被其他程序占用'};
  note(requestPending?(msg[err.name]||'摄像头启动失败，请检查权限并重试'):'手势模型加载失败，请检查网络后重试。仍可用鼠标操作。',5100)
 }finally{clearTimeout(timer)}
}
$('start').onclick=startCamera;$('closeCam').onclick=stopCamera;addEventListener('pagehide',stopCamera);
// Hand-placed light paths with a seeded scatter around each one. The close-up
// uses finer grains than the hanging version, which can be only 45px across.
const wishes=[],styles=[
 ['#72fff0','#08d7be','#009aab','#d4fff8'],
 ['#ffbda5','#ff7b83','#d53668','#fff2cc'],
 ['#b4dfff','#61b8ff','#436cfd','#e7faff'],
 ['#ebcaff','#c488ff','#8354ef','#fff0fb']
];
let ticket=0,editing=null,blessed=-50,showcase=0;
const wishPanel=$('wishPanel'),catalog=$('wishesList'),wishForm=$('wishForm');
const materials=new Map(),models=new Map();
function wishModel(type,fine){
 const key=type+Number(fine);
 if(models.has(key))return models.get(key);
 let state=type==='vial'?143235:504221;
 const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
 const jitter=()=>random()+random()+random()-1.5;
 const list=[],density=fine?1:.29;
 const repeat=(n,fn)=>{
  const count=round(n*density);
  for(let i=0;i<count;i++)fn((i+random())/count)
 };
 // Three luminous materials: glass, metallic gold and white-hot highlights.
 function point(x,y,col=0,power=1,width=1,blur=0){
  const u=random(),v=random(),phase=floor(3*random());
  const tint=col===2?3:col===1?(v<.33?4:v<.77?5:6):(v<.3?2:v<.63?1:v<.91?0:3);
  const radius=(fine?.686:1.43)*width*(.46+u*u*.94+(u>.964?.48:0));
  const energy=clamp((.48+.64*random())*power,.05,1);
  list.push({x:x+jitter()*blur,y:y+jitter()*blur,tint,radius,energy,phase})
 }
 function line(a,b,n,col,power=1,blur=1.4,width=1){
  repeat(n,u=>point(lerp(a[0],b[0],u),lerp(a[1],b[1],u),col,power,width,blur))
 }
 function ring(cx,cy,rx,ry,n,col,power=1,blur=1.45,width=1){
  repeat(n,u=>{const a=TAU*u;point(cx+rx*cos(a),cy+ry*sin(a),col,power*(sin(a)<0?.63:1),width,blur)})
 }
 function cubic(p,u){
  const v=1-u;
  return [0,1].map(k=>p[0][k]*v**3+3*p[1][k]*u*v*v+3*p[2][k]*v*u*u+p[3][k]*u**3)
 }
 if(type==='vial'){
  // Rotational glass surface. The near-tangent regions collect most light.
  const profile=[
   [[19,-63],[18,-46],[21,-44],[38,-35]],
   [[38,-35],[69,-18],[76,26],[60,59]],
   [[60,59],[49,80],[31,82],[0,82]]
  ];
  for(const [i,curve] of profile.entries()){
   const n=[135,435,234][i];
   for(const side of [-1,1]){
    repeat(n,u=>{
     const [r,y]=cubic(curve,u),a=random()**2*.5;
     point(side*r*cos(a),y+sin(a)*r*.15,0,1.12,1.06,1.74+3*a)
    });
    repeat(n*.84,u=>{
     const [r,y]=cubic(curve,u),a=random()*PI;
     point(side*r*cos(a),y+r*(sin(a)-.5)*.17,0,.18+.48*abs(cos(a))**5,.8,2)
    })
   }
  }
  // Long patches of reflected light on the curved shoulders.
  for(const k of [-1,1])repeat(k===-1?150:85,u=>{
   const [r,y]=cubic(profile[1],.06+.66*u);
   point(k*r*(.79+.055*sin(PI*u)),y+6,random()<.49?2:0,.95*sin(PI*u),.88,3.6)
  });
  // A twisting current of stardust at the foot of the glass.
  repeat(1300,u=>{
   const a=u*TAU*1.63+.5,r=47+9*sin(u*PI);
   const y=72-u*46+sin(a)*9+cos(a)*5;
   point(r*cos(a),y,random()<.12?1:0,.68+.32*sin(a),1.03,1.75+8*random()**2)
  });
  repeat(305,u=>{
   const r=sqrt(random())*53,a=TAU*u;
   point(cos(a)*r,20+sin(a)*r,random()<.32?1:0,.85,.86,2)
  });
  ring(0,72,39,8,160,0,.77,2);
  // Slanted scroll. The curved end and the double gold rims remain legible
  // at full size; the centre is left dark under the coloured silk tie.
  function paper(a,b){return [a*.923+b*.385-1,13-a*.385+b*.923]}
  for(const side of [-1,1]){
   repeat(230,u=>{
    const a=side*(4.5+u*33),v=random()*PI;
    point(...paper(a,10*cos(v)),1,.58+.31*abs(cos(v)),.9,1.48)
   });
   for(const b of [-10,10])line(paper(4.5*side,b),paper(37*side,b),71,1,.96,1.7);
   repeat(99,u=>point(...paper(side*37+4*cos(TAU*u),10*sin(TAU*u)),1,1,.95,1.25))
  }
  repeat(74,u=>point(...paper(-37+cos(u*TAU*1.6)*3*u,sin(u*TAU*1.6)*8*u),1,.85,.75,1));
  repeat(114,u=>point(...paper(jitter()*5.1,23*u-11.5),0,1,.84,1.1));
  for(const k of [-1,1]){
   repeat(52,u=>{
    const curve=[[0,-9],[22*k,-28],[21*k,-8],[0,-9]];
    point(...paper(...cubic(curve,u)),1,1.11,.86,1)
   })
  }
  // Golden stopper, raised glass lip and a little chain hanging from the neck.
  repeat(206,u=>{
   const a=random()*PI;
   point((16+u*2.2)*cos(a),-69-u*16+2*sin(a),1,.72+.32*abs(cos(a)),1.09,1.25)
  });
  ring(0,-85,18.5,4.5,157,1,1.28);
  ring(0,-68,24,5.1,143,0,1.1);
  ring(0,-61,23.5,4.6,158,0,1.1);
  for(const side of [-1,1])line([side*24,-69],[side*23,-61],25,0,1,1.2);
  ring(0,-51,20,4.8,111,1,1.04);
  repeat(92,u=>point(...cubic([[11,-47],[38,-48],[43,-26],[41,-11]],u),1,.94,.8,.86));
  for(let i=0;i<10;i++){
   const star=k=>{
    const a=TAU*k/10-PI/2,r=k%2?4:9;
    return [41+cos(a)*r,-4+sin(a)*r]
   };
   line(star(i),star(i+1),10,1,.97,.84,.77)
  }
 }else{
  // Wrapped cube in a three-quarter view. Sample each face in local
  // coordinates so the ribbon, lid and glitter follow the same projection.
  function at(a,b,h){return [a*46-b*31,h+a*9+b*12]}
  for(const side of [0,1]){
   const face=(a,h,scale=1)=>side?at(scale,a*scale,h):at(a*scale,scale,h);
   for(const [low,high,s,n] of [[-8,55,.966,1230],[-35,-14,1.035,420]]){
    repeat(n,u=>{
     const a=u*2-1,b=random();
     if(abs(a)<.24)return;
     const power=(.31+.48*abs(a)**5+.23*abs(2*b-1)**3+.27*random())*(side?.67:1);
     point(...face(a,lerp(low,high,b),s),0,power,.88,1.3)
    });
    for(const h of [low,high])line(face(-1,h,s),face(1,h,s),176,0,.98,2.35,1.02);
    for(const a of [-1,1])line(face(a,low,s),face(a,high,s),(high-low)*1.97,0,1,2.1,1.04);
    repeat((high-low)*4.4,u=>{
     const a=(random()-.5)*.39;
     point(...face(a,lerp(low,high,u),s),1,.87+.23*abs(a)*5,1.08,1.4)
    });
    for(const a of [-.198,.198])line(face(a,low,s),face(a,high,s),(high-low)*1.56,1,1,1.4,.87)
   }
   const top=(a,b)=>side?at(b,a,-35):at(a,b,-35);
   line(top(-1,-1),top(-1,1),140,0,.82,2.3);
   repeat(252,u=>point(...top(2*u-1,(random()-.5)*.37),1,.85,.9,1.4))
  }
  repeat(460,u=>point(...at(u*2-1,2*random()-1,-35),0,.54,.92,1.8));
  // Each side of the bow is a folded strip between two cubic curves.
  function ribbon(a,b,n,width=1){
   repeat(n,u=>{
    const [x,y]=cubic(a,u),[X,Y]=cubic(b,u);
    const f=random(),v=(1-cos(PI*f))*.5;
    point(lerp(x,X,v),lerp(y,Y,v),1,.73+.39*abs(2*f-1),width,1.65)
   })
  }
  for(const k of [-1,1]){
   const bow=pts=>pts.map(([x,y])=>[k*x,y+(k===1?x*.09:0)]);
   ribbon(bow([[4,-44],[22,-100],[75,-95],[53,-61]]),
          bow([[7,-40],[33,-76],[51,-84],[46,-60]]),460);
   ribbon(bow([[53,-61],[41,-45],[26,-40],[3,-43]]),
          bow([[47,-65],[34,-51],[23,-48],[3,-46]]),333,1.07);
   ribbon(bow([[2,-42],[24,-44],[51,-42],[61,-25]]),
          bow([[2,-42],[20,-38],[38,-29],[42,-19]]),208,.83)
  }
  repeat(128,u=>point((random()-.5)*14,u*16-54,1,.65,.84,1.6));
  ring(0,-46,9.6,10,94,1,1,.96)
 }
 models.set(key,list);return list
}
// Bake the light falloff of each grain into three independently breathing
// layers. Objects of the same hue share the textures across every batch.
function wishLights(type,id,fine){
 const key=type+id+Number(fine);
 if(materials.has(key))return materials.get(key);
 const res=fine?540:202,size=res/2;
 const colors=[...styles[id],'#ff9525','#ffcb55','#fff4ba'].map(c=>{
  const v=parseInt(c.slice(1),16);
  return [(v>>16)/255,(v>>8&255)/255,(v&255)/255]
 });
 // Accumulate premultiplied light into a small atlas. A shared exposure curve
 // preserves the colour of the brightest, overlapping strands.
 const planes=Array.from({length:3},()=>new Float32Array(res*res*3));
 for(const p of wishModel(type,fine)){
  const plane=planes[p.phase],rgb=colors[p.tint];
  const x=(1+p.x*.01)*size,y=(1+p.y*.01)*size;
  const radius=p.radius*size/100,span=radius*4.6;
  const bottom=min(res,y+span),right=min(res,x+span),inv=1/(radius*radius);
  for(let j=max(0,floor(y-span));j<bottom;j++){
   const dy=(j+.5-y)**2;
   for(let i=max(0,floor(x-span));i<right;i++){
    const d=((i+.5-x)**2+dy)*inv;
    if(d>21)continue;
    const a=p.energy*(clamp((1.19-d)*1.62)+.235*(1-d/21)**3/(1+d*.39));
    const o=3*(i+j*res);
    plane[o]+=a*rgb[0];plane[o+1]+=a*rgb[1];plane[o+2]+=a*rgb[2]
   }
  }
 }
 const layers=planes.map(()=>canvas(res));
 const pens=layers.map(el=>el.getContext('2d'));
 const imgs=pens.map(g=>g.createImageData(res,res));
 const [a,b,c]=planes;
 for(let i=0,o=0;i<res*res*3;i+=3,o+=4){
  const peak=max(a[i]+b[i]+c[i],a[i+1]+b[i+1]+c[i+1],a[i+2]+b[i+2]+c[i+2]);
  if(!peak)continue;
  const exposure=1.69/(1+.76*peak);
  for(let k=0;k<3;k++){
   const data=imgs[k].data,ch=planes[k],m=max(ch[i],ch[i+1],ch[i+2]);
   if(m<.002)continue;
   data[o]=255*ch[i]/m;data[o+1]=255*ch[i+1]/m;data[o+2]=255*ch[i+2]/m;
   data[o+3]=255*exposure*m
  }
 }
 pens.forEach((g,i)=>g.putImageData(imgs[i],0,0));
 materials.set(key,layers);return layers
}
const veil=canvas(192);
{
 const g=veil.getContext('2d'),fog=g.createRadialGradient(96,96,0,96,96,96);
 for(const [u,c] of [[0,'e5'],[.47,'ce'],[.64,'a0'],[.84,'2e'],[1,'00']])fog.addColorStop(u,'#010714'+c);
 g.fillStyle=fog;g.fillRect(0,0,192,192)
}
function showObject(g,type,id,x,y,r,alpha,angle=0,fine=false,seed=id){
 const vial=type==='vial',tint=styles[id],phase=seed*2.357;
 const layers=wishLights(type,id,fine),s=r/100;
 g.save();g.translate(x,y);g.rotate(angle);
 if(!fine){
  g.globalCompositeOperation='source-over';
  stamp(g,veil,0,0,r*(vial?1.12:1.34),alpha,r*1.4)
 }
 g.globalCompositeOperation='lighter';
 glow(g,0,r*.19,1.22*r,tint[2],alpha*.48,1.36*r);
 if(vial){
  glow(g,0,r*.13,r*.52,'#ef8c18',alpha*.31,r*.33);
  glow(g,0,r*.62,r*.72,tint[1],alpha*.42,r*.38)
 }else glow(g,0,-r*.46,.64*r,'#ff9f27',alpha*.52,r*.43);
 for(let i=0;i<3;i++)stamp(g,layers[i],0,0,r,alpha*(.86+.14*sin(phase+2.3*t+i*2.094)));
 // A few independent fireflies break away from the surface and rise.
 const n=fine?50:10;
 for(let i=0;i<n;i++){
  const u=(i*.61803+t*(.125+.013*(i%5))+seed*.51)%1;
  const a=phase+2.4*i+t*.53;
  const px=(vial?.51:.68)*r*cos(a)*(vial?1-.55*u:1);
  const py=r*(.71-u*(vial?1.16:1.14)+.075*sin(a*3));
  const power=alpha*sin(PI*u)**2*(fine?.76:.92);
  const c=i%3?tint[0]:'#ffcb63',q=s*(fine?.85:1.61);
  glow(g,px,py,q*9,c,power*.79);
  g.globalAlpha=power;fillCircle(g,px,py,q*.78,i%3?tint[3]:'#fff7d8')
 }
 if(vial){
  // Run bright grains along the same helix as the suspended stardust.
  const count=fine?40:12;
  for(let i=0;i<count;i++){
   const u=(i*.371+t*.233+seed*.11)%1,a=u*TAU*1.63+.5;
   const px=(47+9*sin(PI*u))*cos(a)*s,py=(72-46*u+9*sin(a)+5*cos(a)+2*sin(i*3.2))*s;
   const power=alpha*(.68+.3*sin(a))*sin(u*PI);
   if(i%5===0)glow(g,px,py,s*11,tint[0],power);
   g.globalAlpha=power;fillCircle(g,px,py,s*(fine?.93:1.48),i%4?tint[3]:'#ffde89')
  }
 }
 else{
  // A glint climbs up each fold towards the bow.
  for(let k=0;k<2;k++){
   const u=(t*.29+seed*.137+k*.16)%1;
   const a=alpha*sin(PI*u)**3;
   const x=k?44:-30,y=lerp(64,-20,u);
   glow(g,x*s,y*s,25*s,'#ffac25',a*.8);
   gleam(g,x*s,y*s,8*s,'#ffe7a8',a,.15)
  }
 }
 const stars=vial?[[-56,-12],[41,-4],[28,73],[-13,-86],[56,48],[-31,37]]:
  [[-53,-69],[11,73],[48,-19],[-74,3],[45,-69],[-27,32]];
 for(let i=0;i<stars.length;i++){
  const [x,y]=stars[i],f=sin(t*1.9+i*4.22+phase)*.5+.5;
  const hot=i%3===0?tint[0]:'#ffcb61';
  const a=alpha*(.055+.94*f**4);
  glow(g,x*s,y*s,28*s,hot,a*.82);
  gleam(g,x*s,y*s,s*(fine?11.5:16),hot,a,.12+.15*sin(.8*t+i))
 }
 g.restore()
}
function floatingBottle(g,x,y,r){
 g.save();g.translate(x,y);g.globalCompositeOperation='lighter';
 glow(g,0,0,1.57*r,'#048785',.39);
 for(let j=0;j<146;j++){
  const phi=j*2.399+.11*t,rad=(.69+.73*abs(sin(67*j)))*r;
  const px=cos(phi)*rad,py=sin(phi)*rad*.94;
  const a=.43+.4*sin(2.2*j+t*1.7);
  if(j%11===0)gleam(g,px,py,r*(.022+(j%5)*.015),'#ffeab2',a,.12);
  else{g.globalAlpha=a;fillCircle(g,px,py,r*(.003+.005*cos(j)**2),j%2?'#ffe8ac':'#9affec')}
 }
 showObject(g,'vial',0,0,r*.036*sin(2*t),r*1.07,1,.087*sin(1.2*t)-.09,true);
 g.restore()
}
// Forms never navigate or submit text to a server. An entry is kept only in
// this page's memory. Each bottle owns its own set of one-way transitions.
let rowId=0;
function refreshEditor(){
 const rows=Array.from(catalog.children);
 let count=0;
 rows.forEach((item,i)=>{
  const text=item.querySelector('textarea');
  if(text.value.trim())count++;
  item.querySelector('label').textContent='愿望 '+(i+1);
  item.querySelector('output').textContent=text.value.length+' / 120';
  item.querySelector('button').hidden=rows.length===1;
  item.querySelector('button').setAttribute('aria-label','移除第 '+(i+1)+' 个愿望')
 });
 $('hang').textContent=editing?'保存愿望':count>1?'挂上 '+count+' 个许愿瓶':'挂到树上';
 $('hang').disabled=count===0
}
function entry(value=''){
 const row=document.createElement('div'),label=document.createElement('label'),input=document.createElement('textarea'),
 count=document.createElement('output'),del=document.createElement('button');
 row.className='entry';input.className='words';input.id='wishText'+(++rowId);input.maxLength=120;
 input.placeholder='我希望……';input.spellcheck=false;input.value=value;label.htmlFor=input.id;
 input.oninput=refreshEditor;
 del.type='button';del.className='remove';del.textContent='×';
 del.onclick=()=>{row.remove();refreshEditor();catalog.lastElementChild?.querySelector('textarea').focus()};
 row.append(label,input,count,del);catalog.append(row);
 refreshEditor();input.focus();return input
}
function writeWish(item=null){
 editing=item;$('bottleStage').hidden=true;wishForm.hidden=false;
 $('another').hidden=!!editing;$('wishHeading').textContent=item?'瓶中的愿望':'写下你的愿望';
 catalog.replaceChildren();entry(item?.text||'')
}
function openPanel(item=null){
 if(wishPanel.open)return;
 togglePen(false);tip=null;clearTimeout(noteTimer);$('toast').style.opacity=0;
 $('bottleStage').hidden=false;wishForm.hidden=true;
 if(session)endRound();
 wishPanel.showModal();
 if(item)writeWish(item);else{$('uncork').focus();chord([784,988,1175])}
}
function saveWishes(e){
 e.preventDefault();
 const texts=Array.from(catalog.children,item=>item.querySelector('textarea').value.trim()).filter(Boolean);
 if(!texts.length)return;
 if(editing){
  if(editing.phase==='hung')editing.text=texts[0]
 }else hangBatch(texts);
 wishPanel.close();catalog.replaceChildren();editing=null
}
$('makeWish').onclick=()=>openPanel();
$('uncork').onclick=()=>writeWish();
$('another').onclick=()=>{
 const blank=Array.from(catalog.children).find(el=>!el.querySelector('textarea').value.trim());
 if(blank)blank.querySelector('textarea').focus();else entry()
};
wishForm.onsubmit=saveWishes;
$('capWish').onclick=()=>wishPanel.close();
wishPanel.onclose=()=>{editing=null;catalog.replaceChildren();tip=null};
wishPanel.onkeydown=e=>{
 if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!wishForm.hidden&&!e.isComposing){
  e.preventDefault();if(!$('hang').disabled)wishForm.requestSubmit()
 }
};
function refreshWishes(){
 const hung=wishes.filter(w=>w.phase==='hung').length,dust=wishes.filter(w=>w.phase==='dust').length;
 const gift=wishes.length-hung-dust;
 const status=$('wishStatus');status.hidden=!wishes.length||!!session;
 const title=dust&&targetSpread?dust+' 个愿望化成了星光，握拳或点「聚合」':hung?hung+' 个许愿瓶已挂好，张掌或点「散开」':gift?'点击树上的礼物，收下祝福':'';
 if(status.textContent!==title)status.textContent=title;
 $('makeWish').setAttribute('aria-pressed',String(wishes.length>0))
}
function arrange(){
 // Taper the rows from crown to base. Preserve empty slots after a gift
 // is opened so the other gifts stay in place until another batch is added.
 const n=wishes.length;
 const rows=n===2?2:Math.ceil((sqrt(1+8*n)-1)/2);
 let slots=0;
 for(let r=0;r<rows;r++){
  const average=2*n*(r+1)/(rows*(rows+1));
  const cols=clamp(r===rows-1?n-slots:round(average),1,n-slots-(rows-1-r));
  const y=rows===1?.51:lerp(rows===2?.606:.685,rows===2?.315:.195,r/(rows-1));
  const edge=radiusAt(y)*.78;
  for(let j=0;j<cols;j++){
   const w=wishes[slots++];
   const x=cols===1?(n===2?(r===0?-.066:.102):.012):lerp(-edge,edge,j/(cols-1));
   const h=y+.017*sin(j*3.7+r);
   let hook=null,best=1e9;
   for(const p of particles){
    if(p.kind!==2)continue;
    const px=p.x*C+p.z*S,pz=p.z*C-p.x*S;
    if(pz<0)continue;
    const d=(px-x)**2+(p.h-h-.07)**2;
    if(d<best){hook=p;best=d}
   }
   w.slot={x,h,rows,cols,hook,rotation:yaw};
  }
 }
}
function hangBatch(texts){
 if(!texts.length)return;
 const waiting=wishes.some(w=>w.phase==='dust');
 if(!waiting)changeShape(0);
 if(zoom>1.24||zoom<.83)scale=1;
 for(const [i,text] of texts.entries()){
  const id=ticket++,el=document.createElement('button');
  const w={id,text,idx:id%4,phase:'hung',hungAt:t+min(.38,.095*i),dustAt:Infinity,
   giftAt:Infinity,el,sparks:null,slot:null,place:null};
  el.className='wishToken';el.type='button';el.hidden=true;
  el.setAttribute('aria-label','查看第 '+(id+1)+' 个许愿瓶');el.title='查看瓶中的愿望';
  el.onclick=()=>{
   if(w.phase==='gift')openGift(w);
   else if(w.phase==='hung')openPanel(w)
  };
  $('wishTargets').append(el);wishes.push(w)
 }
 arrange();refreshWishes();chord([659,784,988,1319]);
}
function advanceWishes(open){
 for(const w of wishes){
  if(open&&w.phase==='hung'){
   w.phase='dust';w.el.hidden=true;
   w.dustAt=max(t,w.hungAt+.54);
   w.sparks=makeDust(w);
  }else if(!open&&w.phase==='dust'){
   w.phase='gift';
   // If the fist follows immediately, queue the reveal. No second gesture is necessary.
   w.giftAt=max(t,w.dustAt+.83);
   w.el.setAttribute('aria-label','打开第 '+(w.id+1)+' 份礼物');w.el.title='拆开礼物'
  }
 }
}
function openGift(w){
 if(w.phase!=='gift'||w.el.hidden||!wishes.includes(w))return;
 const p=w.place||{x:cx,y:cy};
 w.phase='spent';w.text='';w.el.remove();wishes.splice(wishes.indexOf(w),1);
 blessed=t;$('blessing').textContent='祝你梦想成真';
 burst(p.x,p.y,'#ffdf86',true);show(true);
 chord([523,659,784,1047,1319,1568]);
 refreshWishes()
}
function makeDust(w){
 // Use the same light positions as the hanging models for both ends of the flight.
 let state=0x65787+w.id;
 for(let i=0;i<w.text.length;i++)state=Math.imul(state^w.text.charCodeAt(i),16777619);
 const rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 const start=wishModel('vial',false),finish=wishModel('box',false);
 const pickPoint=cloud=>{
  const p=cloud[floor(rnd()*cloud.length)];
  return [p.x*.01,p.y*.01,p.tint>=4]
 };
 return Array.from({length:clamp(floor(1490/(wishes.length||1)),70,385)},()=>({
  from:pickPoint(start),to:pickPoint(finish),r:.3+.65*rnd(),phi:rnd()*TAU,
  spin:.55+.83*rnd(),size:1.4+2.2*rnd(),seed:rnd(),z:rnd()-.5
 }))
}
function placeObject(w){
 const s=w.slot,u=min(U,H*.87,W*1.1),y0=base-U*A*.5;
 const sway=sin(yaw-s.rotation);
 const x=cx+u*(s.x+.015*sway),y=y0+u*((.5-s.h)*A+.087*B);
 const cap=H-(H<=650?75:135);
 const radius=clamp(u*min(.079,.254/s.rows,.24/s.cols),min(26,65/s.rows),53);
 const yFix=clamp(y,56+radius,max(56+radius,cap-radius));
 const hx=s.hook?cx+(s.hook.x*C+s.hook.z*S)*u:x;
 const hy=s.hook?y0+u*((.5-s.hook.h)*A+B*(s.hook.z*C-s.hook.x*S)):yFix-1.2*radius;
 return {x,y:yFix,r:radius,hx:clamp(hx,x-.35*radius,x+.35*radius),
  hy:clamp(hy,yFix-radius*1.55,yFix-.96*radius)}
}
function scatterWish(w,p,age,close,angle){
 const opacity=clamp(age*7)*clamp((1-close)*4);
 if(!w.sparks||opacity<=0)return;
 const g=front;g.save();g.globalCompositeOperation='lighter';
 const tint=styles[w.idx][0],warm='#ffcf67',z=1-ease(clamp(close));
 const sx=min(W*.43,U*1.04),sy=U*.46,c=cos(angle)*p.r,s=sin(angle)*p.r;
 for(const q of w.sparks){
  const m=ease(clamp((age-q.seed*.14)*1.38))*z;
  const a=q.phi+age*q.spin+w.id*2.4;
  const dx=cos(a)*q.r*sx,dy=sin(a)*q.r*sy*.74+q.z*sy*.34-.135*dx;
  const u=lerp(q.from[0],q.to[0],close),v=lerp(q.from[1],q.to[1],close);
  const x=lerp(p.x+c*u-s*v,cx+dx,m),y=lerp(p.y+s*u+c*v,cy+dy,m);
  const size=q.size*lerp(.58,1,sqrt(m));
  const f=(q.seed<close?q.to:q.from)[2]?warm:tint,k=opacity*(.72+.27*sin(9*t+q.phi));
  if(size>2.3)glow(g,x,y,size*3.9,f,k*.86);
  g.globalAlpha=k;fillCircle(g,x,y,size*.59,q.seed>.81?'#fffbd2':f);
  if(q.seed<.038)gleam(g,x,y,size*4.8,f,k*.9,q.phi)
 }
 g.restore()
}
function drawObject(w){
 const g=front,p=placeObject(w);
 const release=t-w.dustAt,close=clamp((t-w.giftAt)/.86),arrival=ease(clamp((t-w.hungAt)/.64));
 const bottle=1-ease(clamp(release*3.7)),gift=ease(clamp((close-.57)/.43));
 const alpha=max(bottle,gift);
 if(close===1&&w.sparks)w.sparks=null;
 const showGift=gift>0;
 const x=lerp(cx,p.x,arrival)+sin(PI*arrival)*cos(w.id*2.4)*U*.106;
 const y=lerp(H*.46,p.y,arrival)-sin(PI*arrival)*U*.13;
 const r=p.r*(showGift?(1.08+.17*sin(PI*gift)):(1.9-.9*arrival));
 const bob=sin(t*1.78+w.id*1.94),angle=.067*bob+.19*(1-arrival);
 w.place={x,y};
 if(release>=0&&close<1)scatterWish(w,{x,y,r},release,close,angle);
 if(alpha>.001){
  g.save();g.globalCompositeOperation='source-over';
  if(arrival>.93&&spread<.65){
   const power=alpha*clamp(1-1.5*spread),n=max(4,round((y-r*.64-p.hy)/2.9));
   g.globalCompositeOperation='lighter';
   for(let j=0;j<n;j++){
    const v=j/n,a=1-v;
    const dx=a*a*p.hx+2*a*v*(x+.09*r*bob)+v*v*x;
    const dy=a*a*p.hy+2*a*v*(p.hy+6)+v*v*(y-r*.63);
    g.globalAlpha=power*(.65+.28*sin(j+t*3));
    fillCircle(g,dx,dy,.77,'#ffda83')
   }
   gleam(g,p.hx,p.hy,6,'#ffb042',power,.11)
  }
  showObject(g,showGift?'box':'vial',w.idx,x,y,r,alpha,angle,false,w.id);
  if(showGift)gleam(g,x+r*.60,y-r*.50,9+5*bob,'#ffe198',.8*bob**2,.12);
  g.restore()
 }
 const el=w.el;
 el.hidden=session!==null||!((w.phase==='hung'&&arrival>.94)||(w.phase==='gift'&&gift>.72));
 if(!el.hidden){
  el.style.left=x+'px';el.style.top=y+'px';
  el.style.width=max(36,1.76*r)+'px';el.style.height=max(38,1.8*r)+'px'
 }
}
function blessingText(age){
 const g=front,k=ease(clamp(age/.38))*ease(clamp((4.65-age)/.72));
 if(!k)return;
 g.save();g.translate(cx,H*.5);
 const size=min(66,W/8.5,H*.079),w=size*7.6;
 g.globalCompositeOperation='source-over';
 g.globalAlpha=k;
 const shade=g.createRadialGradient(0,0,0,0,0,w*.79);
 shade.addColorStop(0,'#020917f9');shade.addColorStop(.53,'#03091be9');shade.addColorStop(1,'#03081200');
 g.save();g.scale(1,.41);g.fillStyle=shade;g.fillRect(-w,-w,2*w,2*w);g.restore();
 const text='祝你梦想成真';
 g.textAlign='center';g.textBaseline='middle';
 g.font='600 '+size+'px "Songti SC","STSong","SimSun","Noto Serif CJK SC","Microsoft YaHei",serif';
 const gold=g.createLinearGradient(0,-size*.55,0,size*.50);
 gold.addColorStop(0,'#ffeab4');gold.addColorStop(.45,'#fff9e5');gold.addColorStop(1,'#ffc975');
 g.fillStyle=gold;g.shadowColor='#ffab4266';g.shadowBlur=size*.26;
 for(let j=0;j<text.length;j++){
  const a=ease(clamp((age-j*.055)*3.5));
  g.globalAlpha=k*a;g.fillText(text[j],(j-2.5)*size*1.16,(1-a)*size*.29)
 }
 g.shadowBlur=0;
 for(const sign of [-1,1]){
  g.globalAlpha=k*.7;
  const y=sign*size*.93;
  const gradient=g.createLinearGradient(-w*.37,0,w*.37,0);
  gradient.addColorStop(0,'#ffc88100');gradient.addColorStop(.5,'#ffda8a');gradient.addColorStop(1,'#ffc88100');
  g.fillStyle=gradient;g.fillRect(-w*.38,y,w*.76,1);
  gleam(g,0,y,size*.19,'#ffc765',k,0)
 }
 g.restore()
}
function drawWish(){
 if(wishPanel.open&&!$('bottleStage').hidden){
  const b=$('largeBottle'),g=b.getContext('2d');
  g.clearRect(0,0,b.width,b.height);floatingBottle(g,b.width/2,b.height/2,b.width*.315)
 }
 for(const w of wishes)drawObject(w);
 if(t-blessed<4.65)blessingText(t-blessed);
 else if(blessed>-30){$('blessing').textContent='';blessed=-50}
}

let last=0;
function frame(ms){
 now=ms;elapsed=last?min(.25,max(0,(ms-last)*.001)):1/60;last=ms;dt=min(.075,elapsed);t+=dt;
 if(cameraOn&&!video.requestVideoFrameCallback)detect(video.currentTime);
 if(cameraOn&&!$('wishPanel').open)moveTip(max(ms,performance.now()));
 let ease=1-exp(-dt*8);
 if(auto&&!session&&!$('wishPanel').open){turn+=dt*.049;if(turn>PI){turn-=TAU;yaw-=TAU}}
 yaw=lerp(yaw,turn,ease);pitch=lerp(pitch,tilt,ease);zoom=lerp(zoom,scale,ease);
 spread=lerp(spread,targetSpread,1-exp(-dt*3.8));
 if(abs(spread-targetSpread)<.0005)spread=targetSpread;
 weather=lerp(weather,snowMode,1-exp(-dt*4.9));flurry*=exp(-dt*2.32);
 pulse=clamp(1-(t-pulseAt)/1.55);
 U=max(48,min(H*.695,W*1.16,(ground-(W<700?104:48))/1.055))*zoom;
 const above=max(H*.055,ground-U*1.059-12);
 const below=max(H*.055,H-(H<=650?65:101)-ground-U*.033);
 // Reserve room for the crown and dock. The scattered particles can move further.
 const upRoom=lerp(above,.135*H,spread);
 const downRoom=lerp(below,.135*H,spread);
 const desired=liftGoal<0? -min(.102*H,upRoom)*(-liftGoal/.102):min(.102*H,downRoom)*(liftGoal/.102);
 lift=lerp(lift,desired,1-exp(-dt*16));
 base=ground+lift;
 back.clearRect(0,0,W,H);front.clearRect(0,0,W,H);
 snowfall(false);points.begin();fireworks();tree();snowfall(true);paintTrail();playRound();sweeps.length=0;drawWish();playMusic();
 requestAnimationFrame(frame)
}
addEventListener('resize',()=>{clearInk();tip=null;resize();setTip()});
document.addEventListener('visibilitychange',()=>{last=0;tip=null;cursor.last=-99});
resize();setTip();requestAnimationFrame(frame)
})();
