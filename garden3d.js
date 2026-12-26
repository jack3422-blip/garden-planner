/* =====================================================================
   garden3d.js: מנוע ההדמיה המציאותית של מתכנן הגינה.
   בונה מהתכנון סצנת תלת־ממד אמיתית (three.js) עם חומרים, אור שמש,
   הצללה רכה ומצב ערב. כל הטקסטורות נוצרות בקוד, בלי קובצי תמונה.
   שימוש: G3D.ready() -> G3D.mount(el) -> G3D.setProject(p) -> G3D.view({...})
   ===================================================================== */
(function(){
"use strict";
let THREE=null;
const D2R=Math.PI/180,TAU=Math.PI*2;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
function rng(seed){let a=2166136261;for(const c of String(seed))a=Math.imul(a^c.charCodeAt(0),16777619);return()=>{a=Math.imul(a^(a>>>15),2246822507);a=Math.imul(a^(a>>>13),3266489909);return((a^=a>>>16)>>>0)/4294967296}}
const lin=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);
const colC=new Map();
function hex(c,k){if(Array.isArray(c))return k?c.map(v=>v*k):c;const key=c+(k||"");let r=colC.get(key);if(r)return r;const n=parseInt(c.slice(1),16);r=[lin((n>>16)/255),lin(((n>>8)&255)/255),lin((n&255)/255)];if(k)r=r.map(v=>v*k);colC.set(key,r);return r}
const cmix=(a,b,t)=>{a=hex(a);b=hex(b);return [0,1,2].map(i=>mix(a[i],b[i],t))};

/* ---------- טקסטורות ---------- */
function noise(seed){const p=new Float32Array(4096),r=rng(seed);for(let i=0;i<4096;i++)p[i]=r();
 const h=(a,b,pr)=>{a=((a%pr)+pr)%pr;b=((b%pr)+pr)%pr;return p[(a*57+b*1031+a*b*7)&4095]};
 const n=(x,y,pr)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return mix(mix(h(i,j,pr),h(i+1,j,pr),u),mix(h(i,j+1,pr),h(i+1,j+1,pr),u),v)};
 n.fbm=(u,v,f,o)=>{let s=0,a=.5,t=0;for(let k=0;k<o;k++){s+=a*n(u*f,v*f,f);t+=a;a*=.5;f*=2}return s/t};return n}
const TEXDEF={
 /* שם: [גודל בפיקסלים, מטרים לחזרה (x,y), עוצמת תבליט, פונקציה (u,v)->[r,g,b,גובה]] */
 plank:[512,[1.12,2.24],3,()=>{const n=noise("pl"),r=rng("pl2"),t=Array.from({length:8},()=>[r(),r(),r()]);
  return (u,v)=>{const b=Math.floor(u*8)%8,f=u*8-b,q=t[b],vv=(v+q[1])%1,half=vv<.5?0:1,tone=.8+.2*((q[0]*3.7+half*.37)%1),g=n.fbm(u,(v+q[1])%1,8,1)*0+n((u*8)*14,v*6+b*3,112)*.55+n(u*8*30,v*14,240)*.45;
   const e=Math.min(f,1-f),j=Math.abs(vv-(half?1:.5))<.0035||vv<.0035,gap=e<.035||j?0:1,h=gap?.75+.25*g*.4:0,k=gap?tone*(.8+.28*g):.22;return [k,k*(.985-.03*q[2]),k*(.96-.06*q[2]),h]}}],
 wood:[256,[.5,1.4],1.2,()=>{const n=noise("wd");return (u,v)=>{const w=n(u*6,v*3,6)*2.2,g=n(u*42+w,v*4,42)*.6+n(u*90,v*8,90)*.4,k=.78+.24*g;return [k,k*.985,k*.955,g]}}],
 grass:[512,[2.4,2.4],2.2,()=>{const n=noise("gr"),r=noise("gr2");return (u,v)=>{const a=n.fbm(u,v,5,3),b=r(u*256,v*256,256),c=n(u*110,v*110,110),k=.5+.5*b*.75+.25*c,h=b*.7+c*.3;return [mix(.27,.38,a)*k,mix(.38,.47,a)*k,mix(.17,.22,a)*k,h]}}],
 plaster:[256,[1.6,1.6],.6,()=>{const n=noise("ps");return (u,v)=>{const a=n.fbm(u,v,24,3),b=n.fbm(u,v,3,2),k=.95+.05*b;return [k,k,k,a]}}],
 tile:[512,[1.2,1.2],2,()=>{const n=noise("ti");return (u,v)=>{const x=u*2,y=v*2,i=Math.floor(x)%2,j=Math.floor(y)%2,fx=x-Math.floor(x),fy=y-Math.floor(y),e=Math.min(fx,1-fx,fy,1-fy),g=e<.009,t=[.9,.96,.93,.88][i*2+j],a=n.fbm(u,v,10,4),k=g?.55:t*(.9+.16*a);return [k,k*1.002,k*1.004,g?0:.8+.1*a]}}],
 brick:[512,[.8,.8],3,()=>{const n=noise("bk"),r=noise("bk2");return (u,v)=>{let x=u*4,y=v*8;const ro=Math.floor(y)%8;x+=ro%2*.5;const i=Math.floor(x)%4,fx=x-Math.floor(x),fy=y-Math.floor(y),e=Math.min(Math.min(fx,1-fx)*.2,Math.min(fy,1-fy)*.1),g=clamp(e/.006,0,1),q=r(i*7.3+.5,ro*5.1+.5,64),a=n.fbm(u,v,32,2),k=mix(.5,.74+.26*q*.9,g)*(.88+.2*a);return [k*mix(.95,1,q),k*mix(.88,.93,q),k*mix(.78,.86,q),g*.8+.1*a]}}],
 stone:[512,[1.6,1.6],3,()=>cells("st",7,(q,e,a)=>{const g=clamp((e-.03)/.06,0,1),k=mix(.42,.72+.26*q,g)*(.88+.2*a);return [k,k*.965,k*.9,g*.9+a*.1]})],
 pebble:[512,[.7,.7],5,()=>cells("pb",15,(q,e,a)=>{const g=clamp(e/.22,0,1),s=Math.sqrt(g),k=(.35+.65*s)*(.62+.38*q);return [k,k*.985,k*.95,s]})],
 tuff:[512,[.7,.7],5,()=>cells("tf",18,(q,e,a)=>{const g=clamp(e/.2,0,1),k=(.4+.6*g)*(.6+.4*q);return [k*.62,k*.33,k*.25,g*.7+a*.3]})],
 soil:[256,[1,1],4,()=>{const n=noise("so");return (u,v)=>{const a=n.fbm(u,v,12,4),k=.3+.5*a;return [k*.62,k*.45,k*.31,a]}}],
 sand:[256,[1.2,1.2],1.6,()=>{const n=noise("sa");return (u,v)=>{const a=n(u*128,v*128,128),b=n.fbm(u,v,6,3),k=.74+.12*b+.14*a;return [k,k*.95,k*.85,a]}}],
 fabric:[128,[.12,.12],1.4,()=>(u,v)=>{const a=Math.sin(u*TAU*8)*.5+.5,b=Math.sin(v*TAU*8)*.5+.5,h=((Math.floor(u*16)+Math.floor(v*16))%2)?a:b,k=.93+.07*h;return [k,k,k,h]}],
 rattan:[128,[.16,.16],3,()=>(u,v)=>{const x=u*8,y=v*8,o=(Math.floor(x)+Math.floor(y))%2,f=o?Math.sin((x%1)*Math.PI):Math.sin((y%1)*Math.PI),k=.55+.45*f;return [k,k,k,f]}],
 mosaic:[256,[.6,.6],.8,()=>{const r=noise("mo");return (u,v)=>{const x=u*16,y=v*16,fx=x%1,fy=y%1,e=Math.min(fx,1-fx,fy,1-fy),q=r(Math.floor(x)*3.1+.5,Math.floor(y)*4.7+.5,64),k=e<.07?.86:.88+.12*q;return [k,k,k,e<.07?0:1]}}],
 water:[256,[3.2,3.2],5,()=>{const n=noise("wa");return (u,v)=>{const a=n.fbm(u,v,5,3);return [a,a,a,a]}}],
 caust:[256,[1.9,1.9],0,()=>{const c=cellF("ca",6);return (u,v)=>{const e=c(u,v)[1],k=Math.pow(clamp(1-e*3.2,0,1),3);return [k,k,k,0]}}]
};
function cellF(seed,n){const r=rng(seed),P=Array.from({length:n*n},()=>[r(),r(),r()]);
 return (u,v)=>{const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y);let a=9,b=9,q=0;for(let k=-1;k<2;k++)for(let l=-1;l<2;l++){const c=P[((i+k+n)%n)+((j+l+n)%n)*n],d=Math.hypot(i+k+.15+.7*c[0]-x,j+l+.15+.7*c[1]-y);if(d<a){b=a;a=d;q=c[2]}else if(d<b)b=d}return [q,b-a]}}
function cells(seed,n,fn){const c=cellF(seed,n),z=noise(seed+"n");return (u,v)=>{const [q,e]=c(u,v);return fn(q,e,z.fbm(u,v,24,2))}}
const TEX={};
let ANISO=4;
function dataTex(d,s,srgb,mips){const t=new THREE.DataTexture(d,s,s,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=mips===false?THREE.LinearFilter:THREE.LinearMipmapLinearFilter;t.generateMipmaps=mips!==false;t.anisotropy=ANISO;if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t}
function tex(name){
 if(TEX[name])return TEX[name];
 const [S,m,str,mk]=TEXDEF[name],f=mk(),d=new Uint8Array(S*S*4),H=new Float32Array(S*S);
 for(let j=0;j<S;j++)for(let i=0;i<S;i++){const c=f((i+.5)/S,(j+.5)/S),o=(j*S+i)*4;d[o]=clamp(c[0],0,1)*255;d[o+1]=clamp(c[1],0,1)*255;d[o+2]=clamp(c[2],0,1)*255;d[o+3]=255;H[j*S+i]=c[3]}
 const map=dataTex(d,S,name!=="water"&&name!=="caust");map.repeat.set(1/m[0],1/m[1]);let normal=null;
 if(str){const e=new Uint8Array(S*S*4);for(let j=0;j<S;j++)for(let i=0;i<S;i++){const a=H[j*S+(i+1)%S]-H[j*S+(i+S-1)%S],b=H[((j+1)%S)*S+i]-H[((j+S-1)%S)*S+i],x=-a*str*.5,y=-b*str*.5,l=1/Math.hypot(x,y,1),o=(j*S+i)*4;e[o]=(x*l*.5+.5)*255;e[o+1]=(y*l*.5+.5)*255;e[o+2]=(l*.5+.5)*255;e[o+3]=255}
  normal=dataTex(e,S);normal.repeat.copy(map.repeat)}
 return TEX[name]={map,normal,m};
}
/* אשכולות עלים עם שקיפות */
function leafTex(kind){
 const key="leaf-"+kind;if(TEX[key])return TEX[key];
 const S=256,d=new Uint8Array(S*S*4),r=rng(key),A=new Float32Array(S*S);
 const K={broad:[34,.15,.42,.36],small:[62,.125,.42,.38],needle:[90,.17,.1,.36]}[kind];
 for(let i=0;i<S*S;i++){d[i*4]=150;d[i*4+1]=160;d[i*4+2]=130}
 for(let k=0;k<K[0];k++){const a=r()*TAU,q=Math.sqrt(r())*K[3],cx=.5+Math.cos(a)*q,cy=.5+Math.sin(a)*q,L=K[1]*(.75+.5*r()),W=L*K[2],t=kind==="needle"?-Math.PI/2+(r()-.5)*1.3:a+(r()-.5)*1.8,c=Math.cos(t),s=Math.sin(t),tone=.62+.38*r(),yl=r()*.12;
  const b=Math.ceil(L*S/2)+2,px=Math.round(cx*S),py=Math.round(cy*S);
  for(let y=-b;y<=b;y++)for(let x=-b;x<=b;x++){const i=px+x,j=py+y;if(i<0||j<0||i>=S||j>=S)continue;const u=(x*c+y*s)/(L*S/2),v=(-x*s+y*c)/(W*S/2);if(u<-1||u>1)continue;const w=Math.pow(1-u*u,.7)*(1-.25*u);if(Math.abs(v)>w)continue;
   const rib=Math.abs(v)<.09?1.16:1,k2=tone*rib*(v>0?1:.86),o=(j*S+i)*4;d[o]=clamp((.92+yl)*k2,0,1)*255;d[o+1]=clamp(k2,0,1)*255;d[o+2]=clamp(.8*k2,0,1)*255;A[j*S+i]=1}}
 for(let i=0;i<S*S;i++)d[i*4+3]=A[i]?255:0;
 const map=dataTex(d,S,true);map.wrapS=map.wrapT=THREE.ClampToEdgeWrapping;return TEX[key]={map};
}
function glowTex(){if(TEX.glow)return TEX.glow;const S=128,d=new Uint8Array(S*S*4);for(let j=0;j<S;j++)for(let i=0;i<S;i++){const q=Math.hypot(i-63.5,j-63.5)/64,k=q>=1?0:Math.pow(1-q,2.6),o=(j*S+i)*4;d[o]=d[o+1]=d[o+2]=255;d[o+3]=k*255}const t=dataTex(d,S,false);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;return TEX.glow=t}

/* ---------- חומרים ---------- */
const POOLN=4;
const U={uPools:{value:null},uPoolR:{value:null},uTime:{value:0},uSun:{value:null},uSky:{value:null},uHor:{value:null},uSunC:{value:null},uNight:{value:0}};
const GLSL_POOL=`uniform vec4 uPools[${POOLN}];uniform vec2 uPoolR[${POOLN}];
bool inPool(vec2 p){for(int i=0;i<${POOLN};i++){vec4 q=uPools[i];if(q.z<=0.)continue;vec2 d=p-q.xy,c=uPoolR[i];vec2 l=abs(vec2(d.x*c.x+d.y*c.y,-d.x*c.y+d.y*c.x));if(l.x<q.z&&l.y<q.w)return true;}return false;}
vec2 atGround(vec3 w){float t=cameraPosition.y/max(cameraPosition.y-w.y,1e-4);return mix(cameraPosition,w,t).xz;}`;
/* קרקע נחתכת מעל בריכות שקועות; חלקי הבריכה נראים רק דרך הפתח */
function patch(m,mode,flatN){
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,U);
  s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 vWP;").replace("#include <project_vertex>",`#include <project_vertex>
vec4 wpq=vec4(transformed,1.);
#ifdef USE_INSTANCING
wpq=instanceMatrix*wpq;
#endif
vWP=(modelMatrix*wpq).xyz;`);
  const test=mode==="in"?"if(!inPool(atGround(vWP)))discard;":mode==="catch"?"if(inPool(atGround(vWP)))discard;":"if(vWP.y<.12&&inPool(vWP.xz))discard;";
  s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 vWP;\n"+GLSL_POOL).replace(mode==="catch"?"#include <logdepthbuf_fragment>":"#include <clipping_planes_fragment>",x=>x+"\n"+test);
  if(mode==="in"&&m.userData.caust)s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform sampler2D uCaust;").replace("#include <map_fragment>",`#include <map_fragment>
{vec2 q=vWP.xz*.52+vWP.y*.35;float k=texture2D(uCaust,q).r*texture2D(uCaust,q*.83+.31).r+.35*texture2D(uCaust,q*1.7+.2).r;diffuseColor.rgb*=1.+1.1*k;}`),s.uniforms.uCaust={value:tex("caust").map};
  if(flatN)s.fragmentShader=s.fragmentShader.replace("#include <normal_fragment_begin>","vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;");
  /* וריאציית מאקרו בעולם: שוברת חזרת טקסטורה במשטחים גדולים ומגוונת חספוס */
  if(mode!=="catch"&&m.userData.macro){
   s.fragmentShader=s.fragmentShader.replace("#include <map_fragment>",`#include <map_fragment>
{float mn=sin(vWP.x*.33+sin(vWP.z*.27)*2.1)*sin(vWP.z*.29+sin(vWP.x*.21)*2.3);
 float mn2=sin(vWP.x*1.7+vWP.z*1.3)*sin(vWP.z*1.9-vWP.x*1.1);
 diffuseColor.rgb*=1.+.05*mn+.022*mn2;}`)
   .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
roughnessFactor=clamp(roughnessFactor+.09*sin(vWP.x*2.3+vWP.y*3.1)*sin(vWP.z*2.7-vWP.y*1.7),.06,1.);`);}
  /* רוח עדינה בעלווה ובדשא */
  if(m.userData.wind){
   s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nuniform float uTime;")
   .replace("#include <begin_vertex>",`#include <begin_vertex>
{vec2 wp=vec2(transformed.x,transformed.z);
 #ifdef USE_INSTANCING
 wp+=vec2(instanceMatrix[3][0],instanceMatrix[3][2]);
 #endif
 float sw=sin(uTime*1.7+wp.x*1.6+wp.y*1.25)*.5+sin(uTime*2.9+wp.x*3.1-wp.y*2.2)*.5;
 float amp=${"0.02"}*clamp(transformed.y*.55,0.,1.);
 transformed.x+=sw*amp;transformed.z+=sw*amp*.6;}`);}
 };
 m.customProgramCacheKey=()=>mode+(flatN?"f":"")+(m.userData.caust?"c":"")+(m.userData.macro?"m":"")+(m.userData.wind?"w":"");return m;
}
const MAT={};
const MDEF={paint:[null,.62],matte:["plaster",.95],plank:["plank",.72],wood:["wood",.68],metal:[null,.38,.35],stone:["stone",.92],tile:["tile",.7],brick:["brick",.95],pebble:["pebble",.95],tuff:["tuff",1],soil:["soil",1],sand:["sand",1],grass:["grass",1],fabric:["fabric",.98],rattan:["rattan",.85]};
function mat(name){
 if(MAT[name])return MAT[name];let m;
 if(MDEF[name]){const [t,ro,me]=MDEF[name],x=t?tex(t):{};m=new THREE.MeshStandardMaterial({vertexColors:true,map:x.map||null,normalMap:x.normal||null,roughness:ro,metalness:me||0,envMapIntensity:me?.85:.5});m.userData.macro=1;patch(m,"out")}
 else if(name==="lit"){m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9,emissive:0xffffff,emissiveIntensity:0,envMapIntensity:.25});m.userData.macro=1;patch(m,"out");const ob=m.onBeforeCompile;m.onBeforeCompile=s=>{ob(s);s.fragmentShader=s.fragmentShader.replace("#include <emissivemap_fragment>","totalEmissiveRadiance*=vColor*vec3(1.,.74,.46);")};m.customProgramCacheKey=()=>"litm"}
 else if(name==="lamp"){m=new THREE.MeshBasicMaterial({vertexColors:true})}
 else if(name.startsWith("leaf")){const k=name.slice(5);m=new THREE.MeshStandardMaterial({vertexColors:true,map:leafTex(k).map,alphaTest:.3,side:THREE.DoubleSide,roughness:.8,envMapIntensity:.22});m.userData.wind=1;patch(m,"out",true)}
 else if(name==="blade"||name==="frond"){m=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.85,envMapIntensity:.3});m.userData.wind=1;patch(m,"out",true)}
 else if(name==="cloth"){const x=tex("fabric");m=new THREE.MeshStandardMaterial({vertexColors:true,map:x.map,side:THREE.DoubleSide,roughness:1,transparent:true,opacity:.93,envMapIntensity:.3});m.userData.macro=1;patch(m,"out")}
 else if(name==="poolin"){const x=tex("mosaic");m=new THREE.MeshStandardMaterial({vertexColors:true,map:x.map,roughness:.5,side:THREE.DoubleSide,envMapIntensity:.5,emissive:0x2fb4d8,emissiveIntensity:0});m.userData.caust=true;patch(m,"in")}
 else if(name==="poolup"){const x=tex("mosaic");m=new THREE.MeshStandardMaterial({vertexColors:true,map:x.map,roughness:.5,envMapIntensity:.5,emissive:0x2fb4d8,emissiveIntensity:0})}
 else if(name==="glass")m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:U,vertexShader:`varying vec3 w;varying vec3 n;void main(){w=(modelMatrix*vec4(position,1.)).xyz;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
  fragmentShader:`uniform vec3 uSky,uHor;uniform float uNight;varying vec3 w;varying vec3 n;void main(){vec3 v=normalize(cameraPosition-w),N=normalize(n);if(dot(N,v)<0.)N=-N;float f=.06+.94*pow(1.-dot(N,v),4.);vec3 r=reflect(-v,N);float s=smoothstep(.35,.42,fract((w.x+w.z)*.22+w.y*.16))*(1.-smoothstep(.62,.7,fract((w.x+w.z)*.22+w.y*.16)));vec3 c=mix(uHor,uSky,clamp(r.y*1.4,0.,1.));gl_FragColor=vec4(c*(1.+.25*s),clamp(f*.75+.1+.06*s,0.,.8)*mix(1.,.45,uNight));}`});
 else if(name==="water")m=waterMat(false);else if(name==="waterin")m=waterMat(true);
 return MAT[name]=m;
}
function waterMat(inp){return new THREE.ShaderMaterial({transparent:true,uniforms:{...U,uN:{value:tex("water").normal}},vertexShader:`varying vec3 w;attribute vec3 color;varying vec3 c;void main(){w=(modelMatrix*vec4(position,1.)).xyz;c=color;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
 fragmentShader:`uniform vec3 uSun,uSky,uHor,uSunC;uniform float uTime,uNight;uniform sampler2D uN;varying vec3 w;varying vec3 c;${GLSL_POOL}
void main(){${inp?"if(!inPool(atGround(w)))discard;":""}
vec2 p=w.xz*.42;vec3 a=texture2D(uN,p+vec2(uTime*.013,uTime*.009)).xyz*2.-1.,b=texture2D(uN,p*2.3-vec2(uTime*.02,-uTime*.012)).xyz*2.-1.;
vec3 N=normalize(vec3((a.x+b.x*.6)*.42,1.,(a.y+b.y*.6)*.42)),v=normalize(cameraPosition-w);
float f=.03+.97*pow(1.-max(dot(N,v),0.),5.);vec3 r=reflect(-v,N);vec3 sk=mix(uHor,uSky,clamp(r.y*1.2,0.,1.));
float sp=pow(max(dot(r,uSun),0.),220.)*5.;float rip=.5+.5*(a.x+b.y*.7);
vec3 body=c*mix(.82,1.2,rip)*mix(1.,1.15,uNight);float al=mix(.42,.95,f);
gl_FragColor=vec4(mix(body*(uSunC*.22+uHor*.55+vec3(.08,.36,.44)*uNight),sk,f*.9)+uSunC*sp,clamp(al+sp,0.,1.));}`})}

