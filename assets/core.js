/* RONDODASOSA — shared UI for the inner pages: smooth scroll, cursor, reveals, global player, text decode, tilt */
(function(){
const REDUCED=matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const eo=x=>1-Math.pow(1-x,4);
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
window.RDS=window.RDS||{}; Object.assign(RDS,{REDUCED,clamp,eo,$,$$});
window.rdsReady=true;

/* smooth scroll */
if(window.Lenis&&!REDUCED){RDS.lenis=new Lenis({lerp:.085,smoothWheel:true,wheelMultiplier:.9});(function raf(t){RDS.lenis.raf(t);requestAnimationFrame(raf)})(performance.now())}
window.lenis=RDS.lenis||null;
$$('a[href^="#"]').forEach(a=>a.addEventListener('click',e=>{const t=$(a.getAttribute('href'));if(!t)return;e.preventDefault();RDS.lenis?RDS.lenis.scrollTo(t,{duration:1.6}):t.scrollIntoView({behavior:'smooth'})}));

/* cursor + magnetic */
const cur=$('#cur'); if(cur){const lbl=cur.querySelector('b');let cx=innerWidth/2,cy=innerHeight/2,tx=cx,ty=cy;
  addEventListener('pointermove',e=>{tx=e.clientX;ty=e.clientY});
  document.addEventListener('pointerover',e=>{const t=e.target.closest('[data-cur],a,button');cur.classList.toggle('big',!!t);lbl.textContent=t?(t.dataset.cur||''):''});
  (function loop(){cx+=(tx-cx)*.2;cy+=(ty-cy)*.2;cur.style.transform=`translate(${cx}px,${cy}px) translate(-50%,-50%)`;requestAnimationFrame(loop)})();}
function magnet(m){m.addEventListener('pointermove',e=>{const r=m.getBoundingClientRect();m.style.transform=`translate(${(e.clientX-r.left-r.width/2)*.3}px,${(e.clientY-r.top-r.height/2)*.4}px)`});
  m.addEventListener('pointerleave',()=>{m.style.transition='transform .7s var(--ease)';m.style.transform='';setTimeout(()=>m.style.transition='',700)})}
$$('.mag').forEach(magnet); RDS.magnet=magnet;

/* reveals + count-up */
function countUp(el){const to=+el.dataset.to,from=+(el.dataset.from||0),pad=+(el.dataset.pad||0),t0=performance.now();
  (function f(t){const p=clamp((t-t0)/1400);el.textContent=String(Math.round(from+(to-from)*eo(p))).padStart(pad,'0');if(p<1)requestAnimationFrame(f)})(t0)}
const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;e.target.classList.add('in');io.unobserve(e.target);e.target.querySelectorAll('.cnt').forEach(countUp);if(e.target.matches('[data-scramble-in]'))scramble(e.target)}),{threshold:.15});
RDS.reveal=el=>io.observe(el);
function armReveals(){$$('.reveal,.fade,.giant,[data-scramble-in]').forEach(el=>io.observe(el))}

/* text decode: letters scramble into place (hover or on reveal) */
const GLYPHS='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&7◆';
function scramble(el){ if(REDUCED)return; const final=el.dataset.text||(el.dataset.text=el.textContent); let f=0; const N=Math.max(12,final.length*1.4);
  cancelAnimationFrame(el._sr);(function step(){f++;el.textContent=[...final].map((c,i)=>c===' '?' ':(i<f*final.length/N?c:GLYPHS[(Math.random()*GLYPHS.length)|0])).join('');if(f<N)el._sr=requestAnimationFrame(step);else el.textContent=final})();}
$$('[data-scramble]').forEach(el=>el.addEventListener('pointerenter',()=>scramble(el)));
RDS.scramble=scramble;

/* 3D tilt with moving glare */
function tilt(el){ if(REDUCED||matchMedia('(hover:none)').matches)return;
  el.addEventListener('pointermove',e=>{const r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
    el.style.transform=`perspective(900px) rotateY(${x*14}deg) rotateX(${-y*14}deg) translateZ(0)`;el.style.setProperty('--gx',(x+.5)*100+'%');el.style.setProperty('--gy',(y+.5)*100+'%')});
  el.addEventListener('pointerleave',()=>{el.style.transition='transform .8s var(--ease)';el.style.transform='';setTimeout(()=>el.style.transition='',800)})}
$$('[data-tilt]').forEach(tilt); RDS.tilt=tilt;

