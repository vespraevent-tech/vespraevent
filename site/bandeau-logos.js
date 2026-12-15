/* Bandeaux de logos « Ils nous ont fait confiance » : défilent tout seuls, se font glisser au doigt ou à la souris (revoir un logo),
   repartent seuls 2,5 s après, bouclent sans trou même sur très grand écran. Utilisé par l'accueil et la page entreprises. */
window.vespraBandeau=function(wSel,mSel,cls){
var w=document.querySelector(wSel),m=w&&w.querySelector(mSel);if(!w||!m)return;
w.classList.add(cls||'trust-js');
var calme=window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches,pause=0,survol=false,drag=false,x0=0,s0=0,pos=1,t=0,auto=0,jeu=0,nb0=Math.floor(m.children.length/2);
function pose2(v){auto=performance.now();w.scrollLeft=v;}
function mesure(){var c=m.children;if(c.length<2||nb0<1)return;jeu=c[nb0].offsetLeft-c[0].offsetLeft;if(jeu<=0)return;var n=0;while(m.scrollWidth<jeu+w.clientWidth*2&&n++<8){for(var i=0;i<nb0;i++)m.appendChild(c[i].cloneNode(true));}}
function moitie(){return jeu||m.scrollWidth/2;}
function boucle(){var h=moitie();if(h>0){if(w.scrollLeft>=h)pose2(w.scrollLeft-h);else if(w.scrollLeft<=0)pose2(w.scrollLeft+h);}}
function pose(){pause=Date.now()+2500;}
function tick(ts){var dt=t?Math.min(60,ts-t):16;t=ts;
 if(!calme&&!survol&&!drag&&Date.now()>pause){if(Math.abs(w.scrollLeft-pos)>1.5)pos=w.scrollLeft;pos+=dt*0.035;pose2(pos);var h=moitie();if(h>0&&pos>=h){pos-=h;pose2(pos);}}
 requestAnimationFrame(tick);}
mesure();window.addEventListener('load',mesure);window.addEventListener('resize',mesure);
['touchstart','wheel'].forEach(function(e){w.addEventListener(e,function(){pose();boucle();},{passive:true});});
w.addEventListener('scroll',function(){if(performance.now()-auto<120)return;pose();boucle();},{passive:true});
w.addEventListener('touchend',pose,{passive:true});
w.addEventListener('mouseenter',function(){survol=true;});
w.addEventListener('mouseleave',function(){survol=false;pose();});
w.addEventListener('dragstart',function(e){e.preventDefault();});
w.addEventListener('pointerdown',function(e){if(e.pointerType!=='mouse'||e.button!==0)return;drag=true;x0=e.clientX;s0=w.scrollLeft;w.classList.add('trust-glisse');try{w.setPointerCapture(e.pointerId);}catch(x){}});
w.addEventListener('pointermove',function(e){if(!drag)return;w.scrollLeft=s0-(e.clientX-x0);boucle();});
function fin(){if(!drag)return;drag=false;w.classList.remove('trust-glisse');pose();}
w.addEventListener('pointerup',fin);w.addEventListener('pointercancel',fin);
pose2(1);requestAnimationFrame(tick);
};