/* ---------- בונה גאומטריה: x,y בתכנית, z גובה ---------- */
class Kit{
 constructor(seed){this.b={};this.t=[0,0,1,0];this.r=rng(seed);this.lights=[];this.glows=[]}
 at(x,y,deg,fn){const k=this.t,a=deg*D2R,c=Math.cos(a),s=Math.sin(a);this.t=[k[0]+x*k[2]-y*k[3],k[1]+x*k[3]+y*k[2],k[2]*c-k[3]*s,k[3]*c+k[2]*s];fn();this.t=k}
 W(x,y,z){const t=this.t;return [t[0]+x*t[2]-y*t[3],z,t[1]+x*t[3]+y*t[2]]}
 D(x,y,z){const t=this.t;return [x*t[2]-y*t[3],z,x*t[3]+y*t[2]]}
 bk(m){return this.b[m]||(this.b[m]={p:[],n:[],u:[],c:[],i:[]})}
 /* מצולע קמור עם נורמל לכל קודקוד */
 face(m,P,N,UV,C){const b=this.bk(m),o=b.p.length/3,one=typeof N[0]==="number";const W=P.map(q=>this.W(q[0],q[1],q[2])),M=P.map((_,i)=>{const n=one?N:N[i];return this.D(n[0],n[1],n[2])});
  W.forEach((w,i)=>{b.p.push(...w);b.n.push(...M[i]);b.u.push(...(UV?UV[i]:[P[i][0],P[i][1]]));const c=Array.isArray(C[0])?C[i]:C;b.c.push(c[0],c[1],c[2])});
  const e=(i,j,k)=>{const A=W[i],B=W[j],D=W[k],u=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],v=[D[0]-A[0],D[1]-A[1],D[2]-A[2]],n=M[i];return (u[1]*v[2]-u[2]*v[1])*n[0]+(u[2]*v[0]-u[0]*v[2])*n[1]+(u[0]*v[1]-u[1]*v[0])*n[2]};
  for(let k=1;k<P.length-1;k++){let s=e(0,k,k+1);if(s>=0)b.i.push(o,o+k,o+k+1);else b.i.push(o,o+k+1,o+k)}}
 box(m,x,y,w,d,z0,z1,col,o={}){if(w<=0||d<=0||z1<=z0)return;
  const D=[w,d,z1-z0],C=[x,y,(z0+z1)/2],g=o.g!=null?o.g:D[2]>=D[0]&&D[2]>=D[1]?2:D[0]>=D[1]?0:1,c=hex(col),q=o.fix?[0,0]:[this.r()*7,this.r()*7];
  for(let k=0;k<3;k++)for(const s of [-1,1]){if(k===2&&s<0&&z0<.02&&!o.bot)continue;if(o.skip&&o.skip(k,s))continue;
   const a=(k+1)%3,b=(k+2)%3,N=[0,0,0];N[k]=s;const P=[],UV=[];
   for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const p=C.slice();p[k]+=s*D[k]/2;p[a]+=i*D[a]/2;p[b]+=j*D[b]/2;P.push(p);const pa=p[a],pb=p[b];UV.push(a===g?[pb+q[0],pa+q[1]]:[pa+q[0],pb+q[1]])}
   this.face(m,P,N,UV,c)}}
 rbox(m,x,y,w,d,z0,z1,R,col){const D=[w/2,d/2,(z1-z0)/2],C=[x,y,(z0+z1)/2],r=Math.min(R,D[0],D[1],D[2]),c=hex(col),I=D.map(v=>v-r),b=this.bk(m),n=4,q=this.r();
  const st=[-1,-.72,.72,1],T=[-1,-.55,.55,1];
  for(let k=0;k<3;k++)for(const s of [-1,1]){const a=(k+1)%3,e=(k+2)%3,o=b.p.length/3;
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){const v=[0,0,0];v[k]=s*D[k];v[a]=i===0?-D[a]:i===3?D[a]:(i===1?-1:1)*I[a];v[e]=j===0?-D[e]:j===3?D[e]:(j===1?-1:1)*I[e];
    const inn=v.map((t,z)=>clamp(t,-I[z],I[z])),N=v.map((t,z)=>t-inn[z]);let l=Math.hypot(...N)||1;N.forEach((_,z)=>N[z]/=l);const p=inn.map((t,z)=>C[z]+t+N[z]*r);
    b.p.push(...this.W(...p));b.n.push(...this.D(...N));b.u.push(p[a]+q,p[e]+q);b.c.push(...c)}
   for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){const p=o+j*n+i,Q=[p,p+1,p+n+1,p+n];const g=t=>[b.p[t*3],b.p[t*3+1],b.p[t*3+2]],nn=t=>[b.n[t*3]+0,b.n[t*3+1],b.n[t*3+2]];const A=g(Q[0]),B=g(Q[1]),E=g(Q[2]),u=B.map((t,z)=>t-A[z]),v=E.map((t,z)=>t-A[z]),X=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],M=nn(Q[0]).map((t,z)=>t+nn(Q[2])[z]);
    if(X[0]*M[0]+X[1]*M[1]+X[2]*M[2]>=0)b.i.push(Q[0],Q[1],Q[2],Q[0],Q[2],Q[3]);else b.i.push(Q[0],Q[2],Q[1],Q[0],Q[3],Q[2])}}}
 /* גליל או חרוט בין שתי נקודות */
 tube(m,A,B,r0,r1,col,n=10,cap=true){const d=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],L=Math.hypot(...d)||1e-6,t=d.map(v=>v/L),h=Math.abs(t[2])<.9?[0,0,1]:[1,0,0],u=[t[1]*h[2]-t[2]*h[1],t[2]*h[0]-t[0]*h[2],t[0]*h[1]-t[1]*h[0]],lu=Math.hypot(...u);u.forEach((_,i)=>u[i]/=lu);const v=[t[1]*u[2]-t[2]*u[1],t[2]*u[0]-t[0]*u[2],t[0]*u[1]-t[1]*u[0]],c=hex(col);
  const N=i=>{const a=i/n*TAU;return u.map((x,z)=>x*Math.cos(a)+v[z]*Math.sin(a))},P=(o,r,k)=>o.map((x,z)=>x+k[z]*r),per=TAU*Math.max(r0,r1);
  for(let i=0;i<n;i++){const a=N(i),b=N(i+1);this.face(m,[P(A,r0,a),P(A,r0,b),P(B,r1,b),P(B,r1,a)],[a,b,b,a],[[i/n*per,0],[(i+1)/n*per,0],[(i+1)/n*per,L],[i/n*per,L]],c)}
  if(cap)for(const [o,r,s] of [[A,r0,-1],[B,r1,1]])if(r>.004)this.face(m,Array.from({length:n},(_,i)=>P(o,r,N(i))),t.map(x=>x*s),null,c)}
 cyl(m,x,y,r0,r1,z0,z1,col,n=20){this.tube(m,[x,y,z0],[x,y,z1],r0,r1,col,n)}
 ball(m,x,y,z,rx,ry,rz,col,o={}){const nu=o.n||14,nv=o.v||8,v0=o.half?0:-1,c=hex(col);for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const q=(a,b)=>{const t=Math.PI/2*(v0+(1-v0)*b/nv),f=a/nu*TAU,n=[Math.cos(t)*Math.cos(f),Math.cos(t)*Math.sin(f),Math.sin(t)];return [[x+n[0]*rx,y+n[1]*ry,z+n[2]*rz],n,[f*rx,t*rz]]},L=[q(i,j),q(i+1,j),q(i+1,j+1),q(i,j+1)];this.face(m,L.map(a=>a[0]),L.map(a=>a[1]),L.map(a=>a[2]),c)}}
 poly(m,pts,z,col,up=1){/* מצולע כללי שטוח */
  const c=hex(col),b=this.bk(m),o=b.p.length/3,f=THREE.ShapeUtils.triangulateShape(pts.map(q=>new THREE.Vector2(q[0],q[1])),[]);
  pts.forEach(q=>{b.p.push(...this.W(q[0],q[1],z));b.n.push(0,up,0);b.u.push(q[0],q[1]);b.c.push(...c)});
  f.forEach(t=>{const [i,j,k]=t,A=pts[i],B=pts[j],D=pts[k],cr=(B[0]-A[0])*(D[1]-A[1])-(B[1]-A[1])*(D[0]-A[0]);(cr<0)===(up>0)?b.i.push(o+i,o+j,o+k):b.i.push(o+i,o+k,o+j)})}
 ring(m,out,inn,z,col){const n=out.length;for(let i=0;i<n;i++){const j=(i+1)%n;this.face(m,[out[i],out[j],inn[j],inn[i]].map(q=>[q[0],q[1],z]),[0,0,1],null,hex(col))}}
 skirt(m,pts,z0,z1,col,inside){const n=pts.length;let A=0;pts.forEach((a,i)=>{const b=pts[(i+1)%n];A+=a[0]*b[1]-b[0]*a[1]});const s=(A>0?1:-1)*(inside?-1:1),q=this.r()*5;let run=0;
  pts.forEach((a,i)=>{const b=pts[(i+1)%n],L=Math.hypot(b[0]-a[0],b[1]-a[1])||1e-6;this.face(m,[[...a,z0],[...b,z0],[...b,z1],[...a,z1]],[s*(b[1]-a[1])/L,-s*(b[0]-a[0])/L,0],[[z0+q,run],[z0+q,run+L],[z1+q,run+L],[z1+q,run]],hex(col));run+=L})}
 /* עלווה: קלפים עם נורמל רך שיוצא ממרכז הגוש */
 core(blobs,k,col){blobs.forEach(b=>this.ball("paint",b[0],b[1],b[2],b[3]*k,b[4]*k,b[5]*k,col,{n:9,v:5}))}
 leaves(kind,blobs,n,size,cols,o={}){const m="leaf-"+kind,r=this.r,tot=blobs.reduce((s,b)=>s+b[3]*b[4]+b[5]*b[4],0),z0=o.z0??Math.min(...blobs.map(b=>b[2]-b[5])),z1=o.z1??Math.max(...blobs.map(b=>b[2]+b[5]));
  blobs.forEach(b=>{const k=Math.max(3,Math.round(n*(b[3]*b[4]+b[5]*b[4])/tot));for(let i=0;i<k;i++){
   const a=r()*TAU,zz=r()*2-1,q=Math.sqrt(1-zz*zz),d=[q*Math.cos(a),q*Math.sin(a),zz],R=.62+.42*Math.sqrt(r()),p=[b[0]+d[0]*b[3]*R,b[1]+d[1]*b[4]*R,b[2]+d[2]*b[5]*R];if(p[2]<(o.min??.03))continue;
   let f=[d[0]+(r()-.5)*1.5,d[1]+(r()-.5)*1.5,d[2]*.7+.35+(r()-.5)*1.2];if(o.up)f=[d[0]+(r()-.5)*.6,d[1]+(r()-.5)*.6,.12*(r()-.5)];let l=Math.hypot(...f)||1;f=f.map(v=>v/l);
   const h=Math.abs(f[2])<.95?[0,0,1]:[1,0,0];let u=[h[1]*f[2]-h[2]*f[1],h[2]*f[0]-h[0]*f[2],h[0]*f[1]-h[1]*f[0]];l=Math.hypot(...u);u=u.map(v=>v/l);let v=[f[1]*u[2]-f[2]*u[1],f[2]*u[0]-f[0]*u[2],f[0]*u[1]-f[1]*u[0]];
   if(!o.up){const t=r()*TAU,c=Math.cos(t),s=Math.sin(t),U2=u.map((x,z)=>x*c+v[z]*s);v=v.map((x,z)=>x*c-u[z]*s);u=U2}
   const s=size*(.7+.6*r())/2,hh=clamp((p[2]-z0)/Math.max(.1,z1-z0),0,1),N0=[d[0]*.8,d[1]*.8,d[2]*.6+.5],ln=Math.hypot(...N0),N=N0.map(x=>x/ln),base=hex(cols[Math.floor(r()*cols.length)]),k2=(.45+.35*hh+.32*(R-.62)/.42)*(.85+.3*r()),c=base.map(x=>x*k2);
   this.face(m,[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>p.map((x,z)=>x+(u[z]*i+v[z]*j)*s)),N,[[0,0],[1,0],[1,1],[0,1]],c)}})}
 light(x,y,z,col,I,dist,pri=1){const w=this.W(x,y,z);this.lights.push({p:w,col,I,dist,pri})}
 glow(x,y,z,size,col="#ffd9a0",a=1){this.glows.push({p:this.W(x,y,z),size,col,a})}
 build(){const g=new THREE.Group();for(const [m,b] of Object.entries(this.b)){if(!b.i.length)continue;const q=new THREE.BufferGeometry();q.setAttribute("position",new THREE.Float32BufferAttribute(b.p,3));q.setAttribute("normal",new THREE.Float32BufferAttribute(b.n,3));q.setAttribute("uv",new THREE.Float32BufferAttribute(b.u,2));q.setAttribute("color",new THREE.Float32BufferAttribute(b.c,3));q.setIndex(b.p.length/3>65535?new THREE.Uint32BufferAttribute(b.i,1):new THREE.Uint16BufferAttribute(b.i,1));
  const me=new THREE.Mesh(q,mat(m)),clear=["glass","water","waterin"].includes(m);me.castShadow=!clear&&!["lamp","poolin","poolup"].includes(m)&&!this.noCast;me.receiveShadow=!clear&&m!=="lamp";if(clear)me.renderOrder=m==="glass"?6:5;if(m==="cloth")me.renderOrder=4;g.add(me)}return g}
}

