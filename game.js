'use strict';

const VERSION = '1.0.0';
const SAVE_KEY = 'arco-do-vale.progresso';
const W = 900;
const stages = [
  {name:'Clareira', arrows:5, sky:['#30586c','#f4ba7d'], hills:['#7f8791','#4d6978','#35585d'], discs:[[.72,145,43],[.86,242,35]]},
  {name:'Rio Dourado', arrows:6, sky:['#505878','#e6a275'], hills:['#8c818c','#675f76','#414e60'], discs:[[.59,120,39],[.72,201,35],[.86,284,32]], wind:46},
  {name:'Pedra Alta', arrows:6, sky:['#36546a','#ced8bb'], hills:['#7e9b9e','#557c82','#365b62'], discs:[[.6,239,37],[.78,275,35],[.87,117,36]], rock:[.47,128],wind:-34},
  {name:'Bosque Vivo', arrows:7, sky:['#26495b','#d6ca83'], hills:['#7e8f81','#536d63','#35584e'], discs:[[.58,140,39,26],[.75,237,34,39],[.87,299,33,42]],wind:36},
  {name:'Serra de Vidro', arrows:7, sky:['#374867','#ceddea'], hills:['#a0b1bd','#667d93','#3c5d71'], discs:[[.61,257,33],[.73,123,36,32],[.86,303,31,38],[.91,197,27]],rock:[.48,143],wind:-55},
  {name:'Última Luz', arrows:8, sky:['#372d55','#db846d'], hills:['#86718f','#615775','#443e62'], discs:[[.58,240,35,31],[.7,132,34,23],[.81,293,30,39],[.9,206,29,43]],rock:[.44,115],wind:67}
];

const $ = id => document.getElementById(id);
const canvas = $('field');
const ctx = canvas.getContext('2d');
const scenery = document.createElement('canvas');
const paint = scenery.getContext('2d');
let progress = readProgress();
let index = Math.min(progress.unlocked, stages.length - 1);
let H = 600, ground = 490, origin = {x:147,y:385}, factor = 1;
let arrows, targets, mode, aim, arrow, lodged, particles, currentPointer;
let phase = 0, lastFrame = 0, audioContext;
let motion = false, neutral, press, hints;
let power = 0;
let availableVersion, checking = false;
const stage = () => stages[index];
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

function readProgress() {
  try {
    const data = window.__arcoNativeProgress ?? JSON.parse(localStorage.getItem(SAVE_KEY)) ?? {};
    return {
      unlocked: Number.isInteger(data.unlocked) ? clamp(data.unlocked,0,stages.length-1) : 0,
      best: Array.isArray(data.best) ? data.best.slice(0,stages.length) : [],
      sound: data.sound === true
    };
  } catch { return {unlocked:0,best:[],sound:false}; }
}
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch {}
  window.webkit?.messageHandlers?.saveProgress?.postMessage(progress);
}
function setHint(text) { $('hint').textContent = text; }
function announce(text) { $('announcement').textContent = text; }
function windLabel() {
  const wind = stage().wind;
  return wind ? ' · Vento ' + (wind > 0 ? '→' : '←') : '';
}
function hud() {
  $('stage-number').textContent = 'FASE ' + (index + 1) + ' / ' + stages.length;
  $('stage-name').textContent = stage().name;
  $('arrows').textContent = arrows;
  $('targets').textContent = targets.filter(target => !target.hit).length;
  $('shot').disabled = mode !== 'play' || !!arrow;
}
function renderStages() {
  $('stages').replaceChildren(...stages.map((item,i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = i + 1;
    button.title = item.name;
    button.setAttribute('aria-label', 'Fase ' + (i+1) + ', ' + item.name);
    button.setAttribute('aria-current', String(i === index));
    button.disabled = i > progress.unlocked;
    if (progress.best[i]) button.classList.add('won');
    button.onclick = () => start(i);
    return button;
  }));
}
function start(i = index, state = 'play') {
  index = i;
  mode = state;
  arrows = stage().arrows;
  targets = stage().discs.map(([x, altitude, radius, swing = 0], id) => ({x:x*W,altitude,radius,swing,distance: 12 + index*5 + id*7,hit:false}));
  aim = {x:W*.53,y:ground-altitude(165)};
  press = null;
  power = 0;
  neutral = null;
  arrow = null;
  lodged = [];
  particles = [];
  currentPointer = null;
  phase = 0;
  drawScenery();
  $('overlay').hidden = mode === 'play';
  renderStages();
  hud();
  setHint(mode === 'play' ? 'Segure, mire e solte' + windLabel() : '');
}
function showResult(won) {
  mode = won ? 'won' : 'lost';
  if (won) {
    const used = stage().arrows - arrows;
    progress.best[index] = Math.min(progress.best[index] || used, used);
    progress.unlocked = Math.max(progress.unlocked, Math.min(index + 1, stages.length - 1));
    save();
    renderStages();
    sound('win');
  }
  const finalStage = index === stages.length - 1;
  const clearedAll = stages.every((_,i) => progress.best[i]);
  const title = won ? (clearedAll && finalStage ? 'Vale concluído' : 'Fase concluída') : 'Sem flechas';
  $('overlay-title').textContent = title;
  $('overlay-text').textContent = won
    ? 'Você acertou todos os alvos com ' + (stage().arrows - arrows) + ' de ' + stage().arrows + ' flechas'
    : 'Restaram ' + targets.filter(target => !target.hit).length + ' de ' + targets.length + ' alvos';
  $('primary').textContent = won && !finalStage ? 'Próxima fase →' : (won ? 'Voltar à clareira' : 'Tentar de novo');
  $('overlay').hidden = false;
  setHint('');
  hud();
  announce(title);
}