/* nav: hide on scroll down, progress, active page */
const nav=$('#nav'),prog=$('#progress');let lastY=scrollY,lastNav=0,vel=0;
const page=(location.pathname.split('/').pop()||'index.html');
$$('nav ul a').forEach(a=>{if(a.getAttribute('href')===page)a.setAttribute('aria-current','page')});
(function tick(){const y=scrollY,max=document.documentElement.scrollHeight-innerHeight;vel+=((y-lastY)-vel)*.15;lastY=y;window.scrollVel=vel;
  if(prog)prog.style.transform=`scaleX(${max>0?y/max:0})`;
  if(nav&&Math.abs(y-lastNav)>8){nav.classList.toggle('hide',y>lastNav&&y>300&&!document.body.classList.contains('modal-open'));lastNav=y}
  requestAnimationFrame(tick)})();

/* global player: one audio for the whole page, docked bar at the bottom */
const audio=new Audio();audio.volume=.85;RDS.audio=audio;
const bar=document.createElement('div');bar.id='player';bar.setAttribute('aria-live','polite');
bar.innerHTML=`<img alt=""><div class="pt"><b></b><span></span><i><em></em></i></div>
  <button class="pp" aria-label="Pausa"><svg viewBox="0 0 12 12"><path class="ic-pause" d="M3 2h2v8H3zM7 2h2v8H7z" fill="currentColor"/><path class="ic-play" d="M3 1.6v8.8L10.2 6z" fill="currentColor"/></svg></button>
  <button class="nx" aria-label="Traccia successiva"><svg viewBox="0 0 12 12"><path d="M2 2v8l6-4zM9 2h1.6v8H9z" fill="currentColor"/></svg></button>
  <a class="am" target="_blank" rel="noopener" aria-label="Apri su Apple Music"><svg viewBox="0 0 12 12"><path d="M3.5 8.5l5-5M4.5 3.5h4v4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
  <button class="cl" aria-label="Chiudi player"><svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>`;
document.body.appendChild(bar);
let queue=[],qi=-1;
RDS.play=(list,i)=>{ if(list)queue=list; if(i===qi&&!audio.paused&&list){audio.pause();return}
  qi=i; const t=queue[qi]; if(!t||!t.p)return; audio.src=t.p; audio.play().catch(()=>{});
  bar.querySelector('img').src=t.c; bar.querySelector('b').textContent=t.t; bar.querySelector('span').textContent=t.a+(t.al?' · '+t.al:'');
  bar.querySelector('.am').href=t.u||'https://music.apple.com/it/artist/rondodasosa/1493411752'; bar.classList.add('on');
  document.dispatchEvent(new CustomEvent('rds:track',{detail:{t,i:qi,list:queue}})); };
RDS.current=()=>({t:queue[qi],i:qi,list:queue,playing:!audio.paused});
audio.addEventListener('play',()=>{window.audioOn=1;bar.classList.remove('paused');document.dispatchEvent(new Event('rds:state'))});
audio.addEventListener('pause',()=>{window.audioOn=0;bar.classList.add('paused');document.dispatchEvent(new Event('rds:state'))});
audio.addEventListener('ended',()=>{if(qi<queue.length-1)RDS.play(null,qi+1)});
audio.addEventListener('error',()=>{bar.querySelector('span').textContent='Anteprima non disponibile: aprila su Apple Music';window.audioOn=0});
audio.addEventListener('timeupdate',()=>{bar.querySelector('em').style.transform=`scaleX(${audio.currentTime/(audio.duration||30)})`});
bar.querySelector('.pp').addEventListener('click',()=>audio.paused?audio.play():audio.pause());
bar.querySelector('.nx').addEventListener('click',()=>{if(queue.length)RDS.play(null,(qi+1)%queue.length)});
bar.querySelector('.cl').addEventListener('click',()=>{audio.pause();bar.classList.remove('on')});
addEventListener('keydown',e=>{if(e.code==='Space'&&bar.classList.contains('on')&&!e.target.closest('input,textarea,button,a,[role=button]')){e.preventDefault();audio.paused?audio.play():audio.pause()}});

/* giant wordmark in the footer, fitted to the width */
$$('.giant').forEach(el=>{if(!el.children.length)el.innerHTML='<b class="gw">'+[...'RONDODASOSA'].map((c,i)=>`<span style="transition-delay:${.04*i}s">${c}</span>`).join('')+'</b>'});
function fitGiant(){$$('.giant').forEach(g=>{g.style.fontSize='100px';const pad=parseFloat(getComputedStyle(g).paddingLeft)*2;g.style.fontSize=(100*(g.clientWidth-pad)/g.querySelector('.gw').offsetWidth)+'px'})}
fitGiant(); addEventListener('resize',fitGiant); document.fonts?.ready.then(fitGiant);

/* start */
let started=false;
const go=()=>{if(started)return;started=true;document.body.classList.remove('loading');armReveals();
  $$('.hero-in').forEach((el,i)=>setTimeout(()=>{el.classList.add('in');el.querySelectorAll('.cnt').forEach(countUp)},120+i*110))};
document.readyState==='loading'?addEventListener('DOMContentLoaded',()=>requestAnimationFrame(go)):requestAnimationFrame(go);
setTimeout(go,1500);
})();