/* ---------- צמחייה ---------- */
const GREEN={tree:["#5d8a34","#6f9c3e","#4c7a2c"],olive:["#8d9b72","#7c8c62","#a0ab86"],citrus:["#3f7a2c","#4f8d35","#357026"],bush:["#4d8033","#5e9440","#417029"],hedge:["#3f7430","#4e863a","#356628"],cyp:["#2f5a2b","#3a6833","#264d25"],lav:["#7f8d68","#8c9a74"],rose:["#5f7f58","#6e8f64"]};
function blobTree(K,R,H0,H1,nb,kind,n,size,cols,trunk){
 const r=K.r,b=[],zc=(H0+H1)/2,hz=(H1-H0)/2;for(let i=0;i<nb;i++){const a=i/nb*TAU*1.62+r()*.7,q=i<2?.12*R:R*(.42+.2*r()),z=H0+hz*(.45+1.15*((i*.618+.2)%1)),s=R*(.46+.16*r());b.push([Math.cos(a)*q,Math.sin(a)*q,z,s,s,s*.82])}
 b.push([0,0,H1-hz*.45,R*.5,R*.5,hz*.55]);
 const tr=trunk||"#6e5842",tw=Math.max(.05,R*.085);let p=[0,0,0],lean=[(r()-.5)*.12,(r()-.5)*.12];const top=[lean[0]*2,lean[1]*2,H0+hz*.5];K.tube("wood",p,[lean[0],lean[1],H0*.7],tw*1.25,tw*.95,tr,9,false);K.tube("wood",[lean[0],lean[1],H0*.7],top,tw*.95,tw*.55,tr,8,false);
 b.slice(0,Math.min(7,b.length)).forEach(q=>K.tube("wood",[lean[0],lean[1],H0*.68],[q[0]*.8,q[1]*.8,q[2]],tw*.5,tw*.16,tr,6,false));
 K.core(b,.3,cmix(cols[0],"#0d1a08",.6));K.leaves(kind,b,n,size,cols,{min:.3});return b;
}
function palmTree(K,R,H){const r=K.r;let p=[0,0,0];const n=9;for(let i=0;i<n;i++){const z=(i+1)/n*H,q=[Math.sin(i/n*1.4)*.12,0,z],w=.14-.045*i/n;K.tube("wood",p,q,w*1.12,w*.94,i%2?"#8a7358":"#7b654c",12,false);p=q}
 K.ball("wood",p[0],p[1],H,.17,.17,.2,"#6d5a3c",{n:10,v:6});
 const F=19;for(let f=0;f<F;f++){const a=f*2.4+r()*.25,up=.2+.95*(f/F),L=R*(1.05+.18*r()),seg=11;let q=[p[0],p[1],H+.12],el=up*1.15,prev=null;const ca=Math.cos(a),sa=Math.sin(a),side=[-sa,ca,0],c0=[hex("#4f8a3a"),hex("#5f9a43"),hex("#437a33")][f%3];
  for(let s=0;s<=seg;s++){const t=s/seg,dir=[ca*Math.cos(el),sa*Math.cos(el),Math.sin(el)];const N=[-ca*Math.sin(el),-sa*Math.sin(el),Math.cos(el)];
   if(prev){K.tube("frond",prev,q,.016*(1-t)+.004,.016*(1-t)+.003,"#8d9a55",4,false);
    for(let h=0;h<3;h++){const e=q.map((x,z)=>mix(prev[z],x,h/3)),ll=L*.34*Math.sin(Math.PI*clamp(.12+t*.86,0,1))+.04;for(const sd of [-1,1]){const tip=e.map((x,z)=>x+(side[z]*sd*.82+dir[z]*.62)*ll+(z===2?-ll*.36:0)),w=dir.map(x=>x*.021),nn=[N[0]*.8+side[0]*sd*.35,N[1]*.8+side[1]*sd*.35,N[2]*.8+.4],nl=Math.hypot(...nn),k=.62+.5*t+.2*r();K.face("frond",[e.map((x,z)=>x-w[z]),e.map((x,z)=>x+w[z]),tip],nn.map(x=>x/nl),null,[c0.map(x=>x*k*.8),c0.map(x=>x*k*.8),c0.map(x=>x*k*1.25)])}}}
   prev=q;q=q.map((x,z)=>x+dir[z]*L/seg);el-=(.10+.17*t)*(1.2-.3*up)}}
}
function potted(K,x,y,s,kind){K.tube("paint",[x,y,.0],[x,y,.42*s],.17*s,.23*s,"#2e302f",18);K.cyl("soil",x,y,.2*s,.2*s,.405*s,.425*s,"#ffffff",14);
 K.at(x,y,0,()=>K.leaves(kind||"small",[[0,0,.68*s,.3*s,.3*s,.27*s],[.12*s,.08*s,.8*s,.2*s,.2*s,.2*s],[-.12*s,-.06*s,.78*s,.2*s,.2*s,.2*s]],110,.2*s,GREEN.bush))}

/* ---------- פריטים ---------- */
const WALL="#e9e6df",ROOF="#d9d6cf",CLAD="#8a5233",DARK="#2f3235";
function H3(it){return {poolC:0,poolF:0}[it.t]}
/* חזית הפונה לגינה: ויטרינה גדולה, חיפוי עץ ופנים מואר בערב */
function frontWall(K,L,H,T,depth,seed){
 const clad=L>=4.6?Math.min(2.3,L*.27):0,a=.35,b=L-(clad?clad+.4:.35),gh=2.3,W=b-a,inn=Math.min(2.4,depth*.55);
 /* s לאורך הקיר, y=0 פני הקיר, y<0 פנימה */
 const w=(s0,s1,z0,z1)=>K.box("matte",(s0+s1)/2,-T/2,s1-s0,T,z0,z1,WALL,{fix:1});
 w(0,a,0,H);w(b,L,0,H);w(a,b,gh,H);
 K.box("plank",(a+b)/2,-T-inn/2,W+.9,inn,-.02,.05,"#c9a679",{g:0});
 K.box("lit",(a+b)/2,-T-inn-.05,W+1,.1,0,H-.1,"#d9d0c0");[a-.45,b+.45].forEach(s=>K.box("lit",s,-T-inn/2,.1,inn,0,H-.1,"#d2c8b7"));K.box("lit",(a+b)/2,-T-inn/2,W+1,inn,H-.35,H-.3,"#e7e0d4",{bot:1});
 if(W>2.2){const sx=a+W*.36,sy=-T-inn+.55;K.rbox("fabric",sx,sy,Math.min(1.9,W*.5),.75,.12,.42,.07,"#7f8f92");K.rbox("fabric",sx,sy-.3,Math.min(1.9,W*.5),.2,.3,.82,.07,"#74858a");K.box("wood",sx,sy+.95,.8,.45,.3,.36,"#9b6f45");K.box("wood",a+W*.36,-T-inn+.02,1.1,.03,1.25,1.95,"#51646b")}
 /* וילון */
 for(const s0 of [a+.04,b-.62])for(let i=0;i<7;i++)K.box("lit",s0+.04+i*.083,-T-.16-(i%2)*.05,.085,.05,.08,gh-.02,"#f0ebe0");
 const n=Math.max(2,Math.round(W/1.25)),fr=DARK;K.box("metal",(a+b)/2,-.07,W,.09,gh-.07,gh,fr);K.box("metal",(a+b)/2,-.07,W,.11,0,.06,fr);
 for(let i=0;i<=n;i++)K.box("metal",clamp(a+W*i/n,a+.03,b-.03),-.07,.055,.08,.05,gh-.05,fr);
 for(let i=0;i<n;i++)K.face("glass",[[a+W*i/n,-.08-(i%2)*.02,.06],[a+W*(i+1)/n,-.08-(i%2)*.02,.06],[a+W*(i+1)/n,-.08-(i%2)*.02,gh-.06],[a+W*i/n,-.08-(i%2)*.02,gh-.06]],[0,1,0],null,[1,1,1]);
 if(clad){const s0=L-clad-.18,m=Math.round(clad/.135);for(let i=0;i<m;i++)K.box("wood",s0+(i+.5)*clad/m,.02,clad/m-.014,.04,.05,H-.06,cmix(CLAD,"#6e3f27",K.r()*.7),{g:2});K.box("paint",s0+clad/2,.004,clad,.01,.05,H-.06,"#2a1a12")}
 K.light((a+b)/2,.9,1.4,"#ffcf94",5.5,6,3);
 if(clad){const s=L-clad-.33;wallLamp(K,s,.0,1.9)}
}
function wallLamp(K,x,y,z){K.box("metal",x,y+.05,.09,.1,z-.11,z+.11,DARK);K.cyl("lamp",x,y+.06,.035,.035,z+.105,z+.115,"#ffe2b0",10);K.cyl("lamp",x,y+.06,.035,.035,z-.115,z-.105,"#ffe2b0",10);K.glow(x,y+.1,z-.35,.95,"#ffc987",.55);K.glow(x,y+.1,z+.3,.6,"#ffc987",.4);K.light(x,y+.35,z-.25,"#ffc27a",2.6,4,1)}
function plainWall(K,L,H,T){K.box("matte",L/2,-T/2,L,T,0,H,WALL,{fix:1});const n=Math.floor((L-1)/2.6);for(let i=0;i<n;i++){const s=L/2+(i-(n-1)/2)*2.6;K.box("metal",s,.0,1.15,.05,1,2.12,DARK);K.face("glass",[[s-.52,.03,1.05],[s+.52,.03,1.05],[s+.52,.03,2.07],[s-.52,.03,2.07]],[0,1,0],null,[1,1,1]);K.box("lit",s,.024,1.03,.004,1.05,2.07,"#4f5f66");K.box("stone",s,.05,1.3,.12,.95,1,"#cfc8ba")}}
function house(K,w,h,fronts,cut){
 const H=2.85,T=.2,sides=[[-w/2,h/2,w,0,h],[w/2,h/2,h,-90,w],[w/2,-h/2,w,180,h],[-w/2,-h/2,h,90,w]]; /* התחלה, אורך, סיבוב: החוצה = +y מקומי */
 if(cut){sides.forEach(([x,y,L,a])=>K.at(x,y,a,()=>{K.box("matte",L/2,-T/2,L,T,0,.32,WALL,{fix:1})}));K.box("plank",0,0,w-2*T,h-2*T,-.05,.04,"#c9a679");return}
 /* K.at מסובב כך ש־x מקומי מתקדם לאורך הקיר ו־y מקומי יוצא החוצה */
 sides.forEach(([x,y,L,a,dep],i)=>K.at(x,y,a,()=>fronts[i]?frontWall(K,L,H,T,dep):plainWall(K,L,H,T)));
 K.box("matte",0,0,w+.5,h+.5,H,H+.2,ROOF,{bot:1,fix:1});K.box("matte",0,0,w+.36,h+.36,H+.2,H+.24,"#c9c5bc",{fix:1});
}
function frame(K,w,h,H,col,m,post=.14){[-1,1].forEach(a=>[-1,1].forEach(b=>K.rbox(m,a*(w/2-post/2),b*(h/2-post/2),post,post,0,H,.02,col)));[-1,1].forEach(b=>K.rbox(m,0,b*(h/2-post/2),w,post*.8,H-.2,H,.015,col));[-1,1].forEach(a=>K.rbox(m,a*(w/2-post/2),0,post*.8,h,H-.19,H-.01,.015,col))}
function pergola(K,it,w,h,o){
 const alu=it.t==="perAlu",m=alu?"metal":"wood",base=alu?"#4d555b":it.t==="perLook"?"#9a6534":"#b17c45",col=o.colHex||base,H=2.5;
 frame(K,w,h,H,col,m);
 if(o.roof==="solid"){K.box(m,0,0,w+.2,h+.2,H,H+.07,col,{bot:1})}
 else if(o.roof==="fabric"){const n=Math.max(3,Math.round(w/.6));for(let i=0;i<n;i++){const a=-w/2+i*w/n,b=a+w/n,f=t=>H+.03-.1*Math.sin(t*Math.PI);for(let j=0;j<5;j++){const x=t=>a+(b-a)*t;K.face("cloth",[[x(j/5),-h/2,f(j/5)],[x((j+1)/5),-h/2,f((j+1)/5)],[x((j+1)/5),h/2,f((j+1)/5)],[x(j/5),h/2,f(j/5)]],[0,0,1],null,hex("#efe4c6"))}}}
 else{const st=o.roof==="dense"?.17:.3,n=Math.max(3,Math.round((w-.1)/st));for(let i=0;i<=n;i++)K.box(m,-w/2+.05+i*(w-.1)/n,0,alu?.05:.06,h+(alu?0:.3),H,H+.13,col)}
 for(let z=.18;z<2.15;z+=.15){if(o.back)K.box(m,0,-h/2+.07,w-.28,.03,z,z+.11,col);if(o.right)K.box(m,w/2-.07,0,.03,h-.28,z,z+.11,col);if(o.left)K.box(m,-w/2+.07,0,.03,h-.28,z,z+.11,col)}
 if(o.curt)[-1,1].forEach(a=>[-1,1].forEach(b=>{for(let i=0;i<5;i++)K.box("fabric",a*(w/2-.07+(i%2)*.03),b*(h/2-.2-i*.07),.035,.075,.05,H-.2,"#efeadf")}));
 if(o.fan){K.cyl("metal",0,0,.02,.02,2.2,H,"#333",8);K.cyl("metal",0,0,.09,.09,2.13,2.22,"#3a3d40",14);[0,120,240].forEach(a=>K.at(0,0,a,()=>K.box("wood",.4,0,.62,.12,2.17,2.185,"#5f4630",{bot:1})))}
 if(o.lights){const run=(ax,ay,bx,by)=>{const L=Math.hypot(bx-ax,by-ay);strand(K,ax,ay,bx,by,L,H-.12)};run(-w/2+.1,-h/2+.1,w/2-.1,-h/2+.1);run(-w/2+.1,h/2-.1,w/2-.1,h/2-.1);run(-w/2+.1,-h/2+.1,-w/2+.1,h/2-.1);run(w/2-.1,-h/2+.1,w/2-.1,h/2-.1);K.light(0,0,2.1,"#ffc77e",8,6,2)}
}
function strand(K,ax,ay,bx,by,L,z){const n=Math.max(2,Math.round(L/.42)),f=t=>z-.13*Math.sin(((t*L/2.1)%1)*Math.PI);let p=null;for(let i=0;i<=n*2;i++){const t=i/n/2,q=[mix(ax,bx,t),mix(ay,by,t),f(t)];if(p)K.tube("paint",p,q,.006,.006,"#2b2b2b",4,false);p=q;if(i%2){K.ball("lamp",q[0],q[1],q[2]-.05,.035,.035,.045,"#ffe4b0",{n:8,v:5});K.glow(q[0],q[1],q[2]-.05,.34,"#ffc67a",.8)}}}
const CUSHD={cream:"#e8e0d0",grey:"#9aa0a4",terra:"#c2704f",blue:"#5f83a8",green:"#7f9a72"},FRAMED={wood:["wood","#9a7348"],rattan:["rattan","#5a4a3b"],white:["paint","#e6e3db"],dark:["metal","#3b4044"]};
function sofa(K,w,h,P){
 const o=P.o,[fm,fc]=FRAMED[o.frame]||FRAMED.wood,cu=CUSHD[o.cush]||CUSHD.cream;
 if(o.rug){K.box("fabric",P.o.layout==="L"?.1:0,.1,w-.3,h-.3,.0,.018,"#c9bda6");K.box("fabric",P.o.layout==="L"?.1:0,.1,w-.55,h-.55,.018,.021,"#b6a78d")}
 P.seats.forEach(([x,y,sw,sd,side])=>{const hor=side==="back"||side==="front",L=hor?sw:sd,D=hor?sd:sw,ang={back:0,front:180,left:-90,right:90}[side];
  K.at(x,y,ang,()=>{/* מקומי: משענת ב־y שלילי */
   K.box(fm,0,0,L,D,.09,.24,fc);[-1,1].forEach(a=>[-1,1].forEach(b=>K.box(fm,a*(L/2-.05),b*(D/2-.05),.06,.06,0,.1,fc)));K.box(fm,0,-D/2+.04,L,.07,.2,.68,fc);
   const n=Math.max(1,Math.round(L/.75));for(let i=0;i<n;i++){const s=-L/2+(i+.5)*L/n,q=L/n;K.rbox("fabric",s,.06,q-.02,D-.16,.24,.42,.055,cu);K.rbox("fabric",s,-D/2+.17,q-.04,.17,.38,.82,.07,cu)}
   if(hor)K.rbox("fabric",-L/2+.42,-D/2+.32,.42,.15,.42,.78,.07,"#b9663f")})});
 if(P.table){const [x,y,tw,th]=P.table;if(o.table==="fire"){K.rbox("stone",x,y,tw,th,0,.4,.03,"#8a8c8c");K.box("metal",x,y,tw*.7,th*.42,.4,.41,"#1f1f1f");fire(K,x,y,.42,Math.min(tw,th)*.3)}else{K.box("wood",x,y,tw,th,.33,.38,"#8a5a34",{bot:1});[-1,1].forEach(a=>[-1,1].forEach(b=>K.box("metal",x+a*(tw/2-.06),y+b*(th/2-.06),.035,.035,0,.33,DARK)));K.cyl("paint",x+tw*.18,y,.06,.075,.38,.5,"#e8e4da",14);K.leaves("small",[[x+tw*.18,y,.58,.09,.09,.08]],14,.1,GREEN.bush);K.box("fabric",x-tw*.18,y+.04,.24,.17,.38,.405,"#d8c7a8")}}
 if(P.ott){const [x,y,a,b]=P.ott;K.rbox("fabric",x,y,a,b,.05,.4,.08,cu)}
}
function fire(K,x,y,z,s){const r=K.r;for(let i=0;i<9;i++){const a=r()*TAU,q=r()*s*.6,h=s*(.9+r()*1.1),px=x+Math.cos(a)*q,py=y+Math.sin(a)*q;K.tube("lamp",[px,py,z],[px+(r()-.5)*s*.3,py+(r()-.5)*s*.3,z+h],s*.2,.004,["#ff8a24","#ffb53d","#ff6a14"][i%3],7,false)}K.glow(x,y,z+s*.7,s*7,"#ff9a45",.8);K.light(x,y,z+.45,"#ff9040",9,6,3)}
function planter(K,w,h,z1,col){K.box("matte",0,0,w,h,0,z1,col,{skip:(k,s)=>k===2&&s>0});K.box("soil",0,0,w-.07,h-.07,z1-.06,z1-.03,"#ffffff");const t=.035;[[0,-h/2+t/2,w,t],[0,h/2-t/2,w,t],[-w/2+t/2,0,t,h],[w/2-t/2,0,t,h]].forEach(q=>K.box("matte",q[0],q[1],q[2],q[3],z1-.08,z1,col))}
function flowersOn(K,pts,z,cols){pts.forEach(([x,y,h])=>{const c=cols[Math.floor(K.r()*cols.length)];K.ball("paint",x,y,z+h,.028,.028,.02,c,{n:6,v:4})})}
const KTOP={granite:"#5e6165",quartz:"#e4e1d8",concrete:"#a9a6a0",steel:"#c3c9cd",wood:"#b07d43"},KFR={wood:["wood","#a97c4e"],dark:["paint","#3d4145"],white:["paint","#e9e6de"],olive:["paint","#6e7752"],stone:["stone","#cfc3a8"]};
function kitchen(K,w,h,kit){
 const top=KTOP[kit.top]||KTOP.granite,[fm,fc]=KFR[kit.front]||KFR.wood,tm=kit.top==="wood"?"wood":kit.top==="steel"?"metal":"matte";let x=-w/2;const sc=w/kit.m.reduce((s,m)=>s+m.w,0);
 kit.m.forEach(m=>{const W=m.w*sc,cx=x+W/2,k=m.k;x+=W;
  if(k==="bar"){K.box(tm,cx,.12,W,h+.25,.98,1.03,top,{bot:1});[-1,1].forEach(a=>K.box("metal",cx+a*(W/2-.08),0,.05,h*.7,0,.98,DARK));[-.22,.22].forEach(a=>{K.cyl("metal",cx+a*W,h/2+.35,.02,.02,0,.66,DARK,8);K.cyl("metal",cx+a*W,h/2+.35,.15,.15,0,.02,DARK,16);K.rbox("wood",cx+a*W,h/2+.35,.32,.32,.66,.71,.02,"#9a6d40")});return}
  K.box("paint",cx,-.02,W,h-.06,0,.1,"#26282a");K.box(fm,cx,-.01,W,h-.04,.1,.88,cmix(fc,"#000000",.25));K.rbox(tm,cx,0,W,h+.04,.88,.93,.012,top);
  const door=(dx,dw,z0,z1)=>{K.box(fm,dx,h/2-.02,dw-.012,.025,z0,z1,fc,{g:2});K.box("metal",dx,h/2+.012,Math.min(.22,dw*.5),.014,z1-.07,z1-.055,"#b9bfc3")};
  if(k==="fridge"){K.box("metal",cx,h/2-.015,W-.03,.05,.12,.86,"#8e9599");K.box("paint",cx,h/2+.012,W-.13,.02,.18,.8,"#17242b");for(let j=0;j<3;j++)for(let i=0;i<4;i++)K.tube("paint",[cx-(W-.24)/2+(i+.5)*(W-.24)/4,h/2+.02,.26+j*.19],[cx-(W-.24)/2+(i+.5)*(W-.24)/4,h/2+.03,.26+j*.19],.032,.032,["#5b2430","#2f4a2c","#7a5a26"][(i+j)%3],10)}
  else if(k==="drawers")[.12,.37,.62].forEach(z=>door(cx,W,z,z+.24));
  else if(k==="open"){K.box("paint",cx,h/2-.015,W-.06,.02,.14,.84,"#2b2521");K.box(fm,cx,h/2-.04,W-.06,.08,.46,.49,fc);[-.2,.05,.25].forEach((q,i)=>K.cyl("paint",cx+q*W,h/2-.02,.05,.05,.49,.62+.05*i,["#d8d3c6","#7fa0a8","#c2704f"][i],12))}
  else if(W>.55){door(cx-W/4,W/2,.12,.86);door(cx+W/4,W/2,.12,.86)}else door(cx,W,.12,.86);
  if(k==="sink"){K.box("metal",cx,.03,W*.66,h*.58,.928,.936,"#cfd5d8");K.box("paint",cx,.03,W*.58,h*.48,.935,.938,"#5b6266");K.tube("metal",[cx,-h*.3,.93],[cx,-h*.3,1.24],.014,.014,"#c9cfd2",8);K.tube("metal",[cx,-h*.3,1.24],[cx,-h*.06,1.26],.013,.013,"#c9cfd2",8);K.tube("metal",[cx,-h*.06,1.26],[cx,-h*.06,1.16],.013,.011,"#c9cfd2",8)}
  if(k==="grill"){K.rbox("metal",cx,-.03,W*.86,h*.76,.93,1.08,.03,"#8d9498");for(let i=0;i<4;i++)K.tube("paint",[cx-W*.3+i*W*.2,h*.35,1],[cx-W*.3+i*W*.2,h*.4,1],.025,.025,"#1f2123",10);K.at(cx,-.06,0,()=>{for(let i=0;i<8;i++){const a=i/8*Math.PI,b=(i+1)/8*Math.PI,R=h*.34,q=t=>[Math.cos(t)*R,Math.sin(t)*R*.8+1.08];const [y1,z1]=q(a),[y2,z2]=q(b);K.face("metal",[[-W*.41,y1,z1],[W*.41,y1,z1],[W*.41,y2,z2],[-W*.41,y2,z2]],[0,Math.cos((a+b)/2),Math.sin((a+b)/2)],null,hex("#53585c"))}[-1,1].forEach(s=>K.face("metal",Array.from({length:9},(_,i)=>{const t=i/8*Math.PI;return [s*W*.41,Math.cos(t)*h*.34,Math.sin(t)*h*.27+1.08]}),[s,0,0],null,hex("#3f4447")));K.tube("metal",[-W*.28,h*.37,1.16],[W*.28,h*.37,1.16],.012,.012,"#d8dcde",8)})}
  if(k==="charcoal"){K.box("metal",cx,0,W*.84,h*.72,.93,1.02,"#2b2b2d");K.box("lamp",cx,0,W*.74,h*.6,1.02,1.022,"#5a2410");for(let i=0;i<9;i++)K.box("metal",cx-W*.36+i*W*.09,0,.012,h*.62,1.04,1.052,"#9a9da0")}
  if(k==="taboon"){const R=Math.min(W,h)*.46;K.ball("matte",cx,0,.93,R,R,R*.95,"#c27a52",{half:1,n:20});K.box("paint",cx,R*.86,R*.8,.12,.93,.93+R*.5,"#1c130e");K.tube("metal",[cx,-R*.3,.93+R*.7],[cx,-R*.3,.93+R*1.7],.055,.055,"#3b3e41",10)}
  if(k==="burner"){K.cyl("metal",cx,0,Math.min(W,h)*.3,Math.min(W,h)*.3,.93,.95,"#202224",18);K.cyl("metal",cx,0,Math.min(W,h)*.12,Math.min(W,h)*.12,.95,.965,"#6d7074",12)}
 });
}
const FC={white:"#eeece6",brown:"#7a4a33",grey:"#97999b",dark:"#45494e"};
function fence(K,t,w,it,cut){
 const H=cut?.16:it.fh||{fPoly:1.8,fPvc:1}[t]||(t==="gate"?1.8:1.7),posts=(st,fn)=>{const n=Math.max(1,Math.round(w/st));for(let i=0;i<=n;i++)fn(-w/2+i*w/n)};
 if(cut){K.box("matte",0,0,w,.09,0,H,"#dedad0",{fix:1});return}
 if(t==="fPoly"){const c=FC[it.fc||"white"],lat=it.lattice,top=lat?H-.36:H,n=Math.max(1,Math.round(w/.2));for(let i=0;i<n;i++)K.box("paint",-w/2+(i+.5)*w/n,0,w/n-.006,.035,.06,top-.04,cmix(c,"#000000",i%2?0:.03));K.box("paint",0,0,w,.06,.02,.12,c);K.box("paint",0,0,w,.06,top-.09,top,c,{bot:1});if(lat){[0,1,2].forEach(j=>K.box("paint",0,0,w,.03,top+.06+j*.1,top+.1+j*.1,c,{bot:1}))}posts(2,x=>{K.box("paint",x,0,.11,.11,0,H+.04,c);K.box("paint",x,0,.14,.14,H+.04,H+.07,c)})}
 else if(t==="fPvc"){const c=FC[it.fc||"white"];[.2,H-.26].forEach(z=>K.box("paint",0,-.02,w,.03,z,z+.08,c,{bot:1}));const n=Math.max(1,Math.round(w/.15));for(let i=0;i<n;i++){const x=-w/2+(i+.5)*w/n;K.box("paint",x,.01,.088,.022,.05,H-.06,c);K.face("paint",[[x-.044,.021,H-.06],[x+.044,.021,H-.06],[x,.021,H]],[0,1,0],null,hex(c));K.face("paint",[[x-.044,-.001,H-.06],[x+.044,-.001,H-.06],[x,-.001,H]],[0,-1,0],null,hex(c))}posts(2,x=>K.box("paint",x,-.02,.1,.1,0,H+.02,c))}
 else if(t==="fAlu"||t==="fLook"){const c=t==="fAlu"?"#6b7780":"#97623a",m=t==="fAlu"?"metal":"wood";for(let z=.1;z<H-.08;z+=.145)K.box(m,0,0,w,.03,z,z+.115,c,{bot:1});posts(1.8,x=>K.box("metal",x,0,.07,.07,0,H+.03,t==="fAlu"?"#4d565c":"#3b3f42"))}
 else if(t==="fWood"){const n=Math.max(1,Math.round(w/.125));[.3,H-.35].forEach(z=>K.box("wood",0,-.03,w,.04,z,z+.09,"#8f6437",{bot:1}));for(let i=0;i<n;i++)K.box("wood",-w/2+(i+.5)*w/n,0,w/n-.018,.025,.04,H-.03*(i%2),cmix("#b98549","#9c6c3a",K.r()));posts(2,x=>K.box("wood",x,-.05,.09,.09,0,H+.03,"#8f6437"))}
 else if(t==="fBamS"){const n=Math.max(1,Math.round(w/.05));for(let i=0;i<n;i++)K.tube("wood",[-w/2+(i+.5)*w/n,(K.r()-.5)*.02,0],[-w/2+(i+.5)*w/n,(K.r()-.5)*.02,H-.1*K.r()],.022,.02,cmix("#cdb06a","#a98a45",K.r()),6,false);[.4,1.2].forEach(z=>K.tube("wood",[-w/2,.03,z],[w/2,.03,z],.02,.02,"#8a6d35",6))}
 else if(t==="gate"){K.box("metal",0,0,w-.1,.04,.08,.14,DARK,{bot:1});K.box("metal",0,0,w-.1,.04,H-.1,H-.04,DARK,{bot:1});const n=Math.max(2,Math.round(w/.11));for(let i=0;i<=n;i++)K.box("metal",-w/2+.05+i*(w-.1)/n,0,.025,.025,.08,H-.04,DARK);[-1,1].forEach(a=>K.box("matte",a*(w/2+.1),0,.24,.24,0,H+.12,"#dcd7cb"))}
}
function pool(K,w,h,o){/* שקועה: דופן פנימית, אבן שפה ומים */
 const D=1.35,W=.13,hw=w/2-.16,hh=h/2-.16,R=[[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]],O=[[-w/2-.12,-h/2-.12],[w/2+.12,-h/2-.12],[w/2+.12,h/2+.12],[-w/2-.12,h/2+.12]];
 const c1="#bfe6ea",c2=o.tint==="blue"?"#4f9fd8":o.tint==="grey"?"#8fb0b0":"#8fd9e0";
 K.ring("matte",O,R,.115,"#f1eee6");K.skirt("matte",O,-.1,.115,"#e6e2d8");K.skirt("matte",R,.02,.115,"#e9e5dc",true);
 const n=R.length;R.forEach((a,i)=>{const b=R[(i+1)%n],L=Math.hypot(b[0]-a[0],b[1]-a[1]),N=[(a[1]-b[1])/L*-1,(b[0]-a[0])/L*-1],q=[-(a[0]+b[0]),-(a[1]+b[1])],s=Math.sign(N[0]*q[0]+N[1]*q[1])||1,A=hex(c1),B=hex(c2,.8);K.face("poolin",[[...a,.02],[...b,.02],[...b,-D],[...a,-D]],[N[0]*s,N[1]*s,0],[[0,0],[L,0],[L,D],[0,D]],[A,A,B,B])});
 K.face("poolin",R.map(a=>[...a,-D]),[0,0,1],null,hex(c2));
 const sw=Math.min(1.1,w*.24);for(let i=0;i<3;i++){const x0=-hw,x1=-hw+sw*(3-i)/3,z=-.95+i*.28;K.face("poolin",[[x0,-hh,z],[x1,-hh,z],[x1,hh,z],[x0,hh,z]],[0,0,1],null,hex("#d4f0f1"));K.face("poolin",[[x1,-hh,z-.28],[x1,hh,z-.28],[x1,hh,z],[x1,-hh,z]],[1,0,0],null,hex("#a9dfe4"))}
 K.face("waterin",R.map(a=>[...a,-.09]),[0,0,1],null,hex(o.tint==="blue"?"#2b86c8":o.tint==="grey"?"#6d9a9c":"#4cc3d2"));
 K.light(0,0,.35,"#5fd6ee",4.5,Math.max(w,h)*.9+1,3);K.glow(0,0,.05,Math.max(w,h)*1.1,"#4fd0ea",.28);
 if(o.ladder!==false)[-.22,.22].forEach(q=>{K.tube("metal",[hw+.22,q,.05],[hw+.22,q,.75],.02,.02,"#dfe4e6",8);K.tube("metal",[hw+.22,q,.75],[hw-.12,q,.78],.02,.02,"#dfe4e6",8);K.tube("metal",[hw-.12,q,.78],[hw-.12,q,-.6],.02,.02,"#dfe4e6",8)});
}
function lounger(K,w,h){const c="#efece4";[-1,1].forEach(a=>K.box("paint",a*(w/2-.04),0,.05,h,.24,.3,"#f4f2ec",{bot:1}));[-.38,.38].forEach(y=>[-1,1].forEach(a=>K.box("paint",a*(w/2-.04),y*h,.045,.045,0,.25,"#f4f2ec")));
 const by=-h*.12;K.rbox("fabric",0,(by+h/2)/2,w-.06,h/2-by,.29,.37,.035,c);
 const bl=h/2+by,ca=Math.cos(.72),sa=Math.sin(.72);const P=(t,u)=>[by-t*ca-u*sa*-1*0,.33+t*sa];for(const s of [1]){const a=[-w/2+.03,by,.3],b=[w/2-.03,by,.3],t=[by-bl*ca,.3+bl*sa],n=[0,sa,ca];K.face("fabric",[[a[0],by+.05,.37],[b[0],by+.05,.37],[b[0],t[0]+.05,t[1]+.06],[a[0],t[0]+.05,t[1]+.06]],n,null,hex(c));K.face("fabric",[[a[0],by,.3],[b[0],by,.3],[b[0],t[0],t[1]],[a[0],t[0],t[1]]],[0,-sa,-ca],null,hex("#d9d5ca"));[-1,1].forEach(q=>K.face("fabric",[[q*(w/2-.03),by,.3],[q*(w/2-.03),by+.05,.37],[q*(w/2-.03),t[0]+.05,t[1]+.06],[q*(w/2-.03),t[0],t[1]]],[q,0,0],null,hex(c)));K.rbox("fabric",0,t[0]+.17,w*.62,.2,t[1]-.09,t[1]+.05,.05,"#2f7f86")}}
