import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const canvas=document.getElementById('gl');
const glOK=(()=>{try{return !!document.createElement('canvas').getContext('webgl2')}catch(e){return false}})();
if(!glOK){canvas.remove();throw new Error('WebGL2 non disponibile: il sito resta navigabile senza 3D');}
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<760?1.5:2));
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.05;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(35,1,.1,100); camera.position.set(0,0,10);
const pmrem=new THREE.PMREMGenerator(renderer);
scene.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture; // without an env map chrome looks black
scene.environmentIntensity=.9;

const PAL={ice:0xcfefff,rb:0xffffff,white:0xffffff,blue:0x3d63ff,red:0xff2b2b,cyan:0x50dcff};
const TINT={ice:0xffffff,rb:0xffffff,white:0xc4cad8,blue:0x9fb4ff,red:0xffa0a0,cyan:0xb8f1ff};
const key=new THREE.DirectionalLight(0xffffff,3); key.position.set(4,6,8); scene.add(key);
const rim=new THREE.PointLight(0xffffff,60,30); rim.position.set(-5,-2,5); scene.add(rim);
const fill=new THREE.PointLight(0xffffff,40,30); fill.position.set(5,-4,3); scene.add(fill);
// Red & Blue: one red light from the left, one blue from the right
const redL=new THREE.PointLight(0xff1a1a,0,30); redL.position.set(-4,1.2,3); scene.add(redL);
const blueL=new THREE.PointLight(0x1a4bff,0,30); blueL.position.set(4,-1.2,3); scene.add(blueL);
const chrome=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:1,roughness:.05,clearcoat:1,clearcoatRoughness:.02});


/* cuban link, modelled: oval path, flat diamond-cut section, pressed twist (like a real curb/cuban chain) */
function makeCubanLink(){
  const NP=160, NS=28, a=.36, b=.55, w=.2, t=.085, pw=5.5;
  const pos=[], nor=[], uv=[], idx=[];
  const sgn=(v,e)=>Math.sign(v)*Math.pow(Math.abs(v),e);
  const path=u=>{const c=Math.cos(u),s2=Math.sin(u);return new THREE.Vector3(a*sgn(c,.55),b*sgn(s2,.55),0)};
  // arc-length uv (the superellipse parameter runs fast on the flats: stones would stretch into stripes)
  const cumU=[0]; for(let i=1;i<=NP;i++)cumU.push(cumU[i-1]+path(i/NP*Math.PI*2).distanceTo(path((i-1)/NP*Math.PI*2)));
  const sec=v=>[sgn(Math.cos(v),2/pw)*w,sgn(Math.sin(v),2/pw)*t];
  const cumV=[0]; for(let j=1;j<=NS;j++){const A=sec(j/NS*Math.PI*2),B=sec((j-1)/NS*Math.PI*2);cumV.push(cumV[j-1]+Math.hypot(A[0]-B[0],A[1]-B[1]))}
  for(let i=0;i<=NP;i++){
    const u=i/NP*Math.PI*2, P0=path(u), P1=path(u+.001), Tg=P1.sub(P0).normalize();
    const Nn=new THREE.Vector3(Tg.y,-Tg.x,0); // outward in-plane normal
    const Bz=new THREE.Vector3(0,0,1);
    const tw=.32*Math.sin(u*2); // pressed twist: opposite sides tilt opposite ways
    const cn=Math.cos(tw), sn=Math.sin(tw);
    const N2=Nn.clone().multiplyScalar(cn).addScaledVector(Bz,sn), B2=Bz.clone().multiplyScalar(cn).addScaledVector(Nn,-sn);
    for(let j=0;j<=NS;j++){
      const v=j/NS*Math.PI*2, cx=sgn(Math.cos(v),2/pw)*w, cy=sgn(Math.sin(v),2/pw)*t;
      pos.push(P0.x+N2.x*cx+B2.x*cy, P0.y+N2.y*cx+B2.y*cy, P0.z+N2.z*cx+B2.z*cy);
      uv.push(cumU[i]/cumU[NP], cumV[j]/cumV[NS]);
    }
  }
  // top half of the section (facing out) = pavé, bottom half = polished back, like a real iced Miami cuban
  const back=[];
  for(let i=0;i<NP;i++)for(let j=0;j<NS;j++){const A=i*(NS+1)+j,B=A+NS+1;(j<NS/2?idx:back).push(A,B,A+1,B,B+1,A+1)}
  const nFront=idx.length; idx.push(...back);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx); g.computeVertexNormals();
  g.addGroup(0,nFront,0); g.addGroup(nFront,idx.length-nFront,1);
  return g;
}
const cubanLinkGeo=makeCubanLink();

/* chain: cuban links, instanced = one draw call */
const N=80;
const chain=new THREE.InstancedMesh(cubanLinkGeo,chrome,N);
chain.instanceMatrix.setUsage(THREE.DynamicDrawUsage); chain.frustumCulled=false; scene.add(chain);

/* spike star: faceted chrome spikes around a blue enamel gem */
const star=new THREE.Group(); scene.add(star);
const facet=new THREE.MeshStandardMaterial({color:0xffffff,metalness:1,roughness:.12,flatShading:true});
const enamel=new THREE.MeshPhysicalMaterial({color:0x1238ff,metalness:.3,roughness:.15,clearcoat:1,clearcoatRoughness:.04,flatShading:true});
/* spikes replaced by the photoreal Gemini star (extruded below, once addPlate exists) */



/* ---------- pavé diamonds: 2048px procedural brilliant-cut stones + view-dependent glints ---------- */
const MAXANI=renderer.capabilities.getMaxAnisotropy();
function makePave(){
  const Wt=2048,Ht=512,c=document.createElement('canvas');c.width=Wt;c.height=Ht;const g=c.getContext('2d');
  const bg=g.createLinearGradient(0,0,0,Ht);bg.addColorStop(0,'#9aa3b4');bg.addColorStop(.5,'#e6eaf2');bg.addColorStop(1,'#8d96a8');
  g.fillStyle=bg;g.fillRect(0,0,Wt,Ht);
  const r=15, dx=r*2.05, dy=r*1.78;
  for(let row=-1,y=0;y<Ht+r;row++,y=row*dy){
    for(let x=(row%2?dx/2:0)-dx;x<Wt+dx;x+=dx){
      // prong seat
      g.fillStyle='#5d6472';g.beginPath();g.arc(x,y,r*1.02,0,7);g.fill();
      // brilliant cut: 8 facets alternating light/dark + table
      const rot=(x*13+y*7)%6.28;
      for(let k=0;k<8;k++){const a0=rot+k*Math.PI/4,a1=a0+Math.PI/4;
        const l=180+((k*53+Math.round(x+y))%75);g.fillStyle=k%2?`rgb(${l-60},${l-50},${l-35})`:`rgb(${l},${l},${Math.min(255,l+20)})`;
        g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a0)*r*.92,y+Math.sin(a0)*r*.92);g.lineTo(x+Math.cos(a1)*r*.92,y+Math.sin(a1)*r*.92);g.closePath();g.fill()}
      const tg=g.createRadialGradient(x-r*.2,y-r*.25,1,x,y,r*.5);tg.addColorStop(0,'#ffffff');tg.addColorStop(1,'rgba(220,235,255,.25)');
      g.fillStyle=tg;g.beginPath();g.arc(x,y,r*.48,0,7);g.fill();
      // tiny prongs
      g.fillStyle='#f2f4f8';for(let k=0;k<4;k++){const a=k*Math.PI/2+.785;g.beginPath();g.arc(x+Math.cos(a)*r*1.0,y+Math.sin(a)*r*1.0,2.2,0,7);g.fill()}
    }
  }
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=MAXANI;
  return t;
}

