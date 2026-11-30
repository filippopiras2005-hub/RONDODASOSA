/* page transition: chrome shutters close with the destination name, then open on the next page */
(function(){
const REDUCED=matchMedia('(prefers-reduced-motion: reduce)').matches;
const pt=document.createElement('div');pt.id='pt';pt.setAttribute('aria-hidden','true');
pt.innerHTML='<i></i><i></i><i></i><i></i><i></i><i></i><b></b>';
document.body.appendChild(pt);
const label=pt.querySelector('b');
const NAMES={'index.html':'Home','storia.html':'La storia','musica.html':'Musica','feat.html':'Feat.','404.html':'404','ice.html':'Ice','galleria.html':'Galleria','live.html':'San Siro 2027'};
// arriving: start closed, then open
const came=sessionStorage.getItem('rds-pt');
if(came&&!REDUCED){label.textContent=came;pt.classList.add('closed','instant');
  requestAnimationFrame(()=>requestAnimationFrame(()=>{pt.classList.remove('instant');pt.classList.add('opening');pt.classList.remove('closed');setTimeout(()=>pt.classList.remove('opening'),1300)}));}
sessionStorage.removeItem('rds-pt');
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href]'); if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||a.target==='_blank')return;
  const href=a.getAttribute('href'); if(!href||href.startsWith('#')||/^(https?:|mailto:|tel:)/.test(href))return;
  const file=href.split('#')[0].split('?')[0]; if(!file.endsWith('.html'))return;
  e.preventDefault(); const name=NAMES[file]||'';
  if(REDUCED){location.href=href;return}
  label.textContent=name; sessionStorage.setItem('rds-pt',name);
  pt.classList.add('closing'); setTimeout(()=>{location.href=href},780);
});
addEventListener('pageshow',e=>{if(e.persisted){pt.classList.remove('closing','closed')}});
})();

/* mobile menu: full-screen overlay built from the nav links (all pages, incl. home) */
(function(){
const nav=document.getElementById('nav'); if(!nav)return;
const links=[...nav.querySelectorAll('ul a')]; if(!links.length)return;
const btn=document.createElement('button');btn.className='menu-btn';btn.setAttribute('aria-label','Apri il menu');btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-controls','mnav');
btn.innerHTML='<i></i><i></i>';
nav.insertBefore(btn,nav.querySelector('.pill'));
const ov=document.createElement('div');ov.id='mnav';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Menu');
const page=(location.pathname.split('/').pop()||'index.html');
ov.innerHTML='<ul>'+links.map((a,i)=>`<li style="--d:${i*.05}s"><a href="${a.getAttribute('href')}"${a.getAttribute('href')===page?' aria-current="page"':''}><span>${String(i+1).padStart(2,'0')}</span>${a.textContent}</a></li>`).join('')+'</ul>'+
  '<div class="mfoot"><a href="https://music.apple.com/it/artist/rondodasosa/1493411752" target="_blank" rel="noopener">Apple Music ↗</a><a href="https://www.instagram.com/rondodasosa/" target="_blank" rel="noopener">Instagram ↗</a></div>';
document.body.appendChild(ov);
const set=o=>{ov.classList.toggle('open',o);btn.classList.toggle('x',o);btn.setAttribute('aria-expanded',String(o));btn.setAttribute('aria-label',o?'Chiudi il menu':'Apri il menu');
  document.body.style.overflow=o?'hidden':'';window.lenis&&(o?lenis.stop():lenis.start());if(o)ov.querySelector('a').focus()};
btn.addEventListener('click',()=>set(!ov.classList.contains('open')));
ov.addEventListener('click',e=>{if(e.target.closest('a'))set(false)});
addEventListener('keydown',e=>{if(e.key==='Escape'&&ov.classList.contains('open')){set(false);btn.focus()}});
})();