const SURFM={grassA:"grass",lawn:"grass",soil:"soil",tuff:"tuff",pebble:"pebble",paving:"brick",tiles:"tile",deckPine:"plank",deckSyn:"plank",deckIpe:"plank"};
const SURFC={grassA:"#ffffff",lawn:"#ffffff",soil:"#ffffff",tuff:"#ffffff",pebble:"#e6e3dc",paving:"#e6ddcf",tiles:"#b3b5b4",deckPine:"#d9a868",deckSyn:"#9c7a5b",deckIpe:"#9a5a37"};
function surface(K,it,w,h,lift){
 const t=it.t,z=.03+lift;
 if(t==="step"){const n=Math.max(1,Math.round(Math.max(w,h)/.62)),along=h>=w;for(let i=0;i<n;i++){const s=(i+.5)/n-.5;K.rbox("stone",along?(K.r()-.5)*.1:s*w,along?s*h:(K.r()-.5)*.1,along?Math.min(w,.95)*(.86+.12*K.r()):.46,along?.46:Math.min(h,.95)*(.86+.12*K.r()),-.05,.045,.03,"#d9d3c6")}return}
 const c=it.t==="deckSyn"&&it.fin==="grey"?"#979a9b":SURFC[t];
 if(t.startsWith("deck")){K.box("plank",0,0,w,h,-.12,.085+lift,c,{g:w>=h?0:1,fix:1});return}
 if(t==="soil"){K.box("soil",0,0,w,h,-.1,.05+lift,"#ffffff");const n=Math.round(w*h*4.2);for(let i=0;i<Math.min(n,70);i++){const x=(K.r()-.5)*(w-.25),y=(K.r()-.5)*(h-.25),s=.14+.12*K.r();K.leaves("small",[[x,y,s*.9,s,s,s*.85]],20,.17,i%3?GREEN.bush:GREEN.citrus);if(i%2)flowersOn(K,Array.from({length:6},()=>[x+(K.r()-.5)*s*1.5,y+(K.r()-.5)*s*1.5,s*.7+.12*K.r()]),.08,[["#d9486f","#f0c33c","#ffffff","#9a5fc4"][i%4]])}return}
 K.box(SURFM[t],0,0,w,h,-.12,(t==="grassA"||t==="lawn"?.012:z)+lift,c,{fix:1});
}
/* מוסיף ל־K את הפריט במערכת הצירים שלו */
function drawItem(K,it,q,ctx){
 const w=q.w,h=q.h,m=Math.min(w,h),id=it.t,r=K.r;
 if(SURFM[id]||id==="step")return surface(K,it,w,h,ctx.lift||0);
 switch(id){
 case"house":return house(K,w,h,ctx.fronts,ctx.cut);
 case"wall":{const H=ctx.cut?.2:2.2;K.box("matte",0,0,w,Math.max(h,.18),0,H,WALL,{fix:1});K.rbox("stone",0,0,w+.04,Math.max(h,.18)+.06,H,H+.05,.015,"#d6cfc0");return}
 case"door":{const n=Math.max(2,Math.round(w/1.2));K.box("metal",0,0,w,.1,2.1,2.2,DARK,{bot:1});K.box("metal",0,0,w,.1,0,.05,DARK);for(let i=0;i<=n;i++)K.box("metal",-w/2+.03+i*(w-.06)/n,0,.06,.09,0,2.15,DARK);K.box("lit",0,-.05,w-.05,.01,.05,2.1,"#77868a");for(const s of [1])K.face("glass",[[-w/2+.03,.02,.05],[w/2-.03,.02,.05],[w/2-.03,.02,2.1],[-w/2+.03,.02,2.1]],[0,1,0],null,[1,1,1]);K.light(0,.8,1.3,"#ffcf94",3,4,1);return}
 case"fPoly":case"fPvc":case"fAlu":case"fLook":case"fWood":case"fBamS":case"gate":return fence(K,id,w,it,ctx.cut);
 case"fHedge":{const H=ctx.cut?.3:1.35,d=Math.max(.4,h);K.box("paint",0,0,w-.1,d*.6,0,H-.12,"#24401c");const n=Math.max(1,Math.round(w/.42)),b=[];for(let i=0;i<n;i++)for(let z=.25;z<H;z+=.36)b.push([-w/2+(i+.5)*w/n,0,Math.min(z,H-.2),.27,d*.56,.24]);K.leaves("small",b,Math.round(w*H*150),.21,GREEN.hedge,{z0:0,z1:H});return}
 case"curbC":case"curbN":case"curbB":case"curbA":case"curbM":{const c={curbC:"#b9b7b2",curbN:"#d3c4a5",curbB:"#55565b",curbA:"#4d5a41",curbM:"#aab1b8"}[id];if(id==="curbM"||id==="curbA"){K.box(id==="curbM"?"metal":"paint",0,0,w,.03,-.05,.08,c);return}const n=Math.max(1,Math.round(w/(id==="curbN"?.34:.5)));for(let i=0;i<n;i++)K.rbox(id==="curbC"?"matte":"stone",-w/2+(i+.5)*w/n,0,w/n-.012,.13,-.06,id==="curbN"?.09+.03*r():.1,.018,cmix(c,"#ffffff",r()*.14));return}
 case"lString":{[-w/2,w/2].forEach(x=>K.box("metal",x,0,.05,.05,0,2.5,DARK));strand(K,-w/2,0,w/2,0,w,2.45);K.light(0,0,2.1,"#ffc77e",6,6,2);return}
 case"perAlu":case"perLook":case"perWood":return pergola(K,it,w,h,ctx.opt);
 case"sail":{const a=[-w/2,-h/2,2.7],b=[w/2,-h/2,2.25],d=[w*.1,h/2,2.5];[a,b,d].forEach(p=>K.tube("metal",[p[0],p[1],0],[p[0]*1.02,p[1]*1.02,p[2]+.1],.045,.035,"#4f555a",10));const N=9,P=(i,j)=>{const u=i/N,v=j/N,s=1-u-v,k=.5*Math.min(u*v+v*s+s*u,.33),c=[a,b,d].reduce((t,p,z)=>t.map((x,y)=>x+p[y]*[s,u,v][z]),[0,0,0]),cx=(a[0]+b[0]+d[0])/3,cy=(a[1]+b[1]+d[1])/3,pull=1-.28*Math.min(s*u*(v<.02?1:0)+u*v*(s<.02?1:0)+s*v*(u<.02?1:0),.25)*4*.5;return [cx+(c[0]-cx)*pull,cy+(c[1]-cy)*pull,c[2]-k]};for(let i=0;i<N;i++)for(let j=0;i+j<N;j++){K.face("cloth",[P(i,j),P(i+1,j),P(i,j+1)],[0,0,1],null,hex("#eadfbf"));if(i+j<N-1)K.face("cloth",[P(i+1,j),P(i+1,j+1),P(i,j+1)],[0,0,1],null,hex("#eadfbf"))}return}
 case"tree":blobTree(K,m/2*1.12,1.3,3.5+m*.12,9,"broad",560,.34,GREEN.tree);return;
 case"olive":blobTree(K,m/2*1.08,1,2.7,9,"small",620,.32,GREEN.olive,"#8c8272");return;
 case"lemon":case"mandarin":{const b=blobTree(K,m/2,.75,2.35,8,"broad",470,.26,GREEN.citrus);const c=id==="lemon"?"#f3cf2a":"#f08a22";for(let i=0;i<26;i++){const q=b[i%b.length],a=r()*TAU,z=r()*1.5-.9,s=Math.sqrt(Math.max(0,1-z*z));K.ball("paint",q[0]+Math.cos(a)*s*q[3]*1.02,q[1]+Math.sin(a)*s*q[4]*1.02,q[2]+z*q[5],.042,.042,id==="lemon"?.052:.04,c,{n:9,v:6})}return}
 case"cypress":{const R=m/2,H=5.2,b=[];for(let i=0;i<16;i++){const z=.35+i/15*(H-.75),t=1-(z-.3)/H,q=R*(.24+.7*Math.pow(t,.6))*(i===0?.85:1);b.push([0,0,z,q,q,.34])}K.tube("wood",[0,0,0],[0,0,H*.9],.07,.02,"#5b4632",8,false);K.leaves("needle",b,820,.34,GREEN.cyp,{up:1,min:.05});return}
 case"palm":return palmTree(K,m*.95,2.9);
 case"bush":{const s=m/2,b=[[0,0,s*.75,s*.85,s*.85,s*.75],[s*.35,s*.2,s*1,s*.5,s*.5,s*.5],[-s*.3,-s*.25,s*1.05,s*.5,s*.5,s*.45]];K.core(b,.66,"#26401b");K.leaves("small",b,260,.18,GREEN.bush);return}
 case"rosemary":K.leaves("needle",[[0,0,m*.5,m*.45,m*.45,m*.5]],150,.2,GREEN.rose,{up:1});return;
 case"lavender":{K.leaves("needle",[[0,0,m*.36,m*.42,m*.42,m*.34]],90,.18,GREEN.lav,{up:1});for(let i=0;i<46;i++){const a=r()*TAU,q=Math.sqrt(r())*m*.42,x=Math.cos(a)*q,y=Math.sin(a)*q,z=.3+.16*r();K.tube("frond",[x*.6,y*.6,.12],[x,y,z],.004,.004,"#7f8f5c",4,false);K.tube("paint",[x,y,z],[x*1.03,y*1.03,z+.1],.014,.006,i%2?"#7d62b5":"#9179c4",6,false)}return}
 case"agave":{for(let i=0;i<30;i++){const a=i*2.4,e=.25+.95*(i/30),L=m*(.5-.12*i/30),d=[Math.cos(a)*Math.cos(e),Math.sin(a)*Math.cos(e),Math.sin(e)],s=[-Math.sin(a)*.055*m*1.2,Math.cos(a)*.055*m*1.2,0],md=d.map((x,z)=>x*L*.45+(z===2?.03:0)),t=d.map((x,z)=>x*L+(z===2?.03:0)),N=[-Math.cos(a)*Math.sin(e),-Math.sin(a)*Math.sin(e),Math.cos(e)],c=hex(i%2?"#7ea58c":"#6f9880");K.face("frond",[[0,0,.03],md.map((x,z)=>x+s[z]),t,md.map((x,z)=>x-s[z])],N,null,[c.map(x=>x*.55),c,c.map(x=>x*1.3),c])}return}
 case"planterS":{planter(K,w,h,.38,"#b4775a");const n=Math.max(2,Math.round(w/.17));for(let i=0;i<n;i++)K.leaves("small",[[-w/2+(i+.5)*w/n,(r()-.5)*.08,.45,.09,.11,.1]],12,.13,GREEN.citrus);return}
 case"planter":{planter(K,w,h,.48,"#5f6466");const n=Math.max(2,Math.round(w/.26)),b=[];for(let i=0;i<n;i++)b.push([-w/2+(i+.5)*w/n,(r()-.5)*.06,.66,.17,.19,.2]);K.core(b,.6,"#26401b");K.leaves("small",b,75*n,.17,GREEN.bush);flowersOn(K,Array.from({length:n*7},()=>[(r()-.5)*(w-.12),(r()-.5)*(h-.02),.24+.16*r()]),.48,["#e0527a","#f7f2ea","#f2c238"]);return}
 case"umbrella":{const R=m/2,H=2.35;K.cyl("metal",0,0,.025,.025,0,H+.25,"#e6e6e2",10);K.cyl("stone",0,0,.24,.24,0,.07,"#8f8f8b",18);for(let i=0;i<8;i++){const a=i*TAU/8,b=a+TAU/8,A=[Math.cos(a)*R,Math.sin(a)*R,H-.28],B=[Math.cos(b)*R,Math.sin(b)*R,H-.28],T=[0,0,H+.2],c=(a+b)/2,N=[Math.cos(c)*.42,Math.sin(c)*.42,.9];K.face("cloth",[T,A,B],N,null,hex("#efe7d3"));K.face("cloth",[A,B,[B[0],B[1],B[2]-.14],[A[0],A[1],A[2]-.14]],[Math.cos(c),Math.sin(c),0],null,hex("#e2d8c0"));K.tube("metal",[0,0,H-.05],[A[0]*.98,A[1]*.98,A[2]],.008,.008,"#ddd",4,false)}return}
 case"kitchen":case"kitchenR":return kitchen(K,w,h,it.kit||{top:"granite",front:"wood",m:w>1.9?[{k:"sink",w:.8},{k:"cab",w:.6},{k:"grill",w:.9}]:[{k:"sink",w:.6},{k:"grill",w:.9}]});
 case"bbq":{K.box("metal",0,0,w*.6,h*.8,.08,.72,"#33373a");[-1,1].forEach(a=>K.tube("paint",[a*w*.22,-h*.32,.05],[a*w*.22,h*.32,.05],.055,.055,"#1f2123",12));K.box("metal",0,0,w,h*.8,.72,.77,"#aab0b3");K.rbox("metal",0,0,w*.6,h*.85,.77,.93,.03,"#3a3e41");K.ball("metal",0,0,.92,w*.3,h*.42,.24,"#2d3033",{half:1,n:18});K.tube("metal",[-w*.18,h*.44,1],[w*.18,h*.44,1],.013,.013,"#d5dadd",8);for(let i=0;i<4;i++)K.tube("paint",[-w*.18+i*w*.12,h*.42,.84],[-w*.18+i*w*.12,h*.46,.84],.024,.024,"#c8cdd0",10);return}
 case"taboon":{const R=m*.46;K.cyl("brick",0,0,R,R,0,.8,"#c98f6b",26);K.cyl("stone",0,0,R*1.06,R*1.06,.8,.86,"#cfc3ab",26);K.ball("matte",0,0,.86,R*.95,R*.95,R*.85,"#c67c55",{half:1,n:26,v:9});K.box("paint",0,R*.82,R*.78,.24,.86,1.12,"#17100c");K.box("brick",0,R*.93,R*1,.06,1.12,1.18,"#a86a4a",{bot:1});K.tube("metal",[0,-R*.3,1.15],[0,-R*.3,1.75],.06,.06,"#3a3d40",12);K.cyl("metal",0,-R*.3,.09,.02,1.75,1.83,"#3a3d40",12);K.box("lamp",0,R*.945,R*.5,.005,.88,.99,"#ff8a2c");K.glow(0,R,.95,.9,"#ff9a45",.7);return}
 case"firepit":{const R=m/2,n=16;for(let z=0;z<3;z++)for(let i=0;i<n;i++)K.at(0,0,(i+z*.5)/n*360,()=>K.rbox("stone",R-.09,0,.17,TAU*R/n-.02,z*.115,z*.115+.108,.018,cmix("#b9ae9a","#9d937f",r())));K.cyl("soil",0,0,R-.15,R-.15,0,.2,"#777777",20);for(let i=0;i<5;i++){const a=i*1.256;K.tube("wood",[Math.cos(a)*R*.5,Math.sin(a)*R*.5,.22],[-Math.cos(a)*.03,-Math.sin(a)*.03,.42],.035,.03,"#4a3323",7)}fire(K,0,0,.26,R*.32);return}
 case"jacuzzi":{K.rbox("wood",0,0,w-.02,h-.02,0,.28,.03,"#7d5a3e");const n=Math.round(w/.14);for(let i=0;i<n;i++)[-1,1].forEach(a=>{K.box("wood",-w/2+(i+.5)*w/n,a*(h/2-.01),w/n-.012,.03,.05,.7,"#86603f",{g:2});K.box("wood",a*(w/2-.01),-h/2+(i+.5)*h/n,.03,h/n-.012,.05,.7,"#86603f",{g:2})});const N=24,O=Array.from({length:N},(_,i)=>{const a=i/N*TAU,c=Math.cos(a),s=Math.sin(a),k=1/Math.max(Math.abs(c),Math.abs(s));return [c*k*w/2,s*k*h/2]}),I=O.map(([x,y])=>{const l=Math.hypot(x/(w/2),y/(h/2));return [x/l*.8,y/l*.8]});K.ring("paint",O,I,.78,"#eef0ee");K.skirt("paint",O,.7,.78,"#eef0ee");K.skirt("poolup",I,.3,.78,"#a9e0e6",true);K.poly("poolup",I,.3,"#9fdde6");K.poly("water",I,.71,"#4cc3d2");K.light(0,0,.95,"#5fd6ee",5,3.4,2);K.glow(0,0,.85,2.1,"#4fd0ea",.35);return}
 case"fountain":{const R=m/2,ci=(q,n=26)=>Array.from({length:n},(_,i)=>[Math.cos(i/n*TAU)*q,Math.sin(i/n*TAU)*q]);K.ring("stone",ci(R),ci(R-.1),.4,"#d6cdba");K.skirt("stone",ci(R),0,.4,"#cfc5b1");K.skirt("stone",ci(R-.1),.1,.4,"#b9ae98",true);K.poly("poolup",ci(R-.1),.12,"#a9d8dc");K.poly("water",ci(R-.1),.32,"#4bb7c4");K.cyl("stone",0,0,.13,.07,.1,.85,"#d6cdba",16);K.ball("stone",0,0,.98,.26,.26,-.1,"#d6cdba",{half:1,n:20,v:4});K.poly("water",ci(.23,18),.97,"#7fd6df");K.light(0,0,.6,"#8fe0f0",3,3,1);return}
 case"sofa":return sofa(K,w,h,ctx.sofa);
 case"dining":{const tw=w*.66,th=Math.min(h*.5,1),n=Math.max(1,Math.floor(tw/.58)),wd="#a87c4f";for(let i=0;i<Math.round(th/.11);i++)K.box("wood",0,-th/2+(i+.5)*th/Math.round(th/.11),tw,th/Math.round(th/.11)-.008,.71,.75,wd,{bot:1,g:0});K.box("wood",0,0,tw-.2,.06,.62,.71,"#8d653c");[-1,1].forEach(a=>[-1,1].forEach(b=>K.box("wood",a*(tw/2-.09),b*(th/2-.09),.075,.075,0,.71,"#8d653c")));
  const seat=(x,y,a)=>K.at(x,y,a,()=>{[-1,1].forEach(i=>[-1,1].forEach(j=>K.box("wood",i*.19,j*.19,.035,.035,0,j<0?.86:.42,"#8d653c")));K.box("wood",0,0,.43,.43,.41,.44,wd,{bot:1});K.rbox("fabric",0,.01,.41,.4,.44,.49,.02,"#e6dfd0");[.58,.7,.82].forEach(z=>K.box("wood",0,-.19,.37,.02,z,z+.05,wd,{bot:1}))});
  for(let i=0;i<n;i++){const x=-tw/2+(i+.5)*tw/n;seat(x,-th/2-.2,0);seat(x,th/2+.2,180)}if(w-tw>.75){seat(-tw/2-.22,0,-90);seat(tw/2+.22,0,90)}
  for(let i=0;i<n;i++)[-1,1].forEach(b=>K.cyl("paint",-tw/2+(i+.5)*tw/n,b*th*.29,.11,.13,.75,.762,"#f3f1ea",18));K.cyl("paint",0,0,.05,.07,.75,.95,"#6f8f94",14);K.leaves("small",[[0,0,1.03,.13,.13,.11]],22,.13,GREEN.olive);return}
 case"lounger":return w<=h?lounger(K,w,h):K.at(0,0,90,()=>lounger(K,h,w));
 case"swing":{const H=2;[-1,1].forEach(a=>{K.tube("wood",[a*w/2,-h*.45,0],[a*w*.46,0,H],.05,.045,"#8d653c",8);K.tube("wood",[a*w/2,h*.45,0],[a*w*.46,0,H],.05,.045,"#8d653c",8)});K.tube("wood",[-w/2,0,H],[w/2,0,H],.055,.055,"#8d653c",10);[-1,1].forEach(a=>[-.18,.2].forEach(y=>K.tube("metal",[a*w*.32,0,H],[a*w*.32,y,y<0?.95:.6],.008,.008,"#777",5,false)));for(let i=0;i<4;i++)K.box("wood",0,-.18+i*.13,w*.68,.11,.48,.51,"#b98a57",{bot:1,g:0});K.rbox("fabric",0,.02,w*.64,.46,.51,.6,.04,"#e6dfd0");for(let i=0;i<4;i++)K.box("wood",0,-.24-i*.015,w*.68,.02,.6+i*.12,.7+i*.12,"#b98a57",{bot:1,g:0});return}
 case"tramp":{const R=m/2;for(let i=0;i<6;i++){const a=i*TAU/6;K.tube("metal",[Math.cos(a)*R*.94,Math.sin(a)*R*.94,0],[Math.cos(a)*R*.94,Math.sin(a)*R*.94,.7],.025,.025,"#9aa1a6",8)}const ci=(q,n=30)=>Array.from({length:n},(_,i)=>[Math.cos(i/n*TAU)*q,Math.sin(i/n*TAU)*q]);K.ring("paint",ci(R),ci(R*.8),.74,"#2f6f8f");K.skirt("paint",ci(R),.68,.74,"#285f7c");K.poly("fabric",ci(R*.8),.725,"#26282b");return}
 case"playh":case"shed":{const s=id==="shed",wh=s?1.95:1.25,rh=s?2.5:1.95,wc=s?"#a9ada0":"#cf9a62",rc=s?"#50575a":"#a4543c";K.box(s?"wood":"wood",0,0,w,h,0,wh,wc,{g:2});const n=Math.round(w/.13);for(let i=0;i<n;i++)[-1,1].forEach(a=>K.box("wood",-w/2+(i+.5)*w/n,a*(h/2+.008),w/n-.01,.018,.02,wh,cmix(wc,"#6b5a3f",r()*.22),{g:2}));const nh=Math.round(h/.13);for(let i=0;i<nh;i++)[-1,1].forEach(a=>K.box("wood",a*(w/2+.008),-h/2+(i+.5)*h/nh,.018,h/nh-.01,.02,wh,cmix(wc,"#6b5a3f",r()*.22),{g:2}));
  const o=.14,e=wh-.05,s2=Math.hypot(h/2+o,rh-e),N=(rh-e)/s2,M=(h/2+o)/s2;[-1,1].forEach(a=>{K.face(s?"metal":"wood",[[-w/2-o,a*(h/2+o),e],[w/2+o,a*(h/2+o),e],[w/2+o,0,rh],[-w/2-o,0,rh]],[0,a*N,M],[[0,0],[w,0],[w,s2],[0,s2]],hex(rc));K.face("paint",[[-w/2-o,a*(h/2+o),e-.05],[w/2+o,a*(h/2+o),e-.05],[w/2+o,a*(h/2+o),e],[-w/2-o,a*(h/2+o),e]],[0,a,0],null,hex(rc,.7))});[-1,1].forEach(a=>K.face("wood",[[a*w/2,-h/2,wh],[a*w/2,h/2,wh],[a*w/2,0,rh-.06]],[a,0,0],null,hex(wc)));K.box("wood",-w*.12,h/2+.025,Math.min(.75,w*.4),.03,.03,Math.min(wh-.12,1.75),s?"#7f857a":"#8f5f38",{g:2});K.box("metal",-w*.12+Math.min(.75,w*.4)*.36,h/2+.05,.03,.03,Math.min(wh,1.75)*.5,Math.min(wh,1.75)*.5+.12,"#222");if(!s){K.box("paint",w*.28,h/2+.02,.4,.03,.6,1,"#f3efe4");K.box("lit",w*.28,h/2+.036,.33,.01,.64,.96,"#6f8790")}return}
 case"stairs":{const n=Math.max(2,Math.round(h/.3));for(let i=0;i<n;i++){K.rbox("stone",0,-h/2+(i+.5)*h/n,w,h/n,0,(n-i)*.17-.03,.015,"#cdc6b8");K.rbox("matte",0,-h/2+(i+.5)*h/n+.01,w+.03,h/n+.02,(n-i)*.17-.03,(n-i)*.17,.012,"#dedace")}return}
 case"lPath":K.cyl("metal",0,0,.045,.045,0,.62,DARK,14);K.cyl("lamp",0,0,.042,.042,.62,.7,"#ffe2b0",14);K.cyl("metal",0,0,.055,.055,.7,.74,DARK,14);K.glow(0,0,.66,1.1,"#ffc987",.75);K.light(0,0,.62,"#ffc27a",3.2,4,2);return;
 case"lSolar":K.cyl("metal",0,0,.012,.012,0,.34,"#3a3d40",8);K.cyl("lamp",0,0,.04,.05,.34,.43,"#ffe9c4",12);K.cyl("metal",0,0,.07,.07,.43,.455,"#23282d",14);K.glow(0,0,.38,.7,"#ffd9a0",.7);K.light(0,0,.42,"#ffd29a",1.3,2.6,.6);return;
 case"lFlood":K.box("metal",0,0,.3,.07,2.2,2.42,"#2f3337",{bot:1});K.box("lamp",0,.037,.25,.004,2.23,2.39,"#fff0cf");K.glow(0,.1,2.3,1.5,"#ffe0b0",.7);K.light(0,.5,2,"#ffd9a0",9,8,2.5);return;
 case"lSpot":K.cyl("metal",0,0,.012,.012,0,.12,DARK,8);K.tube("metal",[0,0,.12],[.03,.02,.26],.045,.055,DARK,12);K.cyl("lamp",.03,.02,.045,.045,.262,.268,"#ffe2b0",12);K.glow(.03,.02,.32,.8,"#ffc987",.8);K.light(0,0,.6,"#ffc27a",3.4,4.2,2);return;
 case"lWall":K.box("matte",0,-.06,.16,.1,0,1.75,"#d8d3c8");wallLamp(K,0,-.01,1.6);return;
 case"tap":K.box("wood",0,-.03,.09,.07,0,.75,"#7d5b3a");K.tube("metal",[0,0,.62],[0,.14,.62],.018,.018,"#c9a24a",8);K.tube("metal",[0,.14,.62],[0,.14,.54],.016,.016,"#c9a24a",8);return;
 case"socket":K.box("metal",0,0,.1,.08,0,.5,"#59636b");K.box("paint",0,.045,.085,.012,.33,.47,"#eef2f5");return;
 case"irrig":K.cyl("paint",0,0,.16,.16,0,.04,"#2e5d34",18);K.cyl("paint",0,0,.03,.02,.04,.14,"#222",10);return;
 case"poolC":case"poolF":return pool(K,w,h,it.opt||{});
 }
 K.rbox("paint",0,0,w,h,0,.4,.04,ctx.col||"#a9a49a");
}
/* בריכה עילית: P מגיע מהחישוב הקיים של האפליקציה */
const PDC={syn:"#9c7a5b",pine:"#d9a868",ipe:"#9a5a37",grey:"#8e9394"};
function poolUp(K,P,tint){
 const {o,d,pw,ph,round,H,Zd}=P,dc=PDC[o.wood]||PDC.syn,N=round?28:4,wc=tint==="blue"?"#2b86c8":tint==="grey"?"#6d9a9c":"#4cc3d2",ic=tint==="blue"?"#7cc0e6":tint==="grey"?"#a9c4c4":"#a4e2e6";
 const loop=(e)=>round?Array.from({length:N},(_,i)=>[Math.cos(i/N*TAU)*(pw/2+e),Math.sin(i/N*TAU)*(pw/2+e)]):[[-pw/2-e,-ph/2-e],[pw/2+e,-ph/2-e],[pw/2+e,ph/2+e],[-pw/2-e,ph/2+e]];
 const I=loop(-.09),O=loop(.03),wall=o.kind==="steel"?"#dfe3e5":"#aebfc8",top=d>0?Zd+.045:H;
 K.ring(d>0?"plank":"paint",O,I,top,d>0?cmix(dc,"#ffffff",.12):"#eef1f1");K.skirt("poolup",I,.08,top,ic,true);K.poly("poolup",I,.08,ic);K.poly("water",I,top-.13,wc);
 if(d>0){const out=P.outer,ins=round?null:loop(.03);
  if(round){const n=out.length;for(let i=0;i<N;i++){const f=q=>{const L=Math.hypot(...q),c=q[0]/L,s=q[1]/L;let t=1e9;out.forEach((a,k)=>{const b=out[(k+1)%n],ex=b[0]-a[0],ey=b[1]-a[1],det=c*-ey+s*ex;if(Math.abs(det)<1e-9)return;const tt=(a[0]*-ey+a[1]*ex)/det,u=(c*a[1]-s*a[0])/det;if(tt>0&&u>=-1e-6&&u<=1+1e-6)t=Math.min(t,tt)});return [c*t,s*t]};const a=O[i],b=O[(i+1)%N];K.face("plank",[f(a),f(b),b,a].map(q=>[...q,Zd]),[0,0,1],null,hex(dc))}}
  else K.ring("plank",out,ins,Zd,dc);
  /* חיפוי לוחות אופקי */
  const nl=Math.max(4,Math.round(Zd/.14)),n=out.length;out.forEach((a,i)=>{const b=out[(i+1)%n],L=Math.hypot(b[0]-a[0],b[1]-a[1]),an=Math.atan2(b[1]-a[1],b[0]-a[0])/D2R;K.at((a[0]+b[0])/2,(a[1]+b[1])/2,an,()=>{K.box("paint",0,.02,L-.02,.02,0,Zd-.03,"#1d1713");for(let k=0;k<nl;k++)K.box("wood",0,0,L+.01,.035,k*Zd/nl+.012,(k+1)*Zd/nl,cmix(dc,"#000000",.06+.1*K.r()),{g:0,bot:1})})});
  K.skirt("wood",O,Zd,top,cmix(dc,"#ffffff",.1));
  if(P.steps){const m=5,sd=1.05;for(let i=0;i<m;i++){const z=Zd*(m-i)/(m+1);K.box("wood",0,P.h/2+(i+.5)*sd/m,P.stepW,sd/m,0,z-.04,cmix(dc,"#000000",.18));K.box("plank",0,P.h/2+(i+.5)*sd/m+.01,P.stepW+.04,sd/m+.02,z-.04,z,dc,{g:0})}}
  if(o.rail)P.rail.forEach(([a,b])=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]),k=Math.max(1,Math.round(L/1.1)),q=t=>[mix(a[0],b[0],t)*.985,mix(a[1],b[1],t)*.985];for(let i=0;i<=k;i++){const p=q(i/k);K.box("metal",p[0],p[1],.045,.045,Zd,Zd+.95,"#3a3f42")}[.95,.65,.35].forEach(z=>K.tube("metal",[...q(0),Zd+z],[...q(1),Zd+z],z>.9?.022:.008,z>.9?.022:.008,"#3a3f42",7))});
  if(o.lights)P.leds.forEach(([x,y])=>{K.cyl("lamp",x,y,.03,.03,Zd,Zd+.006,"#ffe2b0",10);K.glow(x,y,Zd+.03,.5,"#ffd08c",.8)});
 }else{const Q=loop(0);K.skirt("paint",Q,0,H-.02,wall);const n=round?14:0,legs=[];if(round)for(let i=0;i<n;i++)legs.push([Math.cos(i/n*TAU)*(pw/2+.05),Math.sin(i/n*TAU)*(pw/2+.05)]);else{const k=Math.max(2,Math.round(pw/1.1));for(let i=0;i<=k;i++)legs.push([-pw/2+i*pw/k,-ph/2-.05],[-pw/2+i*pw/k,ph/2+.05])}if(o.kind==="frame")legs.forEach(([x,y])=>K.tube("metal",[x,y,0],[x,y,H],.03,.03,"#8d989f",8));
  const ly=(round?pw:ph)/2;[-.2,.2].forEach(x=>{K.tube("metal",[x,ly+.62,0],[x,ly+.03,H+.4],.018,.018,"#dfe4e6",8);K.tube("metal",[x,ly-.4,.2],[x,ly-.03,H+.4],.018,.018,"#dfe4e6",8)});[.28,.56,.84].forEach(z=>K.box("metal",0,ly+.62-z*.44,.4,.07,z,z+.02,"#dfe4e6",{bot:1}))}
 K.light(0,0,H+.6,"#5fd6ee",2.6,Math.max(pw,ph)+1,3);K.glow(0,0,top,Math.max(pw,ph)*1.05,"#4fd0ea",.3);
}