/* height -> normal map (Sobel), so stones sit in their seats and catch light with real relief */
function heightToNormal(src,strength){
  const W=src.width,H=src.height,g=src.getContext('2d'),d=g.getImageData(0,0,W,H).data;
  const h=new Float32Array(W*H); for(let i=0;i<W*H;i++)h[i]=(d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11)/255*(d[i*4+3]/255);
  const o=document.createElement('canvas');o.width=W;o.height=H;const og=o.getContext('2d'),od=og.createImageData(W,H),q=od.data;
  const at=(x,y)=>h[Math.min(H-1,Math.max(0,y))*W+Math.min(W-1,Math.max(0,x))];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const dx=(at(x+1,y-1)+2*at(x+1,y)+at(x+1,y+1))-(at(x-1,y-1)+2*at(x-1,y)+at(x-1,y+1));
    const dy=(at(x-1,y+1)+2*at(x,y+1)+at(x+1,y+1))-(at(x-1,y-1)+2*at(x,y-1)+at(x+1,y-1));
    let nx=-dx*strength,ny=dy*strength,nz=1;const l=Math.hypot(nx,ny,nz);nx/=l;ny/=l;nz/=l;
    const i=(y*W+x)*4;q[i]=(nx*.5+.5)*255;q[i+1]=(ny*.5+.5)*255;q[i+2]=(nz*.5+.5)*255;q[i+3]=255;
  }
  og.putImageData(od,0,0);const t=new THREE.CanvasTexture(o);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=MAXANI;return t;
}
function makePaveHeight(){
  const Wt=2048,Ht=512,c=document.createElement('canvas');c.width=Wt;c.height=Ht;const g=c.getContext('2d');
  g.fillStyle='#5a5a5a';g.fillRect(0,0,Wt,Ht);                 // metal bed
  const r=15,dx=r*2.05,dy=r*1.78;
  for(let row=-1,y=0;y<Ht+r;row++,y=row*dy)for(let x=(row%2?dx/2:0)-dx;x<Wt+dx;x+=dx){
    g.fillStyle='#1a1a1a';g.beginPath();g.arc(x,y,r*1.05,0,7);g.fill();   // seat cut into the metal
    const cr=g.createRadialGradient(x,y,0,x,y,r*.95);cr.addColorStop(0,'#ffffff');cr.addColorStop(.45,'#d8d8d8');cr.addColorStop(1,'#3a3a3a');
    g.fillStyle=cr;g.beginPath();g.arc(x,y,r*.95,0,7);g.fill();             // crown of the stone
    for(let k=0;k<4;k++){const a=k*Math.PI/2+.785,px=x+Math.cos(a)*r*1.02,py=y+Math.sin(a)*r*1.02;
      const pr=g.createRadialGradient(px,py,0,px,py,3.4);pr.addColorStop(0,'#ffffff');pr.addColorStop(1,'#707070');
      g.fillStyle=pr;g.beginPath();g.arc(px,py,3.4,0,7);g.fill()}                // beaded prongs
  }
  return c;
}
const paveTex=makePave();
const paveNormal=heightToNormal(makePaveHeight(),3.2);
const glintUniforms={uTime:{value:0}};
// adds sparkling glints on bright (diamond) texels; cells = stones per uv unit
function addGlint(mat,cells,strength){
  mat.onBeforeCompile=sh=>{
    sh.uniforms.uTime=glintUniforms.uTime;
    sh.fragmentShader=sh.fragmentShader.replace('void main() {','uniform float uTime;\nfloat gh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\nvoid main() {')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      #ifdef USE_MAP
      { vec2 cell=floor(vMapUv*${cells.toFixed(1)}); float h=gh(cell);
        float lum=dot(texture2D(map,vMapUv).rgb,vec3(.33));
        float ph=h*40.0+dot(normalize(vViewPosition),vec3(9.0,7.0,5.0))*3.0+uTime*(1.5+h*2.0);
        float tw=pow(max(0.0,sin(ph)),60.0)*smoothstep(.55,.9,lum);
        totalEmissiveRadiance+=vec3(.9,.95,1.0)*tw*${strength.toFixed(2)}; }
      #endif`);
  };
  mat.needsUpdate=true;
}
const paveMat=new THREE.MeshPhysicalMaterial({map:paveTex,metalness:.85,roughness:.12,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.6});
paveTex.repeat.set(5,1.5); paveNormal.repeat.copy(paveTex.repeat);
/* iced Miami cuban: pavé stones on the links (with real relief), polished edges, glints */
function icedLinkMaterial(){
  const m=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:.9,roughness:.09,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.9});
  m.map=paveTex.clone(); m.map.repeat.set(.4,.43); m.map.needsUpdate=true;
  m.normalMap=paveNormal.clone(); m.normalMap.repeat.set(.4,.43); m.normalMap.needsUpdate=true; m.normalScale=new THREE.Vector2(1,1);
  m.emissive=new THREE.Color(0xffffff); m.emissiveMap=m.map; m.emissiveIntensity=.3;
  addGlint(m,26,3.4); return m;
}
const linkIced=icedLinkMaterial();
const linkBack=new THREE.MeshPhysicalMaterial({color:0xdfe4ec,metalness:1,roughness:.16,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:1.7});
chain.material=[linkIced,linkBack];   // the chain that runs through the whole site

paveMat.normalMap=paveNormal; paveMat.normalScale=new THREE.Vector2(1.1,1.1); paveMat.needsUpdate=true;
addGlint(paveMat,300,3.2);


/* brilliant-cut diamond: table, crown facets, girdle and pavilion, faceted shading */
function makeBrilliant(){
  const crown=new THREE.CylinderGeometry(.56,1,.34,8,1); crown.translate(0,.17+.06,0);
  const girdle=new THREE.CylinderGeometry(1,1,.06,16,1); girdle.translate(0,.03,0);
  const pav=new THREE.ConeGeometry(1,.86,8,1); pav.rotateX(Math.PI); pav.translate(0,-.43,0);
  const geos=[crown,girdle,pav].map(g=>g.toNonIndexed());
  const pos=[];geos.forEach(g=>pos.push(...g.attributes.position.array));
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
  g.rotateX(Math.PI/2); // table faces +z
  return g;
}
const brilliantGeo=makeBrilliant();
// mirror-like facets: each one reflects a different part of the studio, so stones flash bright/dark like real brilliants
const diamondMat=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:.92,roughness:.015,clearcoat:1,clearcoatRoughness:0,ior:2.42,specularIntensity:1,
  iridescence:.85,iridescenceIOR:2.3,iridescenceThicknessRange:[200,900],flatShading:true,envMapIntensity:4.2,emissive:0x8090a8,emissiveIntensity:.07});
const prongMat=new THREE.MeshPhysicalMaterial({color:0xe9edf4,metalness:1,roughness:.12,clearcoat:1,envMapIntensity:2});
const prongGeo=new THREE.SphereGeometry(1,8,6);
// set stones on a hex grid inside a 2D region (local coords), raised above the surface at zTop
function setStones(parent,inside,x0,x1,y0,y1,pitch,zTop){
  const pts=[]; const r=pitch*.4;
  for(let row=0,y=y1-r;y>y0+r;row++,y-=pitch*.866)
    for(let x=x0+r+(row%2?pitch/2:0);x<x1-r;x+=pitch)
      if(inside(x,y)&&inside(x+r*.9,y)&&inside(x-r*.9,y)&&inside(x,y+r*.9)&&inside(x,y-r*.9))pts.push([x,y]);
  const st=new THREE.InstancedMesh(brilliantGeo,diamondMat,pts.length), pr=new THREE.InstancedMesh(prongGeo,prongMat,pts.length*4);
  const M4=new THREE.Matrix4(),Qs=new THREE.Quaternion(),Sv=new THREE.Vector3(),Pv=new THREE.Vector3(),Zax=new THREE.Vector3(0,0,1);
  const hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)}, Eu=new THREE.Euler(), C=new THREE.Color();
  pts.forEach((q,i)=>{
    const j=.9+hash(i)*.18, tx=(hash(i+.3)-.5)*.2, ty=(hash(i+.7)-.5)*.2;      // size and tilt jitter: every stone catches the light differently
    Eu.set(tx,ty,hash(i+.1)*Math.PI); Qs.setFromEuler(Eu); Sv.set(r*j,r*j,r*j*.95); Pv.set(q[0],q[1],zTop+r*.02);
    M4.compose(Pv,Qs,Sv); st.setMatrixAt(i,M4);
    const h=hash(i+.5); C.setRGB(h<.08?1:.94+hash(i+.9)*.06, h<.08?.93:.96, h>.92?1:.97+hash(i+.2)*.03); st.setColorAt(i,C); // faint fire
    for(let k=0;k<4;k++){const a=k*Math.PI/2+.785; Pv.set(q[0]+Math.cos(a)*r*1.02,q[1]+Math.sin(a)*r*1.02,zTop+r*.12); Sv.setScalar(r*.2); M4.compose(Pv,Qs.identity(),Sv); pr.setMatrixAt(i*4+k,M4)}
  });
  st.instanceMatrix.needsUpdate=pr.instanceMatrix.needsUpdate=true; if(st.instanceColor)st.instanceColor.needsUpdate=true; parent.add(st,pr); return pts.length;
}

