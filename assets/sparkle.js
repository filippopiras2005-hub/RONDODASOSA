/* ice dust: the cursor leaves a trail of tiny four-point diamonds (desktop pointer only) */
(function(){
if(matchMedia('(prefers-reduced-motion: reduce)').matches||!matchMedia('(hover:hover) and (pointer:fine)').matches)return;
const c=document.createElement('canvas');c.id='sparkle';c.setAttribute('aria-hidden','true');
c.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:96';
document.body.appendChild(c);
const g=c.getContext('2d'),P=[];let W=0,H=0,D=Math.min(devicePixelRatio,2),lx=-1,ly=-1,running=false;
const rs=()=>{W=innerWidth;H=innerHeight;c.width=W*D;c.height=H*D;g.setTransform(D,0,0,D,0,0)};rs();addEventListener('resize',rs);
const COL=['255,255,255','190,225,255','120,200,255','90,140,255'];
function spawn(x,y,n){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,s=.2+Math.random()*1.1;
  P.push({x:x+(Math.random()-.5)*8,y:y+(Math.random()-.5)*8,vx:Math.cos(a)*s,vy:Math.sin(a)*s-.2,life:1,dec:.012+Math.random()*.02,r:1.5+Math.random()*3.6,rot:Math.random()*.8,c:COL[(Math.random()*COL.length)|0]})}
  if(P.length>220)P.splice(0,P.length-220);if(!running){running=true;requestAnimationFrame(loop)}}
addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;const d=lx<0?0:Math.hypot(e.clientX-lx,e.clientY-ly);
  if(d>5){spawn(e.clientX,e.clientY,Math.min(4,1+(d/18)|0));lx=e.clientX;ly=e.clientY}else if(lx<0){lx=e.clientX;ly=e.clientY}},{passive:true});
addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')spawn(e.clientX,e.clientY,16)},{passive:true});
function star(x,y,r,rot){g.save();g.translate(x,y);g.rotate(rot);g.beginPath();
  for(let k=0;k<4;k++){const a=k*Math.PI/2;g.lineTo(Math.cos(a)*r,Math.sin(a)*r);g.lineTo(Math.cos(a+Math.PI/4)*r*.22,Math.sin(a+Math.PI/4)*r*.22)}
  g.closePath();g.fill();g.restore()}
function loop(){g.clearRect(0,0,W,H);g.globalCompositeOperation='lighter';
  for(let i=P.length-1;i>=0;i--){const p=P[i];p.life-=p.dec;if(p.life<=0){P.splice(i,1);continue}
    p.x+=p.vx;p.y+=p.vy;p.vy+=.025;p.vx*=.97;
    const tw=.55+.45*Math.sin(p.life*22+p.r);g.fillStyle=`rgba(${p.c},${p.life*tw})`;star(p.x,p.y,p.r*(.4+p.life*.8),p.rot)}
  g.globalCompositeOperation='source-over';
  if(P.length)requestAnimationFrame(loop);else{running=false;g.clearRect(0,0,W,H)}}
})();