window.G3D={_:{get THREE(){return THREE},set THREE(v){THREE=v},rng,hex,lin,cmix,tex,mat,patch,Kit,drawItem,poolUp,potted,glowTex,U,MAT,TEX,POOLN,D2R,TAU,clamp,mix,setAniso:v=>ANISO=v}};
})();
/* ---------- הסצנה ---------- */
(function(){
"use strict";
const L=window.G3D._,{rng,hex,mat,Kit,drawItem,poolUp,glowTex,U,POOLN,D2R,TAU,clamp,mix}=L;
let THREE=null,R=null,canvas=null,host=null,labelBox=null,scene=null,cam=null,root=null,sunL=null,skyL=null,hemi=null,bounce=null,catcher=null,grassM=null,sel3=null,envDay=null,envNight=null,skyDome=null,farGround=null,contactMat=null;
let P=null,G=null,items=new Map(),B=null,helpers=null,lightsPool=[],glowG=null,failed=false,loading=null;
const V={az:35,el:33,zoom:1,pan:[0,0],night:false,labels:true,shift:0};
let W=0,H=0,DPR=1,rtA=null,rtS=null,rtSum=null,quad=null,qs=null,qc=null,FT=null;
let nAcc=0,lastTouch=0,raf=0,running=false,interacting=false,NS=48,capN=null;
const q2=v=>Math.round(v*1000)/1000;

/* טעינת three.js רק כשצריך */
function load(src){return new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>no(new Error("load "+src));document.head.appendChild(s)})}
function supported(){if(failed)return false;try{const c=document.createElement("canvas");return !!(c.getContext("webgl2")||c.getContext("webgl"))}catch(e){return false}}
function ready(opts){
 if(loading)return loading;
 return loading=(async()=>{if(!window.THREE)await load((opts&&opts.three)||"three.min.js");init(opts||{})})().catch(e=>{failed=true;console.warn("3D",e);throw e});
}
function init(o){
 THREE=L.THREE=window.THREE;
 canvas=o.canvas||document.createElement("canvas");canvas.className="g3c";
 R=new THREE.WebGLRenderer(Object.assign({canvas,alpha:true,antialias:false,premultipliedAlpha:true,powerPreference:"high-performance",preserveDrawingBuffer:true},o.context?{context:o.context}:{}));
 const gl2=R.capabilities.isWebGL2;FT=o.float||(gl2?THREE.HalfFloatType:THREE.UnsignedByteType);if(FT===THREE.HalfFloatType&&!R.extensions.has("EXT_color_buffer_float")&&!R.extensions.has("EXT_color_buffer_half_float"))FT=THREE.UnsignedByteType;
 if(FT===THREE.UnsignedByteType)NS=0;
 L.setAniso(Math.min(8,R.capabilities.getMaxAnisotropy()));
 R.setClearColor(0,0);R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;R.shadowMap.autoUpdate=true;R.toneMapping=THREE.NoToneMapping;R.outputColorSpace=THREE.LinearSRGBColorSpace;
 scene=new THREE.Scene();cam=new THREE.PerspectiveCamera(24,1,.5,200);
 scene.fog=new THREE.Fog(0xdfe9ee,42,115);
 /* סביבת חוץ פרוצדורלית לתאורת IBL והשתקפויות, יום ולילה */
 const envTex=night=>{const W2=256,H2=128,d=new Uint8Array(W2*H2*4);
  const zen=night?[10,20,34]:[58,108,172],hor=night?[26,40,50]:[216,230,236],gnd=night?[14,20,13]:[104,116,78];
  for(let j=0;j<H2;j++){const v=j/(H2-1),el=Math.PI*(.5-v);
   for(let i=0;i<W2;i++){const u=i/W2,az=u*TAU;
    let c=el>=0?hor.map((h,k)=>mix(h,zen[k],Math.pow(Math.sin(el),.55))):hor.map((h,k)=>mix(h,gnd[k],Math.pow(Math.sin(-el),.6)));
    /* כתם שמש/ירח רך בכיוון התאורה */
    const sa=-38*D2R,se=(night?52:47)*D2R,sd=[Math.sin(sa)*Math.cos(se),Math.sin(se),Math.cos(sa)*Math.cos(se)];
    const dir=[Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)];
    const dot=dir[0]*sd[0]+dir[1]*sd[1]+dir[2]*sd[2],glow=Math.pow(Math.max(dot,0),night?90:26)*(night?.55:1.5);
    const o=(j*W2+i)*4;for(let k=0;k<3;k++)d[o+k]=clamp(c[k]+glow*(night?190:255)*(k===2?.92:1),0,255);d[o+3]=255}}
  const t=new THREE.DataTexture(d,W2,H2,THREE.RGBAFormat);t.mapping=THREE.EquirectangularReflectionMapping;t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t};
 try{const pm=new THREE.PMREMGenerator(R);envDay=pm.fromEquirectangular(envTex(false)).texture;envNight=pm.fromEquirectangular(envTex(true)).texture;pm.dispose()}catch(e){envDay=envNight=null}
 if(envDay)scene.environment=envDay;
 U.uPools.value=Array.from({length:POOLN},()=>new THREE.Vector4(0,0,0,0));U.uPoolR.value=Array.from({length:POOLN},()=>new THREE.Vector2(1,0));
 U.uSun.value=new THREE.Vector3(0,1,0);U.uSky.value=new THREE.Color();U.uHor.value=new THREE.Color();U.uSunC.value=new THREE.Color();
 sunL=new THREE.DirectionalLight(0xffffff,3);skyL=new THREE.DirectionalLight(0xffffff,0);
 for(const l of [sunL,skyL]){l.castShadow=true;const s=o.shadow||2048;l.shadow.mapSize.set(l===sunL?s:s/2,l===sunL?s:s/2);l.shadow.bias=-.0006;l.shadow.normalBias=.03;l.shadow.radius=l===sunL?2.2:3;scene.add(l,l.target)}
 hemi=new THREE.HemisphereLight(0xffffff,0xffffff,1);scene.add(hemi);
 for(let i=0;i<8;i++){const p=new THREE.PointLight(0xffffff,0,5,1.7);scene.add(p);lightsPool.push(p)}
 root=new THREE.Group();scene.add(root);glowG=new THREE.Group();scene.add(glowG);
 catcher=new THREE.Mesh(new THREE.PlaneGeometry(120,120),L.patch(new THREE.ShadowMaterial({opacity:.42,color:0x1c2a26}),"catch"));catcher.rotation.x=-Math.PI/2;catcher.position.y=-.15;catcher.receiveShadow=true;catcher.renderOrder=-1;catcher.material.fog=false;scene.add(catcher);
 /* כיפת שמיים: גרדיאנט, שמש רכה, אובך באופק וכוכבים בלילה */
 skyDome=new THREE.Mesh(new THREE.SphereGeometry(58,28,14),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:U,
  vertexShader:`varying vec3 d;void main(){d=normalize(position);vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;}`,
  fragmentShader:`uniform vec3 uSky,uHor,uSun,uSunC;uniform float uNight;varying vec3 d;
void main(){float h=clamp(d.y,-1.,1.);
 vec3 c=h>=0.?mix(uHor,uSky,pow(h,.48)):mix(uHor,uHor*.72,pow(-h,.6));
 float sd=max(dot(normalize(d),uSun),0.);
 c+=uSunC*(pow(sd,240.)*2.4+pow(sd,18.)*.20)*mix(1.,.35,uNight);
 c+=vec3(.9,.94,1.)*pow(sd,900.)*3.*uNight;
 vec3 sp=floor(normalize(d)*160.);float st=fract(sin(dot(sp,vec3(12.9898,78.233,37.719)))*43758.5453);
 c+=vec3(.85,.9,1.)*step(.9975,st)*smoothstep(.04,.3,h)*uNight*.8;
 gl_FragColor=vec4(c,1.);}`}));
 skyDome.renderOrder=-3;skyDome.frustumCulled=false;scene.add(skyDome);
 /* קרקע רחוקה מעבר למגרש, מתבהרת לאופק */
 {const geo=new THREE.CircleGeometry(58,48),pos=geo.attributes.position,col=[];
  for(let i=0;i<pos.count;i++){const r=Math.hypot(pos.getX(i),pos.getY(i))/58;
   const c=[mix(.62,1.12,Math.pow(r,1.6)),mix(.68,1.14,Math.pow(r,1.6)),mix(.52,1.0,Math.pow(r,1.6))];col.push(...c)}
  geo.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
  const gm=L.tex("grass").map.clone();gm.repeat.set(26,26);gm.needsUpdate=true;
  farGround=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,map:gm,roughness:1,envMapIntensity:.3}));
  farGround.rotation.x=-Math.PI/2;farGround.position.y=-.17;farGround.receiveShadow=true;farGround.renderOrder=-2;scene.add(farGround)}
 /* שלב סופי: מיזוג דגימות, חשיפה וצבע */
 qs=new THREE.Scene();qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
 const vs="varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}";
 quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),null);quad.frustumCulled=false;qs.add(quad);
 quad.userData={add:new THREE.ShaderMaterial({uniforms:{t:{value:null}},vertexShader:vs,fragmentShader:"uniform sampler2D t;varying vec2 u;void main(){gl_FragColor=min(texture2D(t,u),vec4(12.));}",blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneFactor,depthTest:false,depthWrite:false}),
  fin:new THREE.ShaderMaterial({uniforms:{a:{value:null},s:{value:null},n:{value:1},f:{value:0},e:{value:1},sat:{value:1}},vertexShader:vs,depthTest:false,depthWrite:false,blending:THREE.NoBlending,transparent:true,fragmentShader:`uniform sampler2D a,s;uniform float n,f,e,sat;varying vec2 u;
vec3 tm(vec3 x){x*=e;vec3 c=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);return c;}
void main(){vec4 A=texture2D(a,u),c=A;if(f>0.)c=mix(A,texture2D(s,u)/n,f);float al=clamp(c.a,0.,1.);vec3 x=al>0.001?c.rgb/al:vec3(0.);x=tm(x);float g=dot(x,vec3(.2126,.7152,.0722));x=max(mix(vec3(g),x,sat),0.);x=mix(x*12.92,1.055*pow(max(x,vec3(1e-5)),vec3(1./2.4))-.055,step(vec3(.0031308),x));gl_FragColor=vec4(x*al,al);}`})};
 canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();failed=true;if(helpers&&helpers.lost)helpers.lost()});
}
function sizeRT(){
 const w=Math.max(2,Math.round(W*DPR)),h=Math.max(2,Math.round(H*DPR));if(rtA&&rtA.width===w&&rtA.height===h)return;
 [rtA,rtS,rtSum].forEach(t=>t&&t.dispose());const o={type:FT,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,colorSpace:THREE.LinearSRGBColorSpace};
 if(FT===THREE.FloatType)o.minFilter=o.magFilter=THREE.NearestFilter;
 rtA=new THREE.WebGLRenderTarget(w,h,{...o,samples:R.capabilities.isWebGL2?4:0});rtS=new THREE.WebGLRenderTarget(w,h,o);rtSum=new THREE.WebGLRenderTarget(w,h,{...o,depthBuffer:false});
}