/* iced pendants hanging from the chain: photoreal Gemini renders, black keyed to transparent */
const pendants=new THREE.Group(); scene.add(pendants); pendants.visible=false;
const pNY=new THREE.Group(), pSSG=new THREE.Group(); pendants.add(pNY,pSSG);
function keyedTexture(url,onReady){
  const img=new Image(); img.onload=()=>{
    const c=document.createElement('canvas'); c.width=img.naturalWidth; c.height=img.naturalHeight;
    const g=c.getContext('2d'); g.drawImage(img,0,0);
    const d=g.getImageData(0,0,c.width,c.height), a=d.data;
    for(let i=0;i<a.length;i+=4){ const m=Math.max(a[i],a[i+1],a[i+2])/255; const t=Math.min(1,Math.max(0,(m-.06)/.14)); a[i+3]=Math.round(t*t*(3-2*t)*255); }
    g.putImageData(d,0,0);
    const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=8;
    onReady(tex,c.width/c.height);
  }; img.src=url;
}
// trace the jewel's silhouette from the keyed alpha (marching squares), simplify, extrude to real 3D
function traceLoops(alpha,W,H,th){
  const at=(x,y)=>(x<0||y<0||x>=W||y>=H)?0:(alpha[y*W+x]>th?1:0);
  // undirected graph of marching-squares edges, keyed by doubled integer coords
  const adj=new Map(), K=(x,y)=>(Math.round(x*2)+4)*100000+(Math.round(y*2)+4);
  const link=(p,q)=>{const a=K(p[0],p[1]),b=K(q[0],q[1]);if(a===b)return;
    if(!adj.has(a))adj.set(a,{pt:p,n:[]}); if(!adj.has(b))adj.set(b,{pt:q,n:[]});
    adj.get(a).n.push(b); adj.get(b).n.push(a);};
  for(let y=-1;y<H;y++)for(let x=-1;x<W;x++){
    const tl=at(x,y),tr=at(x+1,y),br=at(x+1,y+1),bl=at(x,y+1), c=tl*8+tr*4+br*2+bl;
    if(c===0||c===15)continue;
    const T=[x+.5,y],R=[x+1,y+.5],B=[x+.5,y+1],L=[x,y+.5];
    const E={1:[[L,B]],2:[[B,R]],3:[[L,R]],4:[[T,R]],5:[[L,T],[B,R]],6:[[T,B]],7:[[L,T]],8:[[T,L]],9:[[T,B]],10:[[T,R],[L,B]],11:[[T,R]],12:[[L,R]],13:[[B,R]],14:[[L,B]]}[c];
    E.forEach(([p,q])=>link(p,q));
  }
  const loops=[];
  for(const [k0,node0] of adj){
    if(!node0.n.length)continue;
    const loop=[node0.pt]; let prev=k0, cur=node0.n[0];
    const drop=(a,b)=>{const na=adj.get(a).n;na.splice(na.indexOf(b),1);const nb=adj.get(b).n;nb.splice(nb.indexOf(a),1)};
    drop(prev,cur);
    for(let i=0;i<200000&&cur!==k0;i++){
      const node=adj.get(cur); loop.push(node.pt);
      if(!node.n.length)break;
      const nxt=node.n[0]; drop(cur,nxt); prev=cur; cur=nxt;
    }
    if(loop.length>12)loops.push(loop);
  }
  return loops;
}
function rdp(pts,eps){
  if(pts.length<3)return pts;
  const [a,b]=[pts[0],pts[pts.length-1]];let md=0,mi=0;
  for(let i=1;i<pts.length-1;i++){const p=pts[i];const dx=b[0]-a[0],dy=b[1]-a[1];const d=Math.abs(dy*p[0]-dx*p[1]+b[0]*a[1]-b[1]*a[0])/(Math.hypot(dx,dy)||1);if(d>md){md=d;mi=i}}
  if(md>eps){const l=rdp(pts.slice(0,mi+1),eps),r=rdp(pts.slice(mi),eps);return l.slice(0,-1).concat(r)}
  return [a,b];
}
const area=l=>{let s=0;for(let i=0;i<l.length;i++){const p=l[i],q=l[(i+1)%l.length];s+=p[0]*q[1]-q[0]*p[1]}return s/2};
const inside=(pt,l)=>{let c=false;for(let i=0,j=l.length-1;i<l.length;j=i++){const a=l[i],b=l[j];if((a[1]>pt[1])!==(b[1]>pt[1])&&pt[0]<(b[0]-a[0])*(pt[1]-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
function addPlate(group,url,topMargin,opts){ opts=opts||{};
  const img=new Image(); img.onload=()=>{
    const UP=opts.up||1; const W0=img.naturalWidth*UP,H0=img.naturalHeight*UP;
    const c=document.createElement('canvas'); c.width=W0; c.height=H0; const g=c.getContext('2d'); g.imageSmoothingQuality='high';
    if(opts.rot){g.save();g.translate(W0/2,H0/2);g.rotate(opts.rot);g.drawImage(img,-W0/2,-H0/2,W0,H0);g.restore()} else g.drawImage(img,0,0,W0,H0);
    if(opts.erase){const e=opts.erase;g.fillStyle='#000';g.fillRect(e[0]*W0,e[2]*H0,(e[1]-e[0])*W0,(e[3]-e[2])*H0)}
    const d=g.getImageData(0,0,W0,H0), px=d.data;
    if(opts.key==='silver'){ // low saturation + bright enough = the metal/diamonds; jacket, skin, shadows drop out
      for(let i=0;i<px.length;i+=4){const mx=Math.max(px[i],px[i+1],px[i+2]),mn=Math.min(px[i],px[i+1],px[i+2]),sat=mx?(mx-mn)/mx:0,l=mx/255;
        const a=Math.min(1,Math.max(0,(.34-sat)/.12))*Math.min(1,Math.max(0,(l-.26)/.1));px[i+3]=Math.round(a*255)}
    } else
    for(let i=0;i<px.length;i+=4){const m=Math.max(px[i],px[i+1],px[i+2])/255;const t=Math.min(1,Math.max(0,(m-.06)/.14));px[i+3]=Math.round(t*t*(3-2*t)*255)}
    g.putImageData(d,0,0);
    const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=MAXANI;
    // low-res mask for the outline
    const S=(opts.res||320)/Math.max(W0,H0), W=Math.round(W0*S), H=Math.round(H0*S);
    const mc=document.createElement('canvas'); mc.width=W; mc.height=H; const mg=mc.getContext('2d'); mg.drawImage(c,0,0,W,H);
    const md=mg.getImageData(0,0,W,H).data, alpha=new Uint8Array(W*H);
    for(let i=0;i<W*H;i++)alpha[i]=md[i*4+3];
    // close tiny gaps between diamonds so the outline is solid
    const solid=new Uint8Array(W*H);
    { const DR=opts.dilate||1; // closing: dilate then erode, fills gaps between stones and dark speckles
      const tmp=new Uint8Array(W*H);
      for(let y=0;y<H;y++)for(let x=0;x<W;x++){let m=0;for(let oy=-DR;oy<=DR;oy++)for(let ox=-DR;ox<=DR;ox++){const xx=x+ox,yy=y+oy;if(xx>=0&&yy>=0&&xx<W&&yy<H)m=Math.max(m,alpha[yy*W+xx])}tmp[y*W+x]=m}
      const ER=Math.max(0,DR-1);
      for(let y=0;y<H;y++)for(let x=0;x<W;x++){let m=255;for(let oy=-ER;oy<=ER;oy++)for(let ox=-ER;ox<=ER;ox++){const xx=x+ox,yy=y+oy;const v=(xx<0||yy<0||xx>=W||yy>=H)?0:tmp[yy*W+xx];if(v<m)m=v}solid[y*W+x]=m} }
    let loops=traceLoops(solid,W,H,90).map(l=>{const h2=l.length>>1;return rdp(l.slice(0,h2+1),.7).slice(0,-1).concat(rdp(l.slice(h2).concat([l[0]]),.7).slice(0,-1))}).filter(l=>Math.abs(area(l))>(opts.minArea||30));
    if(opts.autoTop){ // attach point = top of the shape in the centre column
      let ty=0; outer: for(let y=0;y<H;y++)for(let x=Math.round(W*.47);x<=Math.round(W*.53);x++)if(solid[y*W+x]>128){ty=y;break outer}
      topMargin=ty/H; group.userData.rise=topMargin*2; }
    const h=2, sc=h/H, w=W*sc;
    const toV=p=>new THREE.Vector2(p[0]*sc-w/2, (H-p[1])*sc-h/2);
    const depthOf=l=>loops.filter(o=>o!==l&&Math.abs(area(o))>Math.abs(area(l))&&inside(l[0],o)).length;
    const shapes=[];
    loops.filter(l=>depthOf(l)%2===0).forEach(outer=>{
      const sh=new THREE.Shape(outer.map(toV));
      if(!opts.noHoles)loops.filter(l=>depthOf(l)===depthOf(outer)+1&&inside(l[0],outer)).forEach(hl=>sh.holes.push(new THREE.Path(hl.map(toV))));
      shapes.push(sh);
    });
    if(!shapes.length)return;
    const geo=new THREE.ExtrudeGeometry(shapes,{depth:.08,bevelEnabled:true,bevelThickness:.03,bevelSize:.018,bevelSegments:3,curveSegments:1});
    geo.translate(0,0,-.04);
    // photo on front and back, mapped by x/y
    const pos=geo.attributes.position, uv=geo.attributes.uv;
    for(let i=0;i<pos.count;i++){uv.setXY(i,(pos.getX(i)+w/2)/w,(pos.getY(i)+h/2)/h)}
    const sideGrp=geo.groups.find(gp=>gp.materialIndex===1);
    geo.groups.filter(gp=>gp.materialIndex===1).forEach(sg=>{for(let i=sg.start;i<sg.start+sg.count;i++){uv.setXY(i,(pos.getX(i)+pos.getY(i))*2.2,(pos.getZ(i)+.06)*6)}});
    uv.needsUpdate=true; geo.computeVertexNormals();
    if(opts.back){ // split the lids: first half = back (z<0), second half = front
      const old=geo.groups.slice(); geo.clearGroups();
      old.forEach(gp=>{ if(gp.materialIndex===0){const half=Math.floor(gp.count/6)*3; geo.addGroup(gp.start,half,2); geo.addGroup(gp.start+half,gp.count-half,0)} else geo.addGroup(gp.start,gp.count,gp.materialIndex) }); }
    geo.translate(0,-h/2+topMargin*h,0);
    const face=opts.face?opts.face(w,h):new THREE.MeshPhysicalMaterial({map:tex,emissiveMap:tex,emissive:0xffffff,emissiveIntensity:.26,metalness:.35,roughness:.25,clearcoat:.6,clearcoatRoughness:.05,transparent:true,alphaTest:.25});
    if(!opts.face){ face.envMap=darkEnv; face.envMapIntensity=1.2;
    face.normalMap=heightToNormal(c,2.4); face.normalScale=new THREE.Vector2(.9,-.9);
    addGlint(face,150,2.6); }
    const side=paveMat;
    group.add(new THREE.Mesh(geo,opts.back?[face,side,opts.back(c,W0,H0)]:[face,side]));
    if(opts.stones){ // real 3D diamonds on the front, only where the metal is (eroded silhouette)
      // mask of the kept shapes only (no stray crumbs)
      const km=document.createElement('canvas');km.width=W;km.height=H;const kg=km.getContext('2d');kg.fillStyle='#fff';
      shapes.forEach(sh=>{const pth=new Path2D();const pp=sh.getPoints();pp.forEach((v,i)=>{const X=(v.x+w/2)/sc,Y=H-(v.y+h/2)/sc;i?pth.lineTo(X,Y):pth.moveTo(X,Y)});pth.closePath();
        sh.holes.forEach(hp=>{hp.getPoints().forEach((v,i)=>{const X=(v.x+w/2)/sc,Y=H-(v.y+h/2)/sc;i?pth.lineTo(X,Y):pth.moveTo(X,Y)});pth.closePath()});kg.fill(pth,'evenodd')});
      const kd2=kg.getImageData(0,0,W,H).data;
      const inside=(x,y)=>{const px=Math.round((x+w/2)/sc),py=Math.round(H-(y+h/2)/sc);return px>=0&&py>=0&&px<W&&py<H&&solid[py*W+px]>140&&kd2[(py*W+px)*4+3]>128&&(!opts.stonesIf||opts.stonesIf(x,y,w,h))};
      const holder=new THREE.Group(); holder.position.y=-h/2+topMargin*h+h/2-h/2; // same offset as the mesh
      holder.position.y=(-h/2+topMargin*h); group.add(holder);
      // stones are placed in pre-translate coords, so undo the translate for the holder: y measured from shape centre
      holder.position.y=-h/2+topMargin*h;
      setStones(holder,inside,-w/2,w/2,-h/2,h/2,w/opts.stones,.07);
    }
    if(opts.after)opts.after(group,w,h);
  }; img.src=url;
}

function paveFace(w,h){
  const m=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:.85,roughness:.1,clearcoat:1,clearcoatRoughness:.02,envMap:darkEnv,envMapIntensity:1.9});
  const stones=78/66;
  m.map=paveTex.clone(); m.map.repeat.set(stones,stones*(h/w)*66/14); m.map.needsUpdate=true;
  m.normalMap=paveNormal.clone(); m.normalMap.repeat.copy(m.map.repeat); m.normalMap.needsUpdate=true;
  m.emissive=new THREE.Color(0xffffff); m.emissiveMap=m.map; m.emissiveIntensity=.12; m.color.set(0xb7bcc6);
  addGlint(m,66,2.0); return m;
}
// back of the M: polished rim, honeycomb-perforated field, flame-like silver ribs, all aligned to the real silhouette
function procBack(keyed,W0,H0){
  const S=320, sc=S/Math.max(W0,H0), W=Math.round(W0*sc), H=Math.round(H0*sc);
  const mc=document.createElement('canvas');mc.width=W;mc.height=H;const mg=mc.getContext('2d');mg.drawImage(keyed,0,0,W,H);
  const ad=mg.getImageData(0,0,W,H).data;
  // distance from the edge (chamfer)
  const INF=1e9,dist=new Float32Array(W*H);for(let i=0;i<W*H;i++)dist[i]=ad[i*4+3]>128?INF:0;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(!dist[i])continue;let d=dist[i];if(x>0)d=Math.min(d,dist[i-1]+1);if(y>0)d=Math.min(d,dist[i-W]+1);if(x>0&&y>0)d=Math.min(d,dist[i-W-1]+1.414);if(x<W-1&&y>0)d=Math.min(d,dist[i-W+1]+1.414);dist[i]=d}
  for(let y=H-1;y>=0;y--)for(let x=W-1;x>=0;x--){const i=y*W+x;if(!dist[i])continue;let d=dist[i];if(x<W-1)d=Math.min(d,dist[i+1]+1);if(y<H-1)d=Math.min(d,dist[i+W]+1);if(x<W-1&&y<H-1)d=Math.min(d,dist[i+W+1]+1.414);if(x>0&&y<H-1)d=Math.min(d,dist[i+W-1]+1.414);dist[i]=d}
  const rim=W*.022;
  // interior mask (inside the rim)
  const im=document.createElement('canvas');im.width=W;im.height=H;const ig=im.getContext('2d'),id=ig.createImageData(W,H);
  for(let i=0;i<W*H;i++){const v=dist[i]>rim?255:0;id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=255;id.data[i*4+3]=v}ig.putImageData(id,0,0);
  // full-res canvas
  const c=document.createElement('canvas');c.width=W0;c.height=H0;const g=c.getContext('2d');
  const bg=g.createLinearGradient(0,0,W0,H0);bg.addColorStop(0,'#e7eaf0');bg.addColorStop(.5,'#ffffff');bg.addColorStop(1,'#c3c8d2');
  g.fillStyle=bg;g.fillRect(0,0,W0,H0);
  // perforated field
  const f=document.createElement('canvas');f.width=W0;f.height=H0;const fg=f.getContext('2d');
  fg.fillStyle='#9a9ca3';fg.fillRect(0,0,W0,H0);
  const hr=W0/230,hx=hr*2.6,hy=hr*2.25;fg.fillStyle='#1f1915';
  for(let r=0,y=0;y<H0;r++,y=r*hy)for(let x=r%2?hx/2:0;x<W0;x+=hx){fg.beginPath();fg.arc(x,y,hr,0,7);fg.fill()}
  // silver ribs (flame/blade shapes) crossing each stroke diagonally
  fg.fillStyle='#e9ecf2';
  const n=110;
  for(let i=0;i<n;i++){
    const cx=((i*0.618)%1)*W0, cy=((i*0.382+i/n)%1)*H0, len=W0*(.09+((i*37)%10)/120), ang=(i%2?.75:-.75)+((i*13)%7-3)*.05, wid=W0*(.011+((i*7)%5)/500);
    fg.save();fg.translate(cx,cy);fg.rotate(ang);
    fg.beginPath();fg.moveTo(-len/2,0);fg.quadraticCurveTo(0,-wid*2.2,len/2,-wid*.2);fg.quadraticCurveTo(0,wid*1.2,-len/2,0);fg.fill();
    fg.restore();
  }
  fg.globalCompositeOperation='destination-in';fg.drawImage(im,0,0,W0,H0);
  g.drawImage(f,0,0);
  // inner bevel line along the rim
  g.globalCompositeOperation='source-over';
  // alpha = silhouette
  const out=g.getImageData(0,0,W0,H0),kd=keyed.getContext('2d').getImageData(0,0,W0,H0).data;
  for(let i=3;i<out.data.length;i+=4)out.data[i]=kd[i]>128?255:0;
  g.putImageData(out,0,0);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=MAXANI;
  const m=new THREE.MeshPhysicalMaterial({map:t,metalness:.6,roughness:.2,clearcoat:1,clearcoatRoughness:.04,transparent:true,alphaTest:.4,envMap:darkEnv,envMapIntensity:1.1,emissive:0xffffff,emissiveMap:t,emissiveIntensity:.42});
  m.normalMap=heightToNormal(c,3.2); m.normalScale=new THREE.Vector2(1,-1);
  return m;
}
// bar across the two inner tips at the top of the M: the hinge locks onto it (like the photo)
function mBar(group,w,h){
  const bar=new THREE.Mesh(new THREE.CylinderGeometry(.034,.034,w*.38,20),new THREE.MeshPhysicalMaterial({color:0xf2f4f8,metalness:1,roughness:.05,clearcoat:1,envMap:darkEnv,envMapIntensity:2}));
  bar.rotation.z=Math.PI/2; bar.position.set(0,-.03,0); group.add(bar);
  const rise=group.userData.rise||0; // bail post: from the arm top up to the level of the other arm tops, where the hinge is
  const post=new THREE.Mesh(new THREE.BoxGeometry(.075,rise+.05,.07),bar.material); post.position.set(0,rise/2-.01,0); group.add(post);
  const eye=new THREE.Mesh(new THREE.TorusGeometry(.055,.02,12,24),bar.material); eye.position.set(0,rise+.03,0); group.add(eye);
}

// back of the M = the real photo of the back, from the very image the silhouette was traced from: aligned 1:1
function photoBackExact(keyed,W0,H0){
  const c=document.createElement('canvas');c.width=W0;c.height=H0;const g=c.getContext('2d');g.drawImage(keyed,0,0);
  const d=g.getImageData(0,0,W0,H0),a=d.data;
  for(let i=0;i<a.length;i+=4){const r=a[i],gg=a[i+1],b=a[i+2],mx=Math.max(r,gg,b),mn=Math.min(r,gg,b),sat=mx?(mx-mn)/mx:0;
    if(sat>.36&&r>gg&&r>b&&mx>80){const v=150+((i>>2)%9)*5;a[i]=v;a[i+1]=v+5;a[i+2]=v+14} // fingers holding it -> silver
    a[i+3]=255}
  g.putImageData(d,0,0);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=MAXANI;
  const m=new THREE.MeshPhysicalMaterial({map:t,metalness:.55,roughness:.24,clearcoat:.9,clearcoatRoughness:.05,envMap:darkEnv,envMapIntensity:1.2,emissive:0xffffff,emissiveMap:t,emissiveIntensity:.5});
  m.normalMap=heightToNormal(c,2.6); m.normalScale=new THREE.Vector2(.9,-.9);
  return m;
}

// back of the M = clean render baked from the reference photo of the back (media/m-back*.png, same frame as m-mask.png)
function renderBack(){
  const m=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:.82,roughness:.2,clearcoat:.85,clearcoatRoughness:.05,envMap:darkEnv,envMapIntensity:1.45,emissive:0xffffff,emissiveIntensity:.2});
  const t=new THREE.TextureLoader().load('media/m-back.png?v=2',()=>{m.needsUpdate=true}); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=MAXANI;
  m.map=t; m.emissiveMap=t;
  const hi=new Image(); hi.onload=()=>{const c=document.createElement('canvas');c.width=hi.naturalWidth;c.height=hi.naturalHeight;c.getContext('2d').drawImage(hi,0,0);
    m.normalMap=heightToNormal(c,3.2); m.normalScale=new THREE.Vector2(1,-1); m.needsUpdate=true}; hi.src='media/m-back-h.png?v=2';
  return m;
}
addPlate(pNY,'media/m-mask.png?v=2',.07,{dilate:1,minArea:900,noHoles:true,res:520,face:paveFace,back:renderBack,stones:64,after:mBar});
addPlate(pSSG,'media/pend-ssg.jpg',.1,{stones:58,stonesIf:(x,y,w,h)=>y>h*.06&&y<h*.38});