function resize() {
  const bounds = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1,2.5);
  canvas.width = Math.max(1,Math.round(bounds.width*dpr));
  canvas.height = Math.max(1,Math.round(bounds.height*dpr));
  scenery.width = canvas.width;
  scenery.height = canvas.height;
  factor = canvas.width / W;
  H = canvas.height / factor;
  ground = H * .82;
  origin = {x:147,y:ground-76};
  aim = {x:W*.53,y:ground-altitude(165)};
  neutral = null;
  for (const target of targets) {
    if (target.hit) target.impact = position(target);
  }
  if (arrow) {
    arrow = null;
    arrows++;
    hud();
  }
  lodged = [];
  particles = [];
  drawScenery();
}
function altitude(value) {
  return value * Math.min(1, H / 515);
}
function position(target) {
  return {x:target.x + Math.sin(phase * 1.35 + target.x) * target.swing * .48,
    y:ground - altitude(target.altitude) + Math.sin(phase * 1.1 + target.x) * target.swing};
}
function polygon(context, points, color) {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(...points[0]);
  for (const point of points.slice(1)) context.lineTo(...point);
  context.closePath();
  context.fill();
}
function circle(context,x,y,r,color) {
  context.fillStyle = color;
  context.beginPath();
  context.arc(x,y,r,0,Math.PI*2);
  context.fill();
}
function pine(context, x, y, size, color) {
  context.fillStyle = color;
  context.fillRect(x-size*.035,y-size*.3,size*.07,size*.3);
  polygon(context,[[x,y-size],[x+size*.14,y-size*.60],[x+size*.095,y-size*.61],[x+size*.23,y-size*.30],[x+size*.15,y-size*.32],[x+size*.32,y-size*.07],[x-size*.31,y-size*.07],[x-size*.15,y-size*.32],[x-size*.22,y-size*.3],[x-size*.09,y-size*.61],[x-size*.14,y-size*.6]],color);
}
function random(seed) {
  return () => {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function drawScenery() {
  const scene = stage();
  const rand = random(25 + index);
  paint.setTransform(factor,0,0,factor,0,0);
  const sky = paint.createLinearGradient(0,0,0,ground);
  sky.addColorStop(0,scene.sky[0]); sky.addColorStop(1,scene.sky[1]);
  paint.fillStyle = sky; paint.fillRect(0,0,W,H);
  const sunX = W*(.76-index*.065), sunY = H*.27;
  const halo = paint.createRadialGradient(sunX,sunY,15,sunX,sunY,153);
  halo.addColorStop(0,'#ffe1a794'); halo.addColorStop(1,'#ffe1a700');
  circle(paint,sunX,sunY,153,halo);
  circle(paint,sunX,sunY,Math.min(47,H*.09),index === 4 ? '#ecf9f2' : '#f9d59c');
  for(let i=0;i<28;i++) {
    const x=rand()*W, y=H*(.12+rand()*.38);
    paint.fillStyle = '#fff3d31c';
    paint.fillRect(x,y,20+rand()*185,Math.max(1,rand()*H*.008));
  }
  for (let layer=0;layer<3;layer++) {
    const points = [[0,H]];
    for(let i=0;i<=18;i++){
      const x=i*50;
      const y=H*(.50+layer*.089) + Math.sin(i*.63 + layer*2)*H*(.095-layer*.012) - rand()*H*.11;
      points.push([x,y]);
    }
    points.push([W,H]);
    polygon(paint,points,scene.hills[layer]);
    if (layer === 0 || index === 4) {
      for(let i=2;i<points.length-2;i++){
        const [x,y]=points[i];
        const next=points[i+1];
        if(y<points[i-1][1] && y<next[1]) polygon(paint,[[x-20,y+H*.027],[x,y],[x+21,y+H*.028],[x+8,y+H*.023],[x-2,y+H*.037]],'#fff1dc43');
      }
    }
  }
  for(let i=0;i<121;i++){
    const x=rand()*W, y=ground-8+rand()*40+Math.cos(x*.015)*18;
    pine(paint,x,y,12+rand()*52,index===5 ? '#292e4b' : '#28474b');
  }
  const meadow = paint.createLinearGradient(0,ground-10,0,H);
  meadow.addColorStop(0,index===5 ? '#354052' : '#38584e');
  meadow.addColorStop(1,'#142e32');
  polygon(paint,[[0,ground-5],[100,ground+3],[203,ground-1],[331,ground+6],[459,ground-10],[648,ground+5],[756,ground-3],[900,ground+6],[900,H],[0,H]],meadow);
  if(index===1 || index===4){
    polygon(paint,[[0,ground+25],[214,ground+17],[348,ground+30],[506,ground+10],[732,ground+30],[900,ground+23],[900,ground+32],[737,ground+39],[505,ground+19],[357,ground+43],[208,ground+28],[0,ground+40]],'#9ec5ba4b');
  }
  for(let i=0;i<350;i++){
    const x=rand()*W,y=ground+rand()*(H-ground);
    paint.fillStyle=i%11===0?'#e4ac6d91':'#b7be8f29';
    paint.fillRect(x,y,1+rand()*10,1+rand()*2);
  }
  pine(paint,22,ground+33,Math.min(155,H*.24),'#142d31');
  pine(paint,886,ground+45,Math.min(126,H*.21),'#193139');
  if(stage().rock){
    const [x,h]=stage().rock;
    const left=x*W, height=altitude(h);
    polygon(paint,[[left,ground+2],[left+16,ground-height*.66],[left+29,ground-height],[left+62,ground-height*.92],[left+90,ground-height*.50],[left+104,ground+2]],'#3e4b51');
    polygon(paint,[[left+16,ground-height*.66],[left+29,ground-height],[left+62,ground-height*.92],[left+54,ground-height*.63]],'#82908e');
    polygon(paint,[[left+54,ground-height*.63],[left+62,ground-height*.92],[left+90,ground-height*.50],[left+104,ground+2],[left+73,ground+2]],'#293d48');
  }
}
function shaft(x,y,angle,color='#f7dc9e') {
  ctx.save(); ctx.translate(x,y); ctx.rotate(angle);
  ctx.fillStyle=color;ctx.fillRect(-38,-1.6,37,3.2);
  polygon(ctx,[[2,0],[-10,-5],[-10,5]],'#fff0ba');
  polygon(ctx,[[-28,0],[-42,-5],[-39,0],[-42,5]],'#da8f63');
  ctx.restore();
}
function draw() {
  ctx.setTransform(1,0,0,1,0,0);
  ctx.drawImage(scenery,0,0);
  ctx.setTransform(factor,0,0,factor,0,0);
  for (const target of targets) {
    const {x,y} = target.hit ? target.impact : position(target);
    const r = target.radius;
    if (!target.swing) {
      ctx.fillStyle='#25393c';ctx.fillRect(x-5,y,10,ground-y+1);
      ctx.fillStyle='#a2836259';ctx.fillRect(x-4,y,2,ground-y);
    }
    circle(ctx,x+5,y+4,r+5,'#1326317d');
    circle(ctx,x,y,r+3,target.hit?'#766a55':'#d8ac6e');
    circle(ctx,x,y,r,target.hit?'#455851':'#243b46');
    circle(ctx,x,y,r*.77,target.hit?'#7c7862':'#edc892');
    circle(ctx,x,y,r*.57,target.hit?'#535950':'#9a533d');
    circle(ctx,x,y,r*.35,target.hit?'#8f815f':'#f1d299');
    circle(ctx,x-2,y-2,r*.15,target.hit?'#595748':'#5a352d');
    if (!target.hit) {
      ctx.font='bold 19px system-ui';ctx.textAlign='center';
      ctx.fillStyle='#172e39';ctx.fillRect(x-27,y+r+10,54,25);
      ctx.fillStyle='#fff0d3';ctx.fillText(target.distance+' m',x,y+r+29);
    }
  }
  for (const item of lodged) shaft(item.x,item.y,item.angle);
  if (mode === 'play' && !arrow) {
    ctx.save();
    ctx.translate(aim.x,aim.y);
    ctx.strokeStyle='#fff4d7';ctx.shadowColor='#23353d';ctx.shadowBlur=4;ctx.lineWidth=2.4;
    ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();
    for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
      ctx.moveTo(Math.cos(angle)*17,Math.sin(angle)*17);
      ctx.lineTo(Math.cos(angle)*25,Math.sin(angle)*25);
    }
    ctx.stroke();circle(ctx,0,0,2.4,'#fff4d7');ctx.restore();
    if(press) {
      ctx.save();ctx.translate(aim.x,aim.y);ctx.strokeStyle='#f7bd67';ctx.lineWidth=4;
      ctx.beginPath(); ctx.arc(0,0,30,-Math.PI/2,-Math.PI/2+power*Math.PI*2); ctx.stroke();ctx.restore();
    }
  }
  drawForegroundBow();
  if (arrow) shaft(arrow.point.x,arrow.point.y,arrow.point.angle);
  for(const p of particles) {
    ctx.globalAlpha=Math.max(0,p.life/.45);
    circle(ctx,p.x,p.y,p.r,p.color);
  }
  ctx.globalAlpha=1;
}

function drawForegroundBow() {
  const scale = Math.min(1.25, H/410);
  const x = W*.72 + (aim.x-W*.5)*.29;
  const y = H*.91 + (aim.y-H*.51)*.15;
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(-.56);
  ctx.scale(scale,scale);
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#f9dfaf';
  ctx.beginPath();ctx.moveTo(-40,-156);ctx.lineTo(press?-56-power*54:-43,0);ctx.lineTo(-37,143);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-40,-156);ctx.bezierCurveTo(6,-135,-12,-57,18,0);ctx.bezierCurveTo(-13,54,11,116,-37,143);
  ctx.strokeStyle='#422e29';ctx.lineWidth=18;ctx.stroke();
  ctx.strokeStyle='#c58b59';ctx.lineWidth=10;ctx.stroke();
  ctx.fillStyle='#26343a';ctx.fillRect(8,-20,19,44);
  ctx.fillStyle='#b58158';ctx.fillRect(9,-16,17,3);ctx.fillRect(9,-7,17,3);ctx.fillRect(9,2,17,3);ctx.fillRect(9,11,17,3);
  if(press) shaft(68-power*15,-3,0);
  ctx.restore();
}
function limitAim(x,y) {
  aim = {x:clamp(x,28,W-28),y:clamp(y,52,H-42)};
}
function pointerPosition(event) {
  const rect=canvas.getBoundingClientRect();
  return {x:(event.clientX-rect.left)*W/rect.width,y:(event.clientY-rect.top)*H/rect.height};
}
function beginPress(now) {
  press = now;
  power = .18;
  if(progress.sound) {
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      audioContext.resume().catch(() => {});
    } catch {}
  }
}
function ready() { return mode === 'play' && !arrow && !$('options').open; }
canvas.addEventListener('pointerdown',event => {
  if(!ready() || currentPointer !== null || event.button !== 0) return;
  currentPointer=event.pointerId;
  canvas.setPointerCapture(event.pointerId);
  const point=pointerPosition(event);
  if(event.pointerType==='mouse'&&!motion) limitAim(point.x,point.y);
  hints={point,aim:{...aim},relative:event.pointerType!=='mouse'};
  beginPress(performance.now());
});
canvas.addEventListener('pointermove',event => {
  if(!ready() || motion) return;
  const point=pointerPosition(event);
  if(currentPointer===event.pointerId && hints.relative) {
    limitAim(hints.aim.x+(point.x-hints.point.x)*1.35,hints.aim.y+(point.y-hints.point.y)*1.35);
  } else if(event.pointerType==='mouse') limitAim(point.x,point.y);
});
canvas.addEventListener('pointerup',event => {
  if(currentPointer!==event.pointerId) return;
  currentPointer=null;
  if(ready() && press) fire();
  press=null;
});
for(const kind of ['pointercancel','lostpointercapture']) canvas.addEventListener(kind,event => {
  if(currentPointer!==event.pointerId) return;
  currentPointer=null;
  press=null;
});
window.addEventListener('blur',()=>{currentPointer=null;press=null;});
window.addEventListener('keydown',event => {
  if(!ready() || event.target.closest?.('button, input')) return;
  const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if(direction) {
    event.preventDefault();
    const step=event.shiftKey?26:11;
    limitAim(aim.x+direction[0]*step,aim.y+direction[1]*step);
  }
  if(event.code==='Space') {
    event.preventDefault();
    if(!press) beginPress(performance.now());
  }
});
window.addEventListener('keyup',event => {
  if(event.code==='Space' && ready() && press && currentPointer===null) {
    event.preventDefault();
    fire();
    press=null;
  }
});
$('shot').onclick = () => { if(ready()) {beginPress(performance.now()); power=1; fire(); press=null;} };
function fire() {
  arrows--;
  const strength=clamp(power,.18,1);
  const nearest=targets.filter(t=>!t.hit).reduce((best,target)=>{
    const point=position(target);
    const distance=Math.hypot(point.x-aim.x,point.y-aim.y);
    return !best || distance<best.distance?{target,distance}:best;
  },null);
  const virtualDistance=nearest?.target.distance || 18;
  const flight=.27+virtualDistance*.011+(1-strength)*.28;
  const end={x:aim.x+(stage().wind||0)*flight*.86,y:aim.y+((1-strength)*103+5)*(virtualDistance/24)};
  arrow={time:performance.now(),duration:flight*1000,end,point:{x:W*.72,y:H-.5,angle:-1.7}};
  hud();
  sound('shoot');
  setHint('Flecha em voo' + windLabel());
}
function settle() {
  const point=arrow.end;
  const target=targets.find(item=>{
    if(item.hit) return false;
    const center=position(item);
    return Math.hypot(center.x-point.x,center.y-point.y)<=item.radius+1;
  });
  if(target) {
    target.impact=position(target);
    target.hit=true;
    lodged.push({...point,angle:arrow.point.angle});
    for(let i=0;i<26;i++){
      const angle=Math.random()*Math.PI*2, speed=40+Math.random()*150;
      particles.push({x:point.x,y:point.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,r:2+Math.random()*3,life:.25+Math.random()*.25,color:i%2?'#e6a258':'#f9e2a1'});
    }
    sound('hit');
    setHint('Acertou' + windLabel());
    announce('Alvo acertado');
  } else {
    sound('miss');
    setHint('Errou · segure mais para reduzir a queda' + windLabel());
    announce('Flecha fora do alvo');
  }
  arrow=null;
  hud();
  if(targets.every(t=>t.hit)) showResult(true);
  else if(arrows===0) showResult(false);
}
function frame(now) {
  const dt=Math.min(.04,(now-lastFrame)/1000);
  lastFrame=now;
  if(mode==='play' && !$('options').open) phase+=dt;
  if(press) power=clamp((now-press)/690,.18,1);
  if(arrow) {
    const t=clamp((now-arrow.time)/arrow.duration,0,1);
    const easing=1-(1-t)**2;
    const x=W*.72+(arrow.end.x-W*.72)*easing;
    const y=H*.91+(arrow.end.y-H*.91)*easing-80*Math.sin(t*Math.PI);
    arrow.point={x,y,angle:Math.atan2(y-arrow.point.y,x-arrow.point.x)};
    if(t===1) settle();
  }
  for(const p of particles) {
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=270*dt;p.life-=dt;
  }
  particles=particles.filter(p=>p.life>0);
  draw();
  requestAnimationFrame(frame);
}
function sound(kind) {
  if(!progress.sound || !audioContext || audioContext.state!=='running') return;
  const voices={shoot:[190,84,.15],hit:[420,630,.16],miss:[124,58,.12],win:[540,900,.33]};
  const [from,to,length]=voices[kind];
  const time=audioContext.currentTime;
  const oscillator=audioContext.createOscillator(), gain=audioContext.createGain();
  oscillator.frequency.setValueAtTime(from,time);
  oscillator.frequency.exponentialRampToValueAtTime(to,time+length);
  gain.gain.setValueAtTime(.12,time);
  gain.gain.exponentialRampToValueAtTime(.001,time+length);
  oscillator.connect(gain);gain.connect(audioContext.destination);
  oscillator.start(time);oscillator.stop(time+length);
}
function deviceOrientation(event) {
  if(!motion || !Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
  const angle=screen.orientation?.angle ?? window.orientation ?? 0;
  const radians=angle*Math.PI/180;
  const x=event.gamma*Math.cos(radians)+event.beta*Math.sin(radians);
  const y=event.beta*Math.cos(radians)-event.gamma*Math.sin(radians);
  if(!neutral) neutral={x,y,aim:{...aim}};
  const deltaX=(x-neutral.x+540)%360-180;
  const deltaY=(y-neutral.y+540)%360-180;
  limitAim(neutral.aim.x+deltaX*15,neutral.aim.y+deltaY*15);
}
window.addEventListener('deviceorientation',deviceOrientation);
$('motion').onclick=async ()=>{
  if(motion) {
    motion=false;
    $('motion').textContent='Ativar mira por movimento';
    return;
  }
  try {
    if(!window.DeviceOrientationEvent) throw new Error('sensor unavailable');
    if(typeof DeviceOrientationEvent.requestPermission==='function' &&
       await DeviceOrientationEvent.requestPermission()!=='granted') throw new Error('permission denied');
    motion=true;
    neutral=null;
    $('motion').textContent='Desativar mira por movimento';
    $('recenter').hidden=false;
    $('motion-status').textContent='Segure o aparelho na posição de jogo e toque em Recentrar se necessário';
  } catch {
    $('motion-status').textContent='Sensor indisponível. Você pode mirar arrastando na tela';
  }
};
$('recenter').onclick=()=>{
  limitAim(W*.53,ground-altitude(165));
  neutral=null;
};
$('primary').onclick=()=>start(mode==='won'?(index+1)%stages.length:index);
$('retry').onclick=()=>start();
$('settings').onclick=()=>{
  $('audio').checked=progress.sound;
  $('options').showModal();
};
$('close').onclick=()=>{$('options').close();};
$('audio').onchange=()=>{
  progress.sound=$('audio').checked;
  save();
};

function newer(a,b) {
  if(!/^\d+\.\d+\.\d+$/.test(a)) return false;
  const remote=a.split('.').map(Number),local=b.split('.').map(Number);
  const changed=remote.findIndex((part,i)=>part!==local[i]);
  return changed>=0 && remote[changed]>local[changed];
}
function applyUpdate() {
  const url=new URL(location.href);
  url.searchParams.set('build',availableVersion);
  url.searchParams.set('_release',String(Date.now()));
  location.replace(url);
}
async function checkUpdate(startup=false) {
  if(checking || !/^https?:$/.test(location.protocol)) return;
  checking=true;
  $('check').disabled=true;
  $('version-status').textContent='Versão '+VERSION+' · Verificando';
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),3500);
  try {
    const response=await fetch('./version.json?_='+Date.now(),{cache:'no-store',signal:controller.signal});
    if(!response.ok) throw new Error('version unavailable');
    const {version}=await response.json();
    availableVersion=newer(version,VERSION)?version:undefined;
    $('version-status').textContent='Versão '+VERSION+' · '+(availableVersion?'Nova versão disponível':'Atualizado');
    if(startup && availableVersion && mode==='title' && new URL(location.href).searchParams.get('build')!==availableVersion) applyUpdate();
  } catch {
    $('version-status').textContent='Versão '+VERSION+' · Falha ao verificar';
  } finally {
    clearTimeout(timeout);
    checking=false;
    $('check').disabled=false;
    $('update').hidden=!availableVersion;
  }
}
$('check').onclick=()=>checkUpdate();
$('update').onclick=applyUpdate;
$('version-status').textContent='Versão '+VERSION;
$('recenter').hidden=true;
start(index,'title');
resize();
new ResizeObserver(resize).observe(canvas);
requestAnimationFrame(frame);
checkUpdate(true);
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