/* ---------- בניית הגינה ---------- */
const FILLT=new Set(["f","x","k"]);
function inPoly(x,y,p){let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c}
function inRect(x,y,it,m=0){const a=-(it.r||0)*D2R,dx=x-it.x,dy=y-it.y,u=dx*Math.cos(a)-dy*Math.sin(a),v=dx*Math.sin(a)+dy*Math.cos(a);return Math.abs(u)<=it.w/2+m&&Math.abs(v)<=it.h/2+m}
const COVER=new Set(["soil","tuff","pebble","paving","tiles","deckPine","deckSyn","deckIpe","poolC","poolF","poolA","jacuzzi","house","shed","playh","stairs","kitchen","kitchenR"]);
const CONTACT=new Set(["perAlu","perLook","perWood","sail","tree","olive","lemon","mandarin","cypress","palm","bush","rosemary","lavender","agave","planter","planterS","umbrella","kitchen","kitchenR","bbq","taboon","firepit","jacuzzi","fountain","sofa","dining","lounger","swing","tramp","playh","shed","stairs","poolA"]);
const disp=g=>g.traverse(o=>{if(o.geometry)o.geometry.dispose()});
function clearRoot(){while(root.children.length){const c=root.children.pop();disp(c)}while(glowG.children.length){const c=glowG.children.pop();c.material.dispose()}if(grassM){scene.remove(grassM);grassM.geometry.dispose();grassM.dispose();grassM=null}items.clear()}
function setProject(p,g,h){
 helpers=h;P=p;G=g;clearRoot();
 const pts=g.pts,live=p.items.filter(i=>h.TY[i.t]&&!FILLT.has(h.TY[i.t].shape)),fill=p.items.some(i=>h.TY[i.t]&&h.TY[i.t].shape==="f");
 const surf=live.filter(i=>COVER.has(i.t));const onSurf=(x,y)=>live.some(i=>/^(tiles|paving|deck)/.test(i.t)&&inRect(x,y,i));
 /* גבולות */
 const all=pts.slice();live.forEach(i=>{if(!i.sides&&i.t!=="house"){const r=Math.max(i.w,i.h)/2;all.push([i.x-r*.7,i.y-r*.7],[i.x+r*.7,i.y+r*.7])}});if(!all.length)all.push([0,0],[8,8]);
 const xs=all.map(a=>a[0]),ys=all.map(a=>a[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 B={cx:(x0+x1)/2,cy:(y0+y1)/2,x0,x1,y0,y1,rad:Math.hypot(x1-x0,y1-y0)/2,pts:all,houses:live.filter(i=>i.t==="house")};
 if(skyDome)skyDome.position.set(B.cx,0,B.cy);if(farGround)farGround.position.set(B.cx,-.17,B.cy);
 /* בריכות שקועות: חיתוך הקרקע */
 const inG=live.filter(i=>i.t==="poolC"||i.t==="poolF").slice(0,POOLN);
 for(let i=0;i<POOLN;i++){const it=inG[i];if(it){U.uPools.value[i].set(it.x,it.y,it.w/2-.168,it.h/2-.168);const a=(it.r||0)*D2R;U.uPoolR.value[i].set(Math.cos(a),Math.sin(a))}else U.uPools.value[i].set(0,0,0,0)}
 /* קרקע */
 const K=new Kit("ground");
 if(pts.length>2){
  K.poly(fill?"grass":"sand",pts,0,fill?"#ffffff":"#efe6d2");K.skirt("matte",pts,-.15,.0,"#cfcabd");
  pts.forEach((a,i)=>{const b=pts[(i+1)%pts.length],Le=Math.hypot(b[0]-a[0],b[1]-a[1]);if(Le<.05)return;const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,n=[(b[1]-a[1])/Le,-(b[0]-a[0])/Le];if([-.35,.35].some(s=>onSurf(mx+n[0]*s,my+n[1]*s)&&!inPoly(mx+n[0]*s,my+n[1]*s,pts))||B.houses.some(o=>inRect(mx,my,o,.25)))return;
   K.at(mx,my,Math.atan2(b[1]-a[1],b[0]-a[0])/D2R,()=>K.box("matte",0,0,Le+.12,.12,-.15,.045,"#dedacf",{fix:1}))});
 }
 const gm=K.build();gm.children.forEach(c=>c.castShadow=false);gm.userData.ground=1;root.add(gm);
 /* פריטים */
 const order=live.slice().sort((a,b)=>h.layer(a)-h.layer(b));let lift=0;
 order.forEach(it=>{if(COVER.has(it.t)&&!it.sides)lift+=.004;try{addItem(it,lift)}catch(e){console.warn("3D item",it.t,e)}});
 grass(fill,live,surf,h.gq||1);
 cutaway(true);refreshNight();dirty();
}
function segsOf(it){return it.sides?helpers.sideSegs(it,G).map(q=>({x:q.cx,y:q.cy,r:q.ang,w:q.L,h:it.h,seed:it.id+q.i})):[{x:it.x,y:it.y,r:it.r||0,w:it.w,h:it.h,seed:it.id}]}
function addItem(it,lift){
 const rec={it,parts:[]};
 segsOf(it).forEach((q,qi)=>{
  if(it.sides&&it.t[0]==="f"&&hidden(q))return;
  const g=new THREE.Group();g.position.set(q.x,0,q.y);g.rotation.y=-q.r*D2R;g.userData.id=it.id;
  const mk=cut=>{const K=new Kit(q.seed+(cut?"c":""));const c={lift,cut,opt:helpers.per(it),col:helpers.TY[it.t].col};if(it.t==="house")c.fronts=fronts(it);if(it.t==="sofa")c.sofa=helpers.sofa(it);
   if(it.t==="poolA")poolUp(K,helpers.pool(it),(it.opt||{}).tint);else drawItem(K,it,q,c);const o=K.build();o.userData.lights=K.lights;o.userData.glows=K.glows;return o};
  const full=mk(false);g.add(full);let low=null;
  /* צל מגע רך מתחת לפריט, כדי שלא ייראה צף מעל הקרקע */
  let disc=null;
  if(CONTACT.has(it.t)&&q.w>.25&&q.h>.25){
   if(!contactMat){const S2=128,d=new Uint8Array(S2*S2*4);
    for(let j=0;j<S2;j++)for(let i=0;i<S2;i++){const q2=Math.hypot(i-(S2-1)/2,j-(S2-1)/2)/((S2-1)/2),a=Math.pow(clamp(1-q2,0,1),1.7),o=(j*S2+i)*4;d[o]=d[o+1]=d[o+2]=8;d[o+3]=a*255}
    const t=new THREE.DataTexture(d,S2,S2,THREE.RGBAFormat);t.needsUpdate=true;
    contactMat=new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,opacity:.3});contactMat.fog=false}
   disc=new THREE.Mesh(new THREE.PlaneGeometry(q.w+.42,q.h+.42),contactMat);
   disc.rotation.x=-Math.PI/2;disc.position.y=.018;disc.renderOrder=1;disc.raycast=()=>{};g.add(disc)}
  if(["house","wall","fHedge","fPoly","fPvc","fAlu","fLook","fWood","fBamS"].includes(it.t)){low=mk(true);low.visible=false;g.add(low)}
  root.add(g);rec.parts.push({g,q,full,low,cut:false,disc})});
 items.set(it.id,rec);
}
/* גדר שצמודה לקיר הבית מיותרת */
function hidden(q){return B.houses.some(o=>inRect(q.x,q.y,o,.3))}
/* אילו קירות של הבית פונים לגינה */
function fronts(it){const a=(it.r||0)*D2R,c=Math.cos(a),s=Math.sin(a),W2=(x,y)=>[it.x+x*c-y*s,it.y+x*s+y*c],{w,h}=it,sd=[[[-w/2,h/2],[w/2,h/2],[0,1]],[[w/2,h/2],[w/2,-h/2],[1,0]],[[w/2,-h/2],[-w/2,-h/2],[0,-1]],[[-w/2,-h/2],[-w/2,h/2],[-1,0]]];
 const sc=sd.map(([p,q,n])=>{let k=0;for(let i=1;i<8;i++){const t=i/8,z=W2(mix(p[0],q[0],t)+n[0]*1.1,mix(p[1],q[1],t)+n[1]*1.1);const other=B.houses.some(o=>o!==it&&inRect(z[0],z[1],o));if(!other&&(inPoly(z[0],z[1],G.pts)||P.items.some(o=>/^(tiles|paving|deck|per)/.test(o.t)&&inRect(z[0],z[1],o))))k++}return k/7*Math.hypot(q[0]-p[0],q[1]-p[1])}),m=Math.max(...sc);return sc.map(v=>v===m&&v>2)}