// sparkles around the pendant
const spGeo=new THREE.BufferGeometry(), SPN=70, spPos=new Float32Array(SPN*3);
for(let i=0;i<SPN;i++){spPos[i*3]=(Math.random()-.5)*2.4;spPos[i*3+1]=(Math.random()-.5)*3;spPos[i*3+2]=(Math.random()-.5)*1}
spGeo.setAttribute('position',new THREE.BufferAttribute(spPos,3));
const spMat=new THREE.PointsMaterial({color:0xdff6ff,size:.07,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false});
const sparkles=new THREE.Points(spGeo,spMat); pendants.add(sparkles);
let pendSwitch=0, pendCur=0; const neckIn=[0,0];
pendants.remove(pNY,pSSG); scene.add(pNY,pSSG); pNY.visible=pSSG.visible=false;
/* dark jewellery studio: black room with softbox strips (white, red, blue) -> contrasty mirror chrome */
const studio=new THREE.Scene(); studio.background=new THREE.Color(0x030305);
const strip=(w,h,col,x,y,z,ry,rx)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:col,side:THREE.DoubleSide}));m.position.set(x,y,z);m.rotation.set(rx||0,ry||0,0);studio.add(m)};
strip(14,3,0xffffff,0,6,0,0,Math.PI/2);            // top softbox
strip(2.2,10,0xffffff,-6,0,1,Math.PI/2);                // left white strip
strip(.7,8,0xff2a2a,6,0,-2,-Math.PI/2);              // right red strip
strip(.7,8,0x2f5bff,4,0,6,Math.PI*.8);               // front-right blue strip
strip(6,.5,0xffffff,0,-1,7,Math.PI);                 // low front kicker
strip(4.5,4.5,0xffffff,-3,3,6,Math.PI*.85);strip(3,6,0xdfe8ff,5,2,4,-Math.PI*.7);          // key softbox
const darkEnv=pmrem.fromScene(studio,.02).texture;
const CUB=150;
const cubanGeo=cubanLinkGeo;
chrome.envMap=darkEnv; chrome.envMapIntensity=2.0; chrome.needsUpdate=true;
linkIced.envMap=darkEnv; linkIced.needsUpdate=true;
/* ---------- the star inside the ball: real 3D, modelled on media/star-core.jpg ----------
   8 ridged chrome spikes (4 long + 4 medium), fans of small spikes between them, a brilliant-cut sapphire in an 8-prong bezel */
const STAR={spikes:[],gem:null,glints:[],bez:null};

{ const chromeS=new THREE.MeshPhysicalMaterial({color:0xf3f6fb,metalness:1,roughness:.08,clearcoat:1,clearcoatRoughness:.03,flatShading:true,envMapIntensity:1.6}); // bright room reflections: silver, never black
  const chromeD=chromeS.clone(); chromeD.color.set(0xb9c1d0); chromeD.roughness=.12;
  // ridged spike along +x: rhombus section (w across, t in depth), tip at L; pivot at the centre so it can grow out
  function spikeGeo(L,w,t,r0){const T=[L,0,0],A=[r0,w,0],B=[r0,0,t],C2=[r0,-w,0],D=[r0,0,-t],O=[r0*.2,0,0];
    const f=[[T,A,B],[T,B,C2],[T,C2,D],[T,D,A],[O,B,A],[O,C2,B],[O,D,C2],[O,A,D]],pos=[];f.forEach(tri=>tri.forEach(v=>pos.push(...v)));
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();return g}
  const gLong=spikeGeo(1,.13,.09,.18), gMid=spikeGeo(.86,.12,.08,.18), gSmall=spikeGeo(.5,.045,.04,.2);
  for(let k=0;k<8;k++){const a=k*Math.PI/4,m=new THREE.Mesh(k%2?gMid:gLong,chromeS);m.rotation.z=a+Math.PI/2;
    star.add(m);STAR.spikes.push({o:m,m,k,len:k%2?.86:1,kind:0,a})}
  let n=0;for(let k=0;k<8;k++)for(let j=-2;j<=2;j++){if(j===0)continue;const a=(k+.5)*Math.PI/4+j*.1,m=new THREE.Mesh(gSmall,chromeD);
    m.rotation.z=a+Math.PI/2;const piv=new THREE.Group();piv.position.z=-.04;piv.add(m);piv.scale.setScalar(.75+.3*(2-Math.abs(j))/2);star.add(piv);STAR.spikes.push({o:m,m,k:8+n++,kind:1,a})}
  // sapphire
  const sapph=new THREE.MeshPhysicalMaterial({color:0x2448ff,metalness:.15,roughness:0,ior:1.77,specularIntensity:1,clearcoat:1,clearcoatRoughness:0,
    iridescence:.35,iridescenceIOR:1.8,flatShading:true,envMap:darkEnv,envMapIntensity:3.4,emissive:0x0b28ff,emissiveIntensity:.35});
  const gem=new THREE.Mesh(brilliantGeo,sapph);gem.scale.set(.31,.31,.26);star.add(gem);STAR.gem=gem;
  const bez=new THREE.Group();bez.add(new THREE.Mesh(new THREE.TorusGeometry(.315,.03,10,48),chromeS));
  for(let k=0;k<8;k++){const pr=new THREE.Mesh(new THREE.SphereGeometry(.035,10,8),chromeS),a=k*Math.PI/4;pr.position.set(Math.cos(a)*.315,Math.sin(a)*.315,.05);bez.add(pr)}
  star.add(bez);STAR.bez=bez;
  const gl=new THREE.PointLight(0x3a66ff,0,3);gl.position.z=.4;star.add(gl);STAR.light=gl;
  // glints at the tips of the 8 main spikes
  const gc=document.createElement('canvas');gc.width=gc.height=128;const gg=gc.getContext('2d');
  const rg=gg.createRadialGradient(64,64,0,64,64,64);rg.addColorStop(0,'rgba(255,255,255,1)');rg.addColorStop(.07,'rgba(210,230,255,.7)');rg.addColorStop(.3,'rgba(120,170,255,.08)');rg.addColorStop(1,'rgba(0,0,0,0)');
  gg.fillStyle=rg;gg.fillRect(0,0,128,128);gg.fillStyle='rgba(255,255,255,.85)';gg.fillRect(63,2,2,124);gg.fillRect(2,63,124,2);
  const gt=new THREE.CanvasTexture(gc);
  for(let k=0;k<8;k++){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:gt,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0}));
    const a=k*Math.PI/4,L=k%2?.86:1;sp.position.set(Math.cos(a+Math.PI/2)*L*-1*0+Math.cos(a)*0,0,0);sp.userData={a:a+Math.PI/2,L};star.add(sp);STAR.glints.push(sp)}
}

/* ---------- inside the ball: no object, only a blue light core that shows when the ball opens */
star.traverse(o=>{if(o.isMesh||o.isSprite)o.visible=false});
const core=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),new THREE.MeshBasicMaterial({color:0x6f9bff,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));
const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:(()=>{const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),r=g.createRadialGradient(128,128,0,128,128,128);
  r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.2,'rgba(140,180,255,.8)');r.addColorStop(.55,'rgba(30,70,255,.25)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,256,256);return new THREE.CanvasTexture(c)})(),
  transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));
scene.add(core,halo);
// shockwave ring for the click
const shock=new THREE.Mesh(new THREE.RingGeometry(.92,1,96),new THREE.MeshBasicMaterial({color:0xbfe0ff,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
scene.add(shock);
let clickT=99;
 linkBack.envMap=darkEnv; linkBack.needsUpdate=true;
const neckChrome=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:1,roughness:.035,clearcoat:1,clearcoatRoughness:.01,envMap:darkEnv,envMapIntensity:2.2});
paveMat.envMap=darkEnv; paveMat.envMapIntensity=1.8; paveMat.needsUpdate=true;
const neckIced=icedLinkMaterial(); neckIced.envMap=darkEnv;
const neckBack=new THREE.MeshPhysicalMaterial({color:0xe3e7ef,metalness:1,roughness:.13,clearcoat:1,clearcoatRoughness:.03,envMap:darkEnv,envMapIntensity:1.8});
const cubans=[0,1].map(()=>{const m=new THREE.InstancedMesh(cubanGeo,[neckIced,neckBack],CUB);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;m.visible=false;scene.add(m);return m});
const ringGeo=new THREE.TorusGeometry(.5,.12,16,40);
// bail: rounded-rectangle loop covered in pavé; the chain runs through it
const bailCurve=new THREE.CatmullRomCurve3(Array.from({length:48},(_,i)=>{const u=i/48*Math.PI*2,c2=Math.cos(u),s2=Math.sin(u);
  return new THREE.Vector3(.3*Math.sign(c2)*Math.pow(Math.abs(c2),.45),.5*Math.sign(s2)*Math.pow(Math.abs(s2),.45),0)}),true,'catmullrom',.5);
const bailGeo=new THREE.TubeGeometry(bailCurve,160,.085,20,true);
const bailMat=paveMat.clone(); bailMat.map=paveTex.clone(); bailMat.map.repeat.set(9,1); bailMat.map.needsUpdate=true;
bailMat.normalMap=paveNormal.clone(); bailMat.normalMap.repeat.set(9,1); bailMat.normalMap.needsUpdate=true; addGlint(bailMat,300,3.2);

const claspShape=new THREE.Shape([[-.5,.28],[.5,.28],[.66,.02],[0,-.62],[-.66,.02]].map(q=>new THREE.Vector2(q[0],q[1])));
const claspGeo=new THREE.ExtrudeGeometry(claspShape,{depth:.16,bevelEnabled:true,bevelThickness:.05,bevelSize:.04,bevelSegments:4,curveSegments:1});
claspGeo.translate(0,0,-.08);
const claspMat=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:.9,roughness:.08,clearcoat:1,clearcoatRoughness:.02,envMap:null,envMapIntensity:1.9});
claspMat.map=paveTex.clone(); claspMat.map.repeat.set(.2,.95); claspMat.map.needsUpdate=true;
claspMat.normalMap=paveNormal.clone(); claspMat.normalMap.repeat.set(.2,.95); claspMat.normalMap.needsUpdate=true;
claspMat.emissive=new THREE.Color(0xffffff); claspMat.emissiveMap=claspMat.map; claspMat.emissiveIntensity=.3;
addGlint(claspMat,13,3.6);
const claspEdge=new THREE.MeshPhysicalMaterial({color:0xf2f4f8,metalness:1,roughness:.05,clearcoat:1});
claspMat.envMap=darkEnv; claspEdge.envMap=darkEnv;

{ // back lid of the clasp gets the engraving (text mirrored so it reads from behind)
  const g0=claspGeo.groups.find(gp=>gp.materialIndex===0), sg=claspGeo.groups.find(gp=>gp.materialIndex===1), half=Math.floor(g0.count/6)*3;
  claspGeo.clearGroups(); claspGeo.addGroup(g0.start,half,2); claspGeo.addGroup(g0.start+half,g0.count-half,0); claspGeo.addGroup(sg.start,sg.count,1);
}
const engr=(()=>{const W=1024,H=700,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
  const bg=g.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#c9ced8');bg.addColorStop(.5,'#f3f5f9');bg.addColorStop(1,'#b4bac6');g.fillStyle=bg;g.fillRect(0,0,W,H);
  for(let i=0;i<260;i++){g.strokeStyle=`rgba(255,255,255,${.04+(i%5)/60})`;g.beginPath();g.moveTo(0,i*2.7);g.lineTo(W,i*2.7+((i*7)%9));g.stroke()} // brushed
  g.translate(W,0);g.scale(-1,1);
  g.fillStyle='#4a4f5a';g.textAlign='center';g.textBaseline='middle';
  g.font='600 96px Georgia, serif';g.fillText('CESANA',W/2,H*.2);
  g.font='500 70px Georgia, serif';g.fillText('X',W/2,H*.33);
  g.font='600 96px Georgia, serif';g.fillText('RONDO',W/2,H*.46);
  g.font='italic 60px Georgia, serif';g.fillText('1 of 1',W/2,H*.59);
  return c})();