function grass(fill,live,surf,quality){
 const patches=live.filter(i=>i.t==="grassA"||i.t==="lawn");if(!fill&&!patches.length)return;
 const areas=[];if(fill&&G.pts.length>2)areas.push({b:[Math.min(...G.pts.map(a=>a[0])),Math.min(...G.pts.map(a=>a[1])),Math.max(...G.pts.map(a=>a[0])),Math.max(...G.pts.map(a=>a[1]))],f:(x,y)=>inPoly(x,y,G.pts)});
 patches.forEach(i=>{const r=Math.hypot(i.w,i.h)/2;areas.push({b:[i.x-r,i.y-r,i.x+r,i.y+r],f:(x,y)=>inRect(x,y,i,-.02)&&!(fill&&inPoly(x,y,G.pts))})});
 const tot=areas.reduce((s,a)=>s+(a.b[2]-a.b[0])*(a.b[3]-a.b[1]),0),MAX=Math.round(46000*quality),st=Math.max(.05,Math.sqrt(tot/MAX)),r=rng("tuft"),M=[],n2=rng("n2"),ph=Array.from({length:6},()=>[n2()*2-1,n2()*2-1,n2()*6]);
 const steps=live.filter(i=>i.t==="step");
 areas.forEach(a=>{for(let x=a.b[0]+st/2;x<a.b[2];x+=st)for(let y=a.b[1]+st/2;y<a.b[3];y+=st){const X=x+(r()-.5)*st,Y=y+(r()-.5)*st;if(!a.f(X,Y)||surf.some(i=>i.t==="fountain"?0:inRect(X,Y,i,/^pool[CF]/.test(i.t)?.13:.01))||steps.some(i=>inRect(X,Y,i,0)&&r()<.75))continue;M.push(X,Y)}});
 if(!M.length)return;
 const K=new Kit("blade");for(let i=0;i<7;i++){const a=i*2.4+.4,q=st*.55*Math.sqrt((i+.5)/7),x=Math.cos(a)*q,y=Math.sin(a)*q,h=.045+.035*K.r(),t=K.r()*TAU,wx=Math.cos(t)*.0085,wy=Math.sin(t)*.0085,lx=(K.r()-.5)*.05,ly=(K.r()-.5)*.05,c=[.05,.095,.025],e=[.185,.27,.085];K.face("blade",[[x-wx,y-wy,0],[x+wx,y+wy,0],[x+lx,y+ly,h]],[lx*3,ly*3,1],null,[c,c,e])}
 const geo=K.build().children[0].geometry;grassM=new THREE.InstancedMesh(geo,mat("blade"),M.length/2);const m4=new THREE.Matrix4(),qn=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0),ps=new THREE.Vector3(),sc=new THREE.Vector3(),col=new THREE.Color();
 for(let i=0;i<M.length/2;i++){const x=M[i*2],y=M[i*2+1];let k=0;ph.forEach(([a,b,c],j)=>k+=Math.sin((x*a+y*b)*(1.1+j*.9)+c)/6);ps.set(x,0,y);qn.setFromAxisAngle(up,r()*TAU);const s=.8+.45*r();sc.set(1,s,1);m4.compose(ps,qn,sc);grassM.setMatrixAt(i,m4);const q=.86+.22*k+.24*r(),y2=r()*.16;col.setRGB(q*(1+y2+.12*k),q,q*(.9-y2));grassM.setColorAt(i,col)}
 grassM.receiveShadow=true;grassM.castShadow=false;grassM.frustumCulled=false;scene.add(grassM);
}
/* בית וגדר שמסתירים את הגינה מהמצלמה נחתכים לגובה נמוך */
function cutaway(force){
 if(!B)return;const sa=Math.sin(V.az*D2R),ca=Math.cos(V.az*D2R),te=Math.tan(V.el*D2R);let ch=false;
 const probes=[];for(let i=0;i<7;i++)for(let j=0;j<7;j++){const x=mix(B.x0,B.x1,(i+.5)/7),y=mix(B.y0,B.y1,(j+.5)/7);if(inPoly(x,y,G.pts)||P.items.some(o=>/^(tiles|paving|deck)/.test(o.t)&&inRect(x,y,o)))probes.push([x,y])}
 items.forEach(rec=>rec.parts.forEach(pt=>{if(!pt.low)return;const it=rec.it,q=pt.q;let cut;
  if(it.t==="house"){let k=0;probes.forEach(([x,y])=>{for(let d=.3;d<2.85/te;d+=.35)if(inRect(x+sa*d,y+ca*d,it)){k++;break}});cut=k>probes.length*(pt.cut?.03:.06)}
  else{const nx=-Math.sin(q.r*D2R),ny=Math.cos(q.r*D2R);let s=0;probes.forEach(([x,y])=>s+=Math.sign((x-q.x)*nx+(y-q.y)*ny));let ox=nx,oy=ny;if(s>0){ox=-nx;oy=-ny}/* כלפי חוץ */cut=ox*sa+oy*ca>.12}
  if(cut!==pt.cut||force){pt.cut=cut;pt.full.visible=!cut;pt.low.visible=cut;if(pt.disc)pt.disc.visible=!cut;ch=true}}));
 if(ch)refreshNight();return ch;
}
function refreshNight(){
 if(!scene)return;const N=V.night;U.uNight.value=N?1:0;
 while(glowG.children.length){const c=glowG.children.pop();c.material.dispose()}
 const S=(m,k,v)=>{if(L.MAT[m])L.MAT[m][k]=v};S("lit","emissiveIntensity",N?1.05:.1);S("poolin","emissiveIntensity",N?.5:.03);S("poolup","emissiveIntensity",N?.42:.03);
 if(L.MAT.lamp)L.MAT.lamp.color.setScalar(N?2.6:.95);
 const ls=[];
 if(N&&items.size)items.forEach(rec=>rec.parts.forEach(pt=>{if(pt.cut)return;pt.g.updateMatrixWorld();const o=pt.full;(o.userData.lights||[]).forEach(l=>ls.push({...l,w:new THREE.Vector3(...l.p).applyMatrix4(pt.g.matrixWorld)}));
  (o.userData.glows||[]).forEach(g=>{const m=new THREE.SpriteMaterial({map:glowTex(),color:new THREE.Color(...hex(g.col)).multiplyScalar(g.a*.85),transparent:true,blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,depthWrite:false}),s=new THREE.Sprite(m);s.position.set(...g.p).applyMatrix4(pt.g.matrixWorld);s.userData.o=s.position.clone();s.userData.k=g.size*.75;s.scale.setScalar(g.size*1.5);s.renderOrder=9;glowG.add(s)})}));
 ls.sort((a,b)=>b.pri-a.pri);
 /* מפזרים את האורות החזקים כך שיכסו את כל הגינה */
 const pick=[];while(pick.length<lightsPool.length&&ls.length){let bi=0,bs=-1;ls.forEach((l,i)=>{const d=pick.length?Math.min(...pick.map(p=>p.w.distanceTo(l.w))):3,s=l.pri+Math.min(d,4)*.9;if(s>bs){bs=s;bi=i}});pick.push(ls.splice(bi,1)[0])}
 lightsPool.forEach((p,i)=>{const l=pick[i];if(l){p.visible=true;p.position.copy(l.w);p.color.setRGB(...hex(l.col));p.intensity=l.I*1.5;p.distance=l.dist*1.7}else{p.intensity=0;p.visible=false}});
}

/* ---------- אור ומצלמה ---------- */
function lighting(mode,i,n){
 const N=V.night,cx=B?B.cx:0,cy=B?B.cy:0,rad=(B?B.rad:8)+3.5;
 /* השמש מגיעה תמיד מהצד ומעט מאחורי הצופה, כדי שהצללים ייפלו פנימה */
 const a=(V.sun!=null?V.sun:-38)*D2R,e=(N?52:47)*D2R,s=new THREE.Vector3(Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e));U.uSun.value.copy(s);
 const day={sun:[1,.93,.82],si:3.0,sky:[.86,.93,1],hi:1.9,gr:[.62,.60,.50]},ni={sun:[.55,.68,1],si:.34,sky:[.36,.50,.85],hi:.27,gr:[.16,.18,.2]},c=N?ni:day;
 U.uSky.value.setRGB(...(N?[.015,.03,.055]:[.16,.33,.60]));U.uHor.value.setRGB(...(N?[.045,.07,.095]:[.74,.82,.85]));U.uSunC.value.setRGB(...c.sun).multiplyScalar(N?.1:1);
 if(envDay)scene.environment=N?envNight:envDay;
 if(scene.fog){scene.fog.color.setRGB(...(N?[.045,.07,.095]:[.74,.82,.85]));
  const dist=cam?cam.position.distanceTo(new THREE.Vector3(cx,0,cy)):30;
  scene.fog.near=dist+rad*1.6;scene.fog.far=dist+78}
 if(contactMat)contactMat.opacity=N?.20:.30;
 sunL.color.setRGB(...c.sun);skyL.color.setRGB(...c.sky);hemi.color.setRGB(...c.sky);hemi.groundColor.setRGB(...c.gr);
 const put=(l,d)=>{l.target.position.set(cx,0,cy);l.position.copy(d).multiplyScalar(rad*2.2).add(l.target.position);const k=l.shadow.camera;if(k.right!==rad){k.left=k.bottom=-rad;k.right=k.top=rad;k.near=.5;k.far=rad*4.6;k.updateProjectionMatrix()}};
 if(mode==="rt"){sunL.intensity=c.si;put(sunL,s);skyL.intensity=0;skyL.visible=false;hemi.intensity=c.hi*.62}
 else{skyL.visible=true;const h=(k,b)=>{let f=1,r=0;while(k>0){f/=b;r+=f*(k%b);k=Math.floor(k/b)}return r};
  const u=h(i+1,2),v=h(i+1,3),t=TAU*h(i+1,5),q=.085*Math.sqrt(h(i+1,7)),h1=new THREE.Vector3(0,1,0).cross(s).normalize(),h2=new THREE.Vector3().crossVectors(s,h1);
  put(sunL,s.clone().addScaledVector(h1,Math.cos(t)*q).addScaledVector(h2,Math.sin(t)*q).normalize());sunL.intensity=c.si;
  const z=.06+.94*u,rr=Math.sqrt(1-z*z);put(skyL,new THREE.Vector3(Math.cos(TAU*v)*rr,z,Math.sin(TAU*v)*rr));skyL.intensity=c.hi*2*.74;hemi.intensity=c.hi*.15}
}
function camPos(az,el){return [Math.sin(az*D2R)*Math.cos(el*D2R),Math.sin(el*D2R),Math.cos(az*D2R)*Math.cos(el*D2R)]}
/* מסגרת יציבה: המצלמה מסתובבת סביב מרכז קבוע, כך שסיבוב לא מגדיל, לא מקטין ולא מזיז את הגינה.
   V.pan הוא היסט במטרים על הקרקע ממרכז הגינה, ולכן גם מקרוב מסתובבים סביב מה שמסתכלים עליו */