const engrTex=new THREE.CanvasTexture(engr);engrTex.colorSpace=THREE.SRGBColorSpace;engrTex.anisotropy=MAXANI;
engrTex.repeat.set(1/1.32,1/.9);engrTex.offset.set(.5,.62/.9);
const engrNorm=heightToNormal(engr,4);engrNorm.repeat.copy(engrTex.repeat);engrNorm.offset.copy(engrTex.offset);engrNorm.wrapS=engrNorm.wrapT=THREE.ClampToEdgeWrapping;
const claspBack=new THREE.MeshPhysicalMaterial({map:engrTex,normalMap:engrNorm,normalScale:new THREE.Vector2(-1,1),metalness:1,roughness:.12,clearcoat:1,envMap:darkEnv,envMapIntensity:1.6});
const clasp=new THREE.Mesh(claspGeo,[claspMat,claspEdge,claspBack]); clasp.visible=false; scene.add(clasp);
{ const poly=[[-.5,.28],[.5,.28],[.66,.02],[0,-.62],[-.66,.02]];
  const inPoly=(x,y)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
  setStones(clasp,(x,y)=>inPoly(x,y),-.66,.66,-.62,.28,.075,.13); }
const hinge=new THREE.Group(); hinge.visible=false; scene.add(hinge);
{ const plate=new THREE.Mesh(new RoundedBoxGeometry(.3,.26,.14,3,.04),claspEdge); plate.position.y=-.1;
  const pin=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.44,24),claspEdge); pin.rotation.z=Math.PI/2; pin.position.y=-.25;
  const capL=new THREE.Mesh(new THREE.SphereGeometry(.06,16,12),claspEdge), capR=capL.clone(); capL.position.set(-.23,-.25,0); capR.position.set(.23,-.25,0);
  const tab=new THREE.Mesh(new RoundedBoxGeometry(.22,.2,.12,3,.04),claspEdge); tab.position.y=-.37;
  hinge.add(plate,pin,capL,capR,tab); }
const bails=[0,1].map(()=>{const m=new THREE.Mesh(bailGeo,bailMat);m.visible=false;scene.add(m);return m});
const jumpRings=[0,1].map(()=>{const m=new THREE.Mesh(ringGeo,neckChrome);m.visible=false;scene.add(m);return m});
const NECK=[
  [[-1.45,1.35,-.4],[-.85,1.0,.2],[-.42,.62,.5],[0,.46,.7],[.42,.62,.5],[.85,1.0,.2],[1.45,1.35,-.4]],   // M (Cesana x Rondo)
  [[-1.45,1.35,-.4],[-.9,.95,.2],[-.45,.5,.5],[0,.32,.7],[.45,.5,.5],[.9,.95,.2],[1.45,1.35,-.4]],     // SSG × Reebok
];
const neckPts=NECK.map(n=>n.map(()=>new THREE.Vector3()));
const neckCurves=neckPts.map(pp=>{const c=new THREE.CatmullRomCurve3(pp,false,'catmullrom',.5);c.arcLengthDivisions=200;return c});
const iceLA=new THREE.PointLight(0xffffff,0,20), iceLB=new THREE.PointLight(0xbfe6ff,0,20); scene.add(iceLA,iceLB);


/* cubes: dense mirror-ball mosaic around the star, moved by critically-damped springs */
const C=1300;
const tileMat=new THREE.MeshPhysicalMaterial({metalness:.92,roughness:.1,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:1.5});
tileMat.envMap=darkEnv; tileMat.envMapIntensity=1.7;
const cubes=new THREE.InstancedMesh(new RoundedBoxGeometry(1,1,.14,2,.04),tileMat,C);
cubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage); cubes.frustumCulled=false; scene.add(cubes);
const cubeData=[];
// reflections thrown by the mirror ball: points on a big sphere around it, additive, slowly sweeping
const discoMat=new THREE.PointsMaterial({color:0xcfe0ff,size:.05,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,sizeAttenuation:true});
const disco=new THREE.Points((()=>{const g=new THREE.BufferGeometry(),pts=[];for(let i=0;i<260;i++){const y=Math.random()*2-1,r=Math.sqrt(1-y*y),a=Math.random()*6.283,R2=3+Math.random()*2.5;pts.push(Math.cos(a)*r*R2,y*R2*.7,Math.sin(a)*r*R2-1.5)}g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));return g})(),discoMat);
scene.add(disco);
{ const col=new THREE.Color();
  for(let i=0;i<C;i++){
    const y=1-(i+.5)/C*2,r=Math.sqrt(1-y*y),a=i*2.399963,dir=new THREE.Vector3(Math.cos(a)*r,y,Math.sin(a)*r);
    const rnd=Math.random();
    const zx=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),dir); if(zx.lengthSq()<1e-6)zx.set(1,0,0); zx.normalize(); const zy=new THREE.Vector3().crossVectors(dir,zx);
    cubeData.push({dir,q:new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(zx,zy,dir)),
      sx:(Math.random()<.5?-1:1)*(.72+Math.random()*.6),sy:(Math.random()*2-1)*1.1,sz:-6+Math.random()*5.5,
      rax:new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize(),rs:.2+Math.random()*.6,d:.08+(dir.y+1)/2*.42+Math.random()*.06,k:.92+Math.random()*.1,
      p:new THREE.Vector3(), v:new THREE.Vector3(), cq:new THREE.Quaternion(), init:false,
      stiff:26+Math.random()*14});
    // mirror-ball palette: chrome, electric blue, black lacquer
    const sw=Math.sin(Math.atan2(dir.z,dir.x)*2+dir.y*4.2);   // a blue spiral running round the ball
    cubes.setColorAt(i,col.set(rnd<.05?0x0a0c14:sw>.62?(rnd<.5?0x1238ff:0x2f5bff):(rnd<.5?0xe9edf5:0xd3d9e5)));
  }
  cubes.instanceColor.needsUpdate=true;
}
document.getElementById('hero')?.addEventListener('click',e=>{if(e.target.closest('a,button'))return;clickT=0;cubeData.forEach(d=>{d.v.addScaledVector(V2.copy(d.dir).applyQuaternion(starQ),(5+Math.random()*4))})});

/* per-section config: chain path (viewport-normalized), light, star [x,y,z,size], cubes (1 sphere, .5 scattered, 0 gone) */
const CFG={
  hero:     {shape:[[-1.5,-.55,-1],[-.9,-.32,.6],[-.35,-.08,1.2],[.2,.06,0],[.62,.02,-.8],[1,-.25,.8],[1.5,-.5,-1]],light:'white',star:[.2,.06,0,.5],cubes:1},
  manifesto:{shape:[[-1.5,-.98,0],[-1,-.74,.8],[-.5,-.86,-.4],[0,-.76,.8],[.5,-.88,-.4],[1,-.74,.8],[1.5,-.98,0]],light:'white',star:[.8,.62,-2,0],cubes:0},
  expand:   {shape:[[-1.6,-.12,1],[-1,0,1.5],[-.5,.06,1.8],[0,0,2],[.5,-.06,1.8],[1,0,1.5],[1.6,.12,1]],light:'blue',star:[0,0,0,0],cubes:0},
  disco:    {shape:[[-1.5,-.42,0],[-.95,.04,1],[-.45,-.34,-.4],[0,.02,1.1],[.45,-.34,-.4],[.95,.04,1],[1.5,-.36,0]],light:'blue',star:[0,0,0,0],cubes:0},
  redblue:  {shape:[[-1.6,.95,-3],[-1,.6,-1.5],[-.5,.28,0],[0,0,1],[.5,-.28,0],[1,-.6,-1.5],[1.6,-.95,-3]],light:'rb',star:[0,0,.6,0],cubes:0,rb:1},
  ice:      {shape:[[-1.5,1.15,-.5],[-.95,.9,.5],[-.45,.5,0],[-.02,.22,.6],[.42,.5,0],[.92,.9,.5],[1.5,1.15,-.5]],light:'ice',star:[0,0,0,0],cubes:0,pend:1},
  tunnel:   {shape:[[-1.5,-1.02,0],[-1,-.84,.8],[-.5,-.96,-.4],[0,-.86,.8],[.5,-.98,-.4],[1,-.84,.8],[1.5,-1.02,0]],light:'blue',star:[0,0,0,0],cubes:0},
  vault:    {shape:[[-1.5,-.98,0],[-1,-.74,.8],[-.5,-.86,-.4],[0,-.76,.8],[.5,-.88,-.4],[1,-.74,.8],[1.5,-.98,0]],light:'ice',star:[0,0,0,0],cubes:0,pend:1},
  wall:     {shape:[[-1.5,-.98,0],[-1,-.8,.8],[-.5,-.92,-.4],[0,-.82,.8],[.5,-.94,-.4],[1,-.8,.8],[1.5,-.98,0]],light:'cyan',star:[0,0,0,0],cubes:.6},
  stadium:  {shape:[[-1.5,1.05,0],[-.95,.86,.6],[-.45,.76,-.4],[.1,.72,.8],[.55,.78,-.4],[1,.9,.6],[1.5,1.05,0]],light:'rb',star:[0,0,0,0],cubes:0,rb:.6},
  crate:    {shape:[[-1.5,.98,0],[-1,.78,.8],[-.5,.9,-.4],[0,.8,.8],[.5,.92,-.4],[1,.78,.8],[1.5,.98,0]],light:'blue',star:[0,0,0,0],cubes:0},
  numbers:  {shape:[[-4,-2.4,-1],[-2.6,-1.5,.8],[-1.2,-.6,2],[0,.05,2.6],[1.2,.7,2],[2.6,1.5,.8],[4,2.4,-1]],light:'cyan',star:[0,0,0,0],cubes:0},
  touch:    {shape:[[.86,1.6,0],[.96,1,.6],[.88,.5,0],[.96,0,.6],[.88,-.5,0],[.96,-1,.6],[.86,-1.6,0]],light:'blue',star:[0,0,0,0],cubes:0},
  tracks:   {shape:[[.78,1.5,0],[1.06,.85,1],[.8,.35,-.6],[1.08,-.05,1],[.8,-.45,-.6],[1.06,-.9,1],[.78,-1.5,0]],light:'cyan',star:[0,0,0,0],cubes:0},
  finale:   {shape:[[-1.5,1.12,0],[-.95,.93,.6],[-.45,.84,-.4],[.1,.8,.8],[.55,.85,-.4],[1,.95,.6],[1.5,1.12,0]],light:'cyan',star:[0,0,0,0],cubes:0},
};
const secs=[...document.querySelectorAll('main > [data-cfg]')];
function sample(y){
  const vh=innerHeight,ks=[];
  secs.forEach(el=>{const c=CFG[el.dataset.cfg],top=el.offsetTop,h=el.offsetHeight;
    if(el.classList.contains('scene')){ks.push({y:top,c});ks.push({y:top+h-vh,c})} // pinned scenes hold their look
    else ks.push({y:Math.max(0,top+h/2-vh/2),c})});
  let a=ks[0],b=ks[0],f=0;
  if(y>=ks[ks.length-1].y){a=b=ks[ks.length-1]}
  else for(let i=0;i<ks.length-1;i++){if(y>=ks[i].y&&y<ks[i+1].y){a=ks[i];b=ks[i+1];const d=b.y-a.y;f=d>0?(y-a.y)/d:0;break}}
  return {a:a.c,b:b.c,f:f*f*(3-2*f)};
}

const pts=CFG.hero.shape.map(()=>new THREE.Vector3());
const curve=new THREE.CatmullRomCurve3(pts,false,'catmullrom',.5); curve.arcLengthDivisions=260;
let halfW=1,halfH=1;
function resize(){const w=Math.max(1,innerWidth||document.documentElement.clientWidth),h=Math.max(1,innerHeight||document.documentElement.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<700?50:35;camera.updateProjectionMatrix();
  halfH=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.position.z;halfW=halfH*camera.aspect}
resize(); addEventListener('resize',resize);

const lerp=(a,b,t)=>a+(b-a)*t, c01=x=>Math.min(1,Math.max(0,x));
const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),Q2=new THREE.Quaternion(),S=new THREE.Vector3(),P=new THREE.Vector3(),T=new THREE.Vector3(),V=new THREE.Vector3(),CEN=new THREE.Vector3();
const X=new THREE.Vector3(),Y=new THREE.Vector3(),Z=new THREE.Vector3(),REF=new THREE.Vector3(0,0,1),REF2=new THREE.Vector3(1,0,0);
const Y0=new THREE.Vector3(0,1,0);
const cA=new THREE.Color(),cB=new THREE.Color(),lightCol=new THREE.Color(1,1,1),tintCol=new THREE.Color(.77,.79,.85),WHITE=new THREE.Color(1,1,1);
const REDUCED=matchMedia('(prefers-reduced-motion: reduce)').matches;
const starQ=new THREE.Quaternion(),starE=new THREE.Euler(),P2=new THREE.Vector3(),V2=new THREE.Vector3(),X0=new THREE.Vector3(1,0,0),Z0=new THREE.Vector3(0,0,1);
let smoothY=scrollY,mx=0,my=0,intro=REDUCED?1:0,introOn=REDUCED||!!window.rdsReady||!document.getElementById('loader'),burst=0;
const sm={star:[...CFG.hero.star],cubes:1,rb:0,pend:0,side:0};
{ const f0=CFG[secs[0]?.dataset.cfg]||CFG.hero; sm.star=[...f0.star]; sm.cubes=f0.cubes; sm.rb=f0.rb||0; sm.pend=f0.pend||0; }
addEventListener('pointermove',e=>{mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5});
addEventListener('rds:ready',()=>introOn=true);
document.getElementById('hero')?.addEventListener('click',e=>{if(!e.target.closest('a,button'))burst=1});
const clock=new THREE.Clock();