let fit=null;
function fitBox(){
 const src=G.pts.length>2?G.pts:B.pts,key=[W,H,V.pad,V.labels,src.length,...src.flat(),...B.houses.flatMap(o=>[o.x,o.y,o.w,o.h])].join();if(fit&&fit.key===key)return fit;
 const xs=src.map(a=>a[0]),ys=src.map(a=>a[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2,k=V.labels?.7:.1,pts=[];
 src.forEach(a=>{const x=a[0]-cx,y=a[1]-cy,l=Math.hypot(x,y)||1;pts.push([x+x/l*k,-.6,y+y/l*k],[x,1.5,y])});
 B.houses.forEach(o=>pts.push([clamp(cx,o.x-o.w/2,o.x+o.w/2)-cx,2.3,clamp(cy,o.y-o.h/2,o.y+o.h/2)-cy]));
 const tv=Math.tan(cam.fov*D2R/2),th=tv*W/H;fit={key,cx,cy,src,r:Math.max(...src.map(a=>Math.hypot(a[0]-cx,a[1]-cy))),all:0};
 fit.at=(az,el)=>{const d=camPos(az,el),q=Math.hypot(d[0],d[2])||1e-6,r=[d[2]/q,0,-d[0]/q],u=[-d[0]*d[1]/q,q,-d[2]*d[1]/q];let D=0;pts.forEach(p=>{const z=p[0]*d[0]+p[1]*d[1]+p[2]*d[2];D=Math.max(D,Math.abs(p[0]*r[0]+p[2]*r[2])/(th*.96)+z,Math.abs(p[0]*u[0]+p[1]*u[1]+p[2]*u[2])/(tv*(V.pad||.9))+z)});return D};
 for(const el of [24,40,56])for(let i=0;i<24;i++)fit.all=Math.max(fit.all,fit.at(i*15,el));
 return fit;
}
/* היסט מותר: רק נקודות שבתוך הגינה, וככל שרחוקים יותר, קרוב יותר למרכז */
function clampPan(){
 const F=fitBox(),z=V.zoom=clamp(V.zoom,1,4.5);let x=V.pan[0]+F.cx,y=V.pan[1]+F.cy;const P0=F.src;
 let ins=false,best=1e9,bx=x,by=y;for(let i=0,j=P0.length-1;i<P0.length;j=i++){const a=P0[i],b=P0[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])ins=!ins;
  const ex=b[0]-a[0],ey=b[1]-a[1],t=clamp(((x-a[0])*ex+(y-a[1])*ey)/((ex*ex+ey*ey)||1),0,1),qx=a[0]+ex*t,qy=a[1]+ey*t,d=Math.hypot(x-qx,y-qy);if(d<best){best=d;bx=qx;by=qy}}
 if(!ins){x=bx;y=by}x-=F.cx;y-=F.cy;const m=F.r*(1-1/z),l=Math.hypot(x,y),k=l>m?m/l:1;V.pan=[x*k||0,y*k||0];
}
function frameDist(){const F=fitBox();/* הגינה קטנה רק מעט בזמן סיבוב, ובלי קפיצות */return clamp(F.at(V.az,V.el),F.all/1.2,F.all)/V.zoom}
function frameCam(j){
 if(!B||!W)return;clampPan();const F=fitBox(),d=camPos(V.az,V.el),tv=Math.tan(cam.fov*D2R/2),dist=frameDist(),o=new THREE.Vector3(F.cx+V.pan[0],0,F.cy+V.pan[1]);
 if(V.shift){const q=Math.hypot(d[0],d[2])||1e-6;o.addScaledVector(new THREE.Vector3(-d[0]*d[1]/q,q,-d[2]*d[1]/q),V.shift*dist*tv*2)}
 cam.position.copy(o).addScaledVector(new THREE.Vector3(...d),dist);cam.up.set(0,1,0);cam.lookAt(o);cam.aspect=W/H;cam.near=Math.max(.3,dist-30);cam.far=dist+60;
 if(j)cam.setViewOffset(W,H,j[0],j[1],W,H);else cam.clearViewOffset();cam.updateProjectionMatrix();cam.updateMatrixWorld();
}

/* ---------- ציור ---------- */
function present(f){const m=quad.userData.fin;m.uniforms.a.value=rtA.texture;m.uniforms.s.value=rtSum.texture;m.uniforms.n.value=Math.max(1,nAcc);m.uniforms.f.value=f;m.uniforms.e.value=V.night?1.3:.95;m.uniforms.sat.value=V.night?1.0:.93;quad.material=m;R.setRenderTarget(null);R.render(qs,qc)}
function drawBase(){U.uTime.value=now()/1000;frameCam();if(glowG.children.length){const d=new THREE.Vector3(...camPos(V.az,V.el));glowG.children.forEach(s=>s.position.copy(s.userData.o).addScaledVector(d,s.userData.k))}lighting("rt");R.setRenderTarget(rtA);R.clear();R.render(scene,cam);present(0);nAcc=0;layout()}
function sample(){U.uTime.value=now()/1000;
 const h=(k,b)=>{let f=1,r=0;while(k>0){f/=b;r+=f*(k%b);k=Math.floor(k/b)}return r};frameCam([h(nAcc+1,2)-.5,h(nAcc+1,3)-.5].map(v=>v/DPR*1.2));lighting("acc",nAcc,NS);
 R.setRenderTarget(rtS);R.clear();R.render(scene,cam);
 R.setRenderTarget(rtSum);const ac=R.autoClear;if(!nAcc)R.clear();R.autoClear=false;quad.userData.add.uniforms.t.value=rtS.texture;quad.material=quad.userData.add;R.render(qs,qc);R.autoClear=ac;nAcc++;
}
let need=false;
function dirty(){need=true;nAcc=0;lastTouch=now();kick()}
const now=()=>typeof performance!=="undefined"?performance.now():Date.now();
function kick(){if(!raf&&host&&typeof requestAnimationFrame!=="undefined")raf=requestAnimationFrame(tick)}
let spd=1;
function tick(){
 raf=0;if(!host||!host.isConnected||!P||!W)return;
 if(anim){anim();need=true}
 if(need){need=false;cutaway();drawBase();kick();return}
 if(interacting||now()-lastTouch<140){kick();return}
 if(nAcc<NS){const t=now();for(let i=0;i<spd&&nAcc<NS;i++)sample();if(nAcc>=6)present(clamp((nAcc-4)/14,0,1));const d=now()-t;if(d<6&&spd<3)spd++;else if(d>24&&spd>1)spd--;kick()}
}
let anim=null;
/* מעבר חלק לזווית חדשה */
function glide(to,ms=650){const from={az:V.az,el:V.el,zoom:V.zoom,pan:V.pan.slice()},t0=now();let da=((to.az??V.az)-V.az)%360;if(da>180)da-=360;if(da<-180)da+=360;anim=()=>{const t=clamp((now()-t0)/ms,0,1),k=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;V.az=from.az+da*k;V.el=mix(from.el,to.el??from.el,k);V.zoom=mix(from.zoom,to.zoom??from.zoom,k);if(to.pan)V.pan=from.pan.map((v,i)=>mix(v,to.pan[i],k));if(t>=1)anim=null;lastTouch=now();nAcc=0};kick()}

/* ---------- תגיות מידה ---------- */
function proj(x,y,z){const v=new THREE.Vector3(x,y,z).project(cam);return [(v.x+1)/2*W,(1-v.y)/2*H]}
function dims(){
 if(!G||G.pts.length<3||!V.labels)return [];const pts=G.pts,n=pts.length,out=[],sa=Math.sin(V.az*D2R),ca=Math.cos(V.az*D2R);let A=0;pts.forEach((a,i)=>{const b=pts[(i+1)%n];A+=a[0]*b[1]-b[0]*a[1]});const sg=A>0?1:-1;
 pts.forEach((a,i)=>{const b=pts[(i+1)%n],Le=G.sides[i];if(!Le||Le<(V.minSide||1.2))return;const nx=sg*(b[1]-a[1])/Le,ny=-sg*(b[0]-a[0])/Le;if(nx*sa+ny*ca<.08)return;const mx=(a[0]+b[0])/2+nx*.6,my=(a[1]+b[1])/2+ny*.6;if(B.houses.some(o=>inRect(mx,my,o,.1))||P.items.some(o=>/^(tiles|paving|deck)/.test(o.t)&&inRect(mx,my,o)))return;
  const o=.42,p=proj(a[0]+nx*o,-.1,a[1]+ny*o),q=proj(b[0]+nx*o,-.1,b[1]+ny*o),t=proj((a[0]+b[0])/2+nx*(o+.62),-.1,(a[1]+b[1])/2+ny*(o+.62));out.push({p,q,t,L:Le,i,n:[t[0]-(p[0]+q[0])/2,t[1]-(p[1]+q[1])/2]})});
 return out;
}
function layout(){
 if(!labelBox)return;const D=dims();const c=V.night?"#c9d6d2":"#2b4a40";
 let s=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;const used=[];let t="";
 D.forEach(d=>{const l=Math.hypot(d.q[0]-d.p[0],d.q[1]-d.p[1])||1,ux=-(d.q[1]-d.p[1])/l*4,uy=(d.q[0]-d.p[0])/l*4,ln=(a,b)=>`<line x1="${q2(a[0])}" y1="${q2(a[1])}" x2="${q2(b[0])}" y2="${q2(b[1])}" stroke="${c}" stroke-width="1.1"/>`;s+=ln(d.p,d.q)+ln([d.p[0]-ux,d.p[1]-uy],[d.p[0]+ux,d.p[1]+uy])+ln([d.q[0]-ux,d.q[1]-uy],[d.q[0]+ux,d.q[1]+uy]);
  if(l<34)return;const nl=Math.hypot(d.n[0],d.n[1])||1,x=(d.p[0]+d.q[0])/2+d.n[0]/nl*20,y=(d.p[1]+d.q[1])/2+d.n[1]/nl*13;if(used.some(u=>Math.abs(u[0]-x)<54&&Math.abs(u[1]-y)<18))return;used.push([x,y]);t+=`<span style="left:${q2(clamp(x,30,W-30))}px;top:${q2(clamp(y,10,H-10))}px">${helpers.side?helpers.side(d):q2(d.L)}</span>`});
 labelBox.innerHTML=s+"</svg>"+t+(helpers.overlay?helpers.overlay(proj):"");labelBox.classList.toggle("night",V.night);
}

/* ---------- מגע ---------- */
const ray=()=>new THREE.Raycaster();
function pick(x,y){const v=new THREE.Vector2(x/W*2-1,1-y/H*2),r=ray();r.setFromCamera(v,cam);
 const h=r.intersectObjects(root.children,true).find(o=>{let p=o.object;while(p){if(p.visible===false)return false;p=p.parent}return true});let id=null;
 if(h){let p=h.object;while(p&&!p.userData.id&&!p.userData.ground)p=p.parent;if(p&&p.userData.id)id=p.userData.id}
 /* נגיעה בקרקע או בריצוף: מחפשים פריט שמונח שם, למשל בריכה שקועה */
 const rec=id&&items.get(id);if(!id||(rec&&/^(tiles|paving|deck)/.test(rec.it.t))){const g=ground(x,y);if(g){const c=P.items.filter(i=>items.has(i.id)&&!i.sides&&!["house","wall"].includes(i.t)&&!COVER.has(i.t)||/^pool[CF]$/.test(i.t)).filter(i=>inRect(g[0],g[1],i,.08)&&!/^per/.test(i.t)).sort((a,b)=>a.w*a.h-b.w*b.h)[0];if(c)id=c.id}}
 return id}
function ground(x,y){const v=new THREE.Vector2(x/W*2-1,1-y/H*2),r=ray();r.setFromCamera(v,cam);const d=r.ray.direction,o=r.ray.origin;if(d.y>-1e-3)return null;const t=-o.y/d.y;return [o.x+d.x*t,o.z+d.z*t]}
function moveItem(id,x,y,r){const rec=items.get(id);if(!rec)return;const g=rec.parts[0].g;g.position.x=x;g.position.z=y;if(r!=null)g.rotation.y=-r*D2R;if(/^pool[CF]$/.test(rec.it.t)){const k=P.items.filter(i=>i.t==="poolC"||i.t==="poolF").findIndex(i=>i.id===id);if(k>=0&&k<POOLN){const v=U.uPools.value[k];v.x=x;v.y=y;const a=(r??rec.it.r??0)*D2R;U.uPoolR.value[k].set(Math.cos(a),Math.sin(a))}}dirty()}
const EL0=22,EL1=75;
function bind(el){
 /* אצבע אחת לצדדים מסובבת, למעלה ולמטה משנה גובה מבט. שתי אצבעות: מחליטים פעם אחת מה הכוונה, קירוב, סיבוב או הזזה, ולא מערבבים */
 const T=new Map();let st=null;const xy=e=>{const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]};
 const two=()=>{const [a,b]=[...T.values()];return {d:Math.hypot(a[0]-b[0],a[1]-b[1]),a:Math.atan2(b[1]-a[1],b[0]-a[0])/D2R,c:[(a[0]+b[0])/2,(a[1]+b[1])/2]}};
 const start2=k=>{st={...two(),k,z:V.zoom,az:V.az,pan:V.pan.slice()}};
 el.addEventListener("pointerdown",e=>{if(e.button>0)return;T.set(e.pointerId,xy(e));try{el.setPointerCapture(e.pointerId)}catch(_){}
  if(T.size===1){const p=xy(e);st={k:"wait",p,az:V.az,el:V.el,t:now(),drag:null};const id=helpers.dragId&&helpers.dragId();if(id){const h=pick(p[0],p[1]),g=ground(...p),rec=items.get(id);if(rec&&g&&(h===id||inRect(g[0],g[1],rec.it,.25))){st.k="drag";st.drag={id,ox:g[0]-rec.parts[0].g.position.x,oy:g[1]-rec.parts[0].g.position.z}}}}
  else if(T.size===2){if(st&&st.k==="drag"&&helpers.dragEnd&&st.on){const id=st.drag.id;st=null;helpers.dragEnd(id)}anim=null;start2("two")}else st=null});
 el.addEventListener("pointermove",e=>{if(!T.has(e.pointerId)||!st)return;T.set(e.pointerId,xy(e));const p=xy(e);
  if(st.k==="wait"){const dx=Math.abs(p[0]-st.p[0]),dy=Math.abs(p[1]-st.p[1]);if(Math.hypot(dx,dy)<7)return;
   st.k=dy>dx*1.4?"tilt":"turn";st.p=p;interacting=true;anim=null}
  if(st.k==="turn"){V.az=st.az-(p[0]-st.p[0])*.42;dirty()}
  else if(st.k==="tilt"){V.el=clamp(st.el+(p[1]-st.p[1])*.16,EL0,EL1);dirty()}
  else if(st.k==="drag"){if(!st.on&&Math.hypot(p[0]-(st.sx??(st.sx=p[0])),p[1]-(st.sy??(st.sy=p[1])))<4)return;st.on=true;interacting=true;const g=ground(...p);if(!g)return;const q=helpers.dragTo(st.drag.id,g[0]-st.drag.ox,g[1]-st.drag.oy);if(q)moveItem(st.drag.id,q[0],q[1])}
  else if(T.size===2){const n=two(),mv=[n.c[0]-st.c[0],n.c[1]-st.c[1]];let tw=n.a-st.a;tw-=360*Math.round(tw/360);
   if(st.k==="two"){const gap=Math.abs(n.d-st.d),arc=Math.abs(tw)*D2R*Math.max(st.d,60)/2,sl=Math.hypot(...mv);
    if(Math.max(gap/28,arc/16,sl/20)<1)return;
    start2(gap/28>=Math.max(arc/16,sl/20)?"zoom":arc/16>=sl/20?"twist":V.zoom>1.05?"pan":Math.abs(mv[0])>=Math.abs(mv[1])?"turn2":"none");interacting=true;return}
   if(st.k==="zoom"){V.zoom=clamp(st.z*n.d/Math.max(20,st.d),1,4.5);dirty()}
   else if(st.k==="twist"){V.az=st.az+tw;dirty()}
   else if(st.k==="turn2"){V.az=st.az-mv[0]*.42;dirty()}
   else if(st.k==="pan"){const m=frameDist()*Math.tan(cam.fov*D2R/2)*2/H,x=-mv[0]*m,y=-mv[1]*m/Math.sin(V.el*D2R),c=Math.cos(V.az*D2R),s=Math.sin(V.az*D2R);V.pan=[st.pan[0]+x*c+y*s,st.pan[1]-x*s+y*c];dirty()}}});
 const end=e=>{if(!T.delete(e.pointerId))return;if(st&&e.type==="pointerup"&&st.k==="wait"&&now()-st.t<450&&helpers.tap)helpers.tap(pick(st.p[0],st.p[1]),st.p);if(st&&st.k==="drag"&&st.on&&helpers.dragEnd)helpers.dragEnd(st.drag.id);if(st&&/^(turn|tilt|twist)/.test(st.k)&&helpers.turned)helpers.turned(V);st=null;if(!T.size){interacting=false;lastTouch=now();kick()}};
 ["pointerup","pointercancel","lostpointercapture"].forEach(n=>el.addEventListener(n,end));
 el.addEventListener("wheel",e=>{e.preventDefault();V.zoom=clamp(V.zoom*Math.exp(-e.deltaY*.0012),1,4.5);dirty()},{passive:false});
 el.addEventListener("dblclick",()=>glide({zoom:1,pan:[0,0]},400));
}
let bound=false,ro=null;
function mount(el){host=el;if(!labelBox){labelBox=document.createElement("div");labelBox.className="g3l"}el.appendChild(canvas);el.appendChild(labelBox);if(!bound){bound=true;bind(canvas)}if(ro)ro.disconnect();if(typeof ResizeObserver!=="undefined"){ro=new ResizeObserver(resize);ro.observe(el)}resize();return api}
function resize(w,h,d){if(typeof w!=="number"){if(!host)return;w=host.clientWidth;h=host.clientHeight;d=Math.min(window.devicePixelRatio||1,Math.sqrt(1.9e6/Math.max(1,w*h)),2.6);d=Math.max(1,d)}if(!w||!h)return;if(w===W&&h===H&&d===DPR)return;W=w;H=h;DPR=d;R.setPixelRatio(1);R.setSize(Math.round(W*DPR),Math.round(H*DPR),false);canvas.style.width="100%";canvas.style.height="100%";sizeRT();dirty()}
function view(o){const n=V.night,z=V.az;let ch=false;for(const k in o)if(k!=="glide"&&JSON.stringify(V[k])!==JSON.stringify(o[k])){V[k]=o[k];ch=true}if(!ch)return;if(n!==V.night)refreshNight();if(z!==V.az&&B)cutaway();dirty()}
/* תמונה מלאה: כל הדגימות בבת אחת */
function renderFull(n){NS=n||NS;drawBase();const k=NS||0;for(let i=0;i<k;i++)sample();if(k)present(1);layout()}
function snapshot(){renderFull();const c=document.createElement("canvas");c.width=canvas.width;c.height=canvas.height;const x=c.getContext("2d"),g=x.createLinearGradient(0,0,0,c.height);const bg=V.night?["#16222b","#0d161c"]:["#b9d2e2","#dfe9e4"];g.addColorStop(0,bg[0]);g.addColorStop(1,bg[1]);x.fillStyle=g;x.fillRect(0,0,c.width,c.height);x.drawImage(canvas,0,0);
 x.scale(DPR,DPR);x.strokeStyle=x.fillStyle=V.night?"#c9d6d2":"#2b4a40";x.lineWidth=1.1;x.font="700 12px Heebo,Arial,sans-serif";x.textAlign="center";x.textBaseline="middle";x.direction="rtl";dims().forEach(d=>{x.beginPath();x.moveTo(...d.p);x.lineTo(...d.q);x.stroke();const nl=Math.hypot(...d.n)||1;if(Math.hypot(d.q[0]-d.p[0],d.q[1]-d.p[1])>34)x.fillText(helpers.side?helpers.side(d):q2(d.L),(d.p[0]+d.q[0])/2+d.n[0]/nl*20,(d.p[1]+d.q[1])/2+d.n[1]/nl*13)});
 return c}
const api=Object.assign(window.G3D,{supported,ready,init,mount,setProject,view,glide,V,whole:()=>glide({zoom:1,pan:[0,0]},450),resize,renderFull,snapshot,dims,proj,pick,ground,moveItem,dirty,layout,stats:()=>({tri:R.info.render.triangles,calls:R.info.render.calls,n:nAcc,grass:grassM?grassM.count:0,NS,W,H,DPR,webgl2:R.capabilities.isWebGL2,ft:FT}),failed:()=>failed,bounds:()=>B});
})();