function frame(){
  const dt=Math.min(clock.getDelta(),.05),time=clock.elapsedTime;
  const K=1-Math.pow(.88,dt*60);
  smoothY+=(scrollY-smoothY)*K;
  if(introOn) intro=Math.min(1,intro+dt/2.4);
  burst*=Math.pow(.03,dt);
  const {a,b,f}=sample(smoothY);

  // 3. path morphs between section shapes
  for(let i=0;i<pts.length;i++){const p=a.shape[i],q=b.shape[i];
    pts[i].set(lerp(p[0],q[0],f)*halfW,lerp(p[1],q[1],f)*halfH,lerp(p[2],q[2],f));
    pts[i].y+=Math.sin(time*.8+i)*.06; pts[i].z+=Math.cos(time*.6+i)*.08}
  if(!pts.every(p=>isFinite(p.x)&&isFinite(p.y)&&isFinite(p.z))){resize();pts.forEach((p,i)=>p.set(i-3,0,0))}
  curve.updateArcLengths();
  const sc=(curve.getLength()/N)/.58;
  // 6. scroll pulls the chain through the page
  const offset=smoothY*.00022+(REDUCED?0:time*.006);
  for(let i=0;i<N;i++){
    const t=Math.min(.99999,Math.max(0,((i/N+offset)%1+1)%1)); // 4. link i at (i/N + offset) % 1
    curve.getPointAt(t,P); curve.getTangentAt(t,T).normalize();
    Y.copy(T); X.crossVectors(Y,REF); if(X.lengthSq()<1e-4)X.crossVectors(Y,REF2); X.normalize(); Z.crossVectors(X,Y);
    M.makeBasis(X,Y,Z); Q.setFromRotationMatrix(M);
    Q2.setFromAxisAngle(Y0,(i%2?.62:-.62)); Q.multiply(Q2); // 5. cuban: neighbours pressed at opposite angles so they nest
    S.set(sc,sc,sc); M.compose(P,Q,S); chain.setMatrixAt(i,M);
  }
  chain.instanceMatrix.needsUpdate=true;
  chain.visible=(1-(sm.pend||0))>.02;

  // spike star
  for(let k=0;k<4;k++) sm.star[k]+=(lerp(a.star[k],b.star[k],f)-sm.star[k])*K;
  sm.cubes+=(lerp(a.cubes,b.cubes,f)-sm.cubes)*K;
  sm.rb+=(lerp(a.rb||0,b.rb||0,f)-sm.rb)*K;
  sm.pend+=(lerp(a.pend||0,b.pend||0,f)-sm.pend)*K;
  sm.side+=(lerp(a.side||0,b.side||0,f)-sm.side)*K;
  const unit=Math.min(halfH,halfW*1.15)*.5, sS=sm.star[3]*unit*1.95*(1+burst*.2)*(.35+.65*Math.min(1,intro*1.4));
  star.visible=sS>.005; star.scale.setScalar(Math.max(.001,sS));
  star.position.set(sm.star[0]*halfW,sm.star[1]*halfH+Math.sin(time*1.2)*.05,sm.star[2]);
  starE.set(my*.5+Math.sin(time*.5)*.2,time*.35+smoothY*.0015+mx*.9+burst*1.1,Math.sin(time*.3)*.15); starQ.setFromEuler(starE);
  star.quaternion.copy(starQ);
  { const ig=Math.min(1,intro*1.25), bt=window.audioOn?Math.pow(.5+.5*Math.sin(time*9.4),4):0;
    clickT+=dt; const ct=clickT, pul=ct<1.4?Math.sin(Math.min(1,ct/1.4)*Math.PI):0;
    { const open=Math.min(1,ct/.45)*(1-Math.min(1,Math.max(0,(ct-1.9)/.9))), on=star.visible&&open>.01;
      core.visible=halo.visible=on; core.position.copy(star.position); halo.position.copy(star.position);
      core.scale.setScalar(Math.max(.001,sS*(.16+.04*Math.sin(time*6)))); core.material.opacity=open*.9;
      halo.scale.setScalar(Math.max(.001,sS*(1.3+pul*.6))); halo.material.opacity=open; }
    STAR.light.intensity=(2+bt*10+pul*14)*Math.min(1,ig*2);
    // shockwave
    const sk=Math.min(1,ct/.9); shock.visible=ct<.9&&star.visible; shock.position.copy(star.position); shock.quaternion.copy(camera.quaternion);
    shock.scale.setScalar(Math.max(.001,sS*(.6+sk*5.5))); shock.material.opacity=(1-sk)*(1-sk)*.9;
  }

  // two iced cuban necklaces, each with its own pendant hooked on a jump ring
  { const vis=sm.pend, on=vis>.01;
    cubans.forEach(m=>m.visible=on); jumpRings.forEach(m=>m.visible=on); pNY.visible=pSSG.visible=on; pendants.visible=on;
    iceLA.intensity=iceLB.intensity=on?28*vis:0;
    if(on){
      const want=window.icePend||0; if(want!==pendCur){pendCur=want;pendSwitch=1}
      pendSwitch*=Math.pow(.03,dt);
      iceLA.position.set(Math.sin(time*.9)*3,1.5+Math.cos(time*.7),4); iceLB.position.set(-Math.cos(time*.8)*3,-1+Math.sin(time*.6),4);
      const drop=(1-vis)*halfH*1.2;
      [0,1].forEach(k=>{
        const tgt=(k===1)===(pendCur===1)?1:0; neckIn[k]+=(tgt-neckIn[k])*(1-Math.pow(.02,dt));
        const ni=neckIn[k], e3=ni*ni*(3-2*ni), lift=(1-e3)*halfH*2.6;
        cubans[k].visible=jumpRings[k].visible=(k?pSSG:pNY).visible=ni>.01; bails[k].visible=k===1&&ni>.01;
        if(k===0){clasp.visible=hinge.visible=ni>.01}
        const pp=neckPts[k],cv=neckCurves[k];
        NECK[k].forEach((q,i)=>pp[i].set(q[0]*halfW,q[1]*halfH+drop+lift+Math.sin(time*.9+i+k)*.025,q[2]+Math.sin(i*1.3+time*.5)*.02*e3));
        cv.updateArcLengths();
        const L=cv.getLength(), lsc=Math.min(halfH,halfW*1.2)*.15, pitch=lsc*.56, n=Math.min(CUB,Math.floor(L/pitch));
        for(let i=n;i<CUB;i++){M.makeScale(0,0,0);cubans[k].setMatrixAt(i,M)}
        for(let i=0;i<n;i++){const t=Math.min(.9999,(i+.5)/n);
          cv.getPointAt(t,P); cv.getTangentAt(t,T).normalize();
          Y.copy(T); X.crossVectors(Y,REF); if(X.lengthSq()<1e-4)X.crossVectors(Y,REF2); X.normalize(); Z.crossVectors(X,Y);
          M.makeBasis(X,Y,Z); Q.setFromRotationMatrix(M);
          Q2.setFromAxisAngle(Y0,(i%2?.62:-.62)); Q.multiply(Q2);
          S.set(lsc,lsc,lsc); M.compose(P,Q,S); cubans[k].setMatrixAt(i,M);
        }
        cubans[k].instanceMatrix.needsUpdate=true;
        // lowest point of the necklace = where the pendant hangs
        let best=.5,by=1e9; for(let j=20;j<=80;j++){cv.getPointAt(j/100,P);if(P.y<by){by=P.y;best=j/100}}
        cv.getPointAt(best,P);
        cv.getTangentAt(best,T).normalize();
        // bail: loop plane perpendicular to the chain, the top of the loop rests on the link
        const bs=lsc*1.25, bl=bails[k];
        bl.scale.setScalar(bs); bl.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),T);
        bl.position.copy(P).add(new THREE.Vector3(0,-bs*.38,0));
        // connector ring at the bottom of the bail, turned 90°, holding the pendant eye
        const jr=jumpRings[k], rs=lsc*.45; jr.scale.setScalar(rs); jr.rotation.set(0,0,0);
        jr.position.copy(bl.position).add(new THREE.Vector3(0,-bs*.5-rs*.25,0));
        let rsAll=bs*.5+rs*.7+bs*.38;
        if(k===0){ // big diamond clasp sits in the chain, pendant hangs from a hinge under its point
          const cs=lsc*2.4; clasp.scale.setScalar(cs);
          X.copy(T); Z.set(0,0,1); Y.crossVectors(Z,X).normalize(); M.makeBasis(X,Y,Z); clasp.quaternion.setFromRotationMatrix(M); clasp.quaternion.multiply(Q2.setFromAxisAngle(Y0,window.claspYaw||0));
          clasp.position.copy(P).add(new THREE.Vector3(0,-cs*.05,lsc*.25));
          hinge.scale.setScalar(cs); hinge.quaternion.copy(clasp.quaternion);
          hinge.position.copy(clasp.position).add(new THREE.Vector3(0,-cs*.62,0));
          jr.visible=false;
          rsAll=cs*.05+cs*.62+cs*.45;
        }
        const g=k?pSSG:pNY, active=true;
        const ps=(k?Math.min(halfH*.62,halfW*.4):Math.min(lsc*5.1,halfW*.5))*vis*(1-pendSwitch*.15)*(window.pendScale||1); const cs=lsc*2.4;
        g.scale.setScalar(Math.max(.001,ps));
        g.position.set(P.x,P.y-rsAll,P.z);
        if(k===0){ g.position.copy(hinge.position).add(new THREE.Vector3(0,-cs*.44+ps*.03-ps*(g.userData.rise||0),0)); g.position.z=hinge.position.z; }
        g.rotation.set(Math.sin(time*.7+k)*.05,(window.pendYaw!=null?window.pendYaw:(k===0?time*.45:Math.sin(time*.45+k*2)*.55))+mx*.5+(active?pendSwitch*Math.PI*2:0),Math.sin(time*.9+k)*.04);
        if(k===0){clasp.rotation.y+=0;}
      });
      sparkles.position.copy(pNY.position); sparkles.scale.setScalar(pNY.scale.x*1.2);
      spMat.opacity=.25+.35*Math.abs(Math.sin(time*3.1)); spMat.size=.03+.03*Math.abs(Math.sin(time*2.3));
    } }

  // cubes: springs pull every tile toward its target (scattered drift or its slot on the shell)
  { const ie=1-Math.pow(1-intro,3), assemble=c01((sm.cubes-.5)*2)*ie, vis=c01(sm.cubes/.4);
    const heroUnit=CFG.hero.star[3]*unit, R=1.5*heroUnit, tile=Math.sqrt(4*Math.PI/C)*R*.8;
    CEN.set(CFG.hero.star[0]*halfW,CFG.hero.star[1]*halfH,0);
    const steps=2, h=dt/steps, kq=1-Math.exp(-7*dt), hoverOn=assemble>.5&&!matchMedia('(hover:none)').matches;
    for(let i=0;i<C;i++){const d=cubeData[i];
      const ai=c01(assemble*1.55-d.d), e=ai*ai*(3-2*ai);
      // scattered target: slow drift
      const sx=d.sx*halfW*(halfW<3?1.55:1);
      V.set(lerp(sx,halfW*(.18+.42*(d.sx+1)),sm.side)+Math.sin(time*.3+i)*.2, d.sy*halfH+Math.sin(time*.4+i*1.7)*.25, lerp(d.sz,Math.min(d.sz,-1),sm.side));
      // shell target with a soft travelling wave
      const wave=1+Math.sin(time*1.6-d.dir.y*5+d.dir.x*3)*.018;
      T.copy(d.dir).applyQuaternion(starQ).multiplyScalar(R*wave).add(CEN);
      if(clickT<2.8){const ok=Math.min(1,Math.max(0,clickT/.45))*(1-Math.min(1,Math.max(0,(clickT-1.9)/.9))),o=ok*ok*(3-2*ok);
        if(o>0){const ri=i%3,dirn=ri===1?-1:1,ang=i*2.399963+time*(1.6+ri*.5)*dirn,rr=R*(1.55+ri*.42+(d.k-.92)*2),tl=[.45,-.35,1.25][ri];
          V2.set(Math.cos(ang)*rr,Math.sin(ang)*rr*.18,Math.sin(ang)*rr);V2.applyAxisAngle(X0,tl);V2.applyAxisAngle(Z0,ri*.9-.9);V2.add(CEN);T.lerp(V2,o)}}
      if(e>.6&&hoverOn){P2.copy(T).project(camera);const dx=P2.x-mx*2,dy=(P2.y+my*2)*camera.aspect*.5,pop=Math.exp(-(dx*dx+dy*dy)/.018)*(P2.z<1?1:0);
        if(pop>.01)T.addScaledVector(V2.copy(T).sub(CEN).normalize(),pop*R*.28)}
      V.lerp(T,e);
      { const sw=(1-e)*e*4, ang=(1-e)*2.6; // vortex: tiles spiral in around the star
        const dx=V.x-CEN.x, dz=V.z-CEN.z, ca=Math.cos(ang), sa=Math.sin(ang);
        V.x=CEN.x+dx*ca-dz*sa; V.z=CEN.z+dx*sa+dz*ca; V.y+=sw*.15*R; }
      if(!d.init){d.p.copy(V);d.cq.setFromAxisAngle(d.rax,i);d.init=true}
      const k=d.stiff*(.35+.65*e), c=2*Math.sqrt(k);
      for(let s2=0;s2<steps;s2++){ // critically damped spring
        X.copy(V).sub(d.p).multiplyScalar(k).addScaledVector(d.v,-c);
        d.v.addScaledVector(X,h); d.p.addScaledVector(d.v,h);
      }
      Q2.setFromAxisAngle(d.rax,time*d.rs+i); Q.copy(starQ).multiply(d.q); Q2.slerp(Q,e);
      d.cq.slerp(Q2,kq);
      const sz=tile*d.k*(e>.5?1.04:.85)*vis; S.set(sz,sz,sz); M.compose(d.p,d.cq,S); cubes.setMatrixAt(i,M);
    }
    cubes.instanceMatrix.needsUpdate=true; cubes.visible=vis>.002;
    disco.position.copy(CEN); disco.rotation.y=time*.25+starE.y*.3; disco.rotation.x=Math.sin(time*.2)*.2;
    discoMat.opacity=assemble*vis*(.55+.35*Math.sin(time*3.1)); disco.visible=discoMat.opacity>.01; disco.scale.setScalar(heroUnit*2.2); }

  // 8. light per section: white → blue → red → cyan; pulses with the music
  cA.set(PAL[a.light]); cB.set(PAL[b.light]); lightCol.lerp(cA.lerp(cB,f),K*.7);
  cA.set(TINT[a.light]); cB.set(TINT[b.light]); tintCol.lerp(cA.lerp(cB,f),K*.7);
  const beat=window.audioOn?Math.pow(.5+.5*Math.sin(time*9.4),4):0;
  key.color.copy(lightCol); rim.color.copy(lightCol); rim.intensity=(60+beat*140)*(1-sm.rb*.85); key.intensity=3*(1-sm.rb*.75); fill.intensity=40*(1-sm.rb*.9);
  redL.intensity=sm.rb*(1100+beat*600)*(1-(window.rbKill||0)); blueL.intensity=sm.rb*(1300+beat*600); scene.environmentIntensity=.9-.78*sm.rb+.1*(sm.pend||0);
  redL.position.x=-4+Math.sin(time*.7)*1.2; blueL.position.x=4+Math.cos(time*.7)*1.2; fill.color.copy(lightCol).lerp(WHITE,.4);
  glintUniforms.uTime.value=time;
  chrome.color.copy(tintCol); linkIced.color.copy(tintCol); facet.color.copy(tintCol);
  rim.position.set(Math.sin(time*.5)*6,-2+Math.cos(time*.4)*2,5);

  camera.position.x+=(mx*.6-camera.position.x)*.05; camera.position.y+=(-my*.4-camera.position.y)*.05; camera.lookAt(0,0,0);
  renderer.render(scene,camera);
  requestAnimationFrame(frame);
}
frame();
