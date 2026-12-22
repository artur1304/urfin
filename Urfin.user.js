// ==UserScript==
// @name Урфин · автономная версия
// @version 0.16
// @updateURL none
// @downloadURL none
// @match https://elem.mobi/urfin/*
// @grant none
// @noframes
// @run-at document-end
// ==/UserScript==
(()=>{
'use strict';
// ===== НАСТРОЙКИ — меняйте числа справа =====
const MAX_GOLD = 20;       // Золото за одну атаку. 0 — только бесплатные
const ECON_FROM = 7;       // До этого номера — только автобой
const BOSS_BUDGET = 90;    // Максимум золота на босса в этой вкладке
const ECON_AUTO = 10;      // Максимум за автобой в экономном режиме
const MIN_BOSS_SEC = 50;   // Минимум оставшихся секунд для обычного боя
const CHECK_SEC = 5;       // Через сколько секунд проверять смену босса
// ===== КОНЕЦ НАСТРОЕК =====
if(![ECON_FROM,BOSS_BUDGET,ECON_AUTO,MAX_GOLD,MIN_BOSS_SEC,CHECK_SEC].every(Number.isSafeInteger) ||
   ECON_FROM<1 || ECON_FROM>25 || BOSS_BUDGET<0 || ECON_AUTO<0 || MAX_GOLD<0 || MIN_BOSS_SEC<0 || CHECK_SEC<1 || CHECK_SEC>2147483){
 alert('Урфин: проверьте настройки. Нужны целые неотрицательные числа, интервал от 1 до 2147483 секунд.');
 return;
}
const allowedPrice = cost => Number.isSafeInteger(cost) && cost>0 && cost<=MAX_GOLD;

function bossId(text){
 return text.match(/Босс\s+([1-9]|1\d|2[0-4])\s+из\s+24(?!\d)/i)?.[1];
}
function permitted(id,verb,cost,spent){
 if(!allowedPrice(cost)||!Number.isSafeInteger(spent)||spent<0||cost>BOSS_BUDGET-spent)return false;
 return verb==='пройти' ? (+id<ECON_FROM||cost<=ECON_AUTO) :
        verb==='напасть' && +id>=ECON_FROM;
}
function planFight(samples,normal,auto,lag,id,spent){
 const fallback=permitted(id,'пройти',auto,spent)?'auto':'wait';
 const result=(mode,count=0)=>({mode,count});
 if(+id<ECON_FROM)return result(fallback);
 if(!(normal===0||permitted(id,'напасть',normal,spent)))return result('wait');
 if(fallback==='auto'&&auto<=normal)return result('auto');
 const last=samples.at(-1);
 if(!last||!(last.h>0))return result('wait');
 // Учитываем ускорение потери HP, в том числе после своего удара.
 let left=Infinity;
 for(const x of samples){
  const dt=(last.t-x.t)/1000;
  if(dt>=1 && x.h>last.h)left=Math.min(left,last.h*dt/(x.h-last.h));
 }
 if(!Number.isFinite(left))return result('measure');
 const count=Math.floor(Math.max(0,left-lag)/(Math.max(1,MIN_BOSS_SEC)+lag));
 return result(count>0?'normal':fallback,count);
}

const key='urfin20.v16', now=Date.now(), read=()=>JSON.parse(sessionStorage.getItem(key)||'{}');
let dealAt=0, waitSince=0;
let s=read(), busy=false, job, deadline, lastCard='', lastClick=0;
const save=()=>sessionStorage.setItem(key,JSON.stringify(s));
const panel=document.createElement('aside');
panel.style.cssText='position:fixed;right:6px;bottom:6px;z-index:2147483647;background:#102033;color:white;padding:12px;border-radius:12px;font:14px/1.6 system-ui;width:220px';
panel.innerHTML='<b>Урфин 0.16 · до '+MAX_GOLD+' за атаку</b><div></div><small></small><br><button type="button">Пуск</button> <button type="button">Стоп · Esc</button>';
document.body.append(panel);
const forecast=document.createElement('div');
panel.insertBefore(forecast,panel.querySelector('small'));
forecast.textContent=s.plan||'';
const msg=t=>panel.querySelector('div').textContent=t;
const nav=performance.getEntriesByType('navigation')[0];
if(nav) panel.querySelector('small').textContent='До первого байта '+Math.round(nav.responseStart-nav.requestStart)+' мс';
function stop(t='Остановлено'){
 forecast.textContent='';
 clearTimeout(job);busy=false;dealAt=waitSince=0;deadline=undefined;lastCard="";lastClick=0;s={};reset();msg(t);save();
}
const startBtn=panel.querySelector('button');
let armed=false;
function reset(){armed=false;startBtn.textContent='Пуск'}
function guarded(fn){
 try{fn()}catch(e){
 clearTimeout(job);busy=false;s={};reset();
 try{sessionStorage.removeItem(key)}catch{}
 msg('Ошибка запуска · '+e.message);
 }
}
startBtn.addEventListener('click',e=>{
 e.preventDefault();e.stopPropagation();
 guarded(()=>{
 if(busy||s.on){msg('Уже запущено. Для сброса нажми Стоп');return}
 if(!armed){
 armed=true;startBtn.textContent='Подтвердить';
 msg('До '+MAX_GOLD+' золота за атаку. До '+BOSS_BUDGET+' на босса в этой вкладке. Продолжит и в следующих нашествиях с новым бюджетом. Стоп — Esc.');
 job=setTimeout(()=>{reset();msg('Запуск отменён')},20000);return;
 }
 clearTimeout(job);reset();msg('Проверяю страницу…');
 s={on:true};save();run();
 });
});
panel.lastChild.addEventListener('click',()=>guarded(()=>stop()));
addEventListener('keydown',e=>{if(e.key==='Escape')stop()});
addEventListener('pageshow',e=>{if(e.persisted)stop('Возврат по истории')});
const clean=t=>t.replace(/\s+/g,' ').trim();
const label=a=>clean(a.innerText);
const visible=a=>a.getClientRects().length&&getComputedStyle(a).visibility==='visible'&&getComputedStyle(a).pointerEvents!=='none'&&!a.closest('.chide2,[hidden],[inert]');
const later=(t,ms=150)=>{msg(t);clearTimeout(job);job=setTimeout(run,ms)};
function click(a){
 if(!visible(a)||!read().on||a.origin!==location.origin||!a.pathname.startsWith('/urfin/')||a.search||a.hash||a.target)return stop('Ссылка не проверена');
 busy=true;save();forecast.textContent=s.plan||'';msg(label(a)||'Карта');a.click();
 job=setTimeout(()=>stop('Нет перехода. Проверь страницу'),12000);
}
function bossSeconds(str){
 const text=str.toLowerCase().replace(/[\u200b-\u200d\ufeff]/g,'').trim();
 if(!text)return null;
 if(/^\d{1,2}$/.test(text))return +text;
 const clock=text.match(/^(\d+):([0-5]\d)$/);
 if(clock)return +clock[1]*60 + +clock[2];
 const units=text.match(/^(?:(\d+)\s*ч\.?\s*)?(?:(\d+)\s*м(?:ин)?\.?\s*)?(?:(\d+)\s*(?:с(?:ек(?:унд(?:а|ы)?)?)?|c|s)\.?)?$/);
 if(!units)return null;
 const [,hours=0,minutes=0,seconds=0]=units;
 return hours*3600+minutes*60+Number(seconds);
}
function hp(t){
 const m=t.match(/([\d.,]+)\s*([KMG]?)\s+из\s+[\d.,]+\s*[KMG]?/i);
 return m?Number(m[1].replace(',','.'))*10**(3*' KMG'.indexOf(m[2].toUpperCase()||' ')):0;
}
function run(){guarded(step)}
function step(){
 if(busy)return;
 if(!s.on)return stop();
 const t=Date.now();
 if(!read().on)return stop('Остановлено');
 if(document.hidden)return later('Вкладка в фоне',400);
 const links=[...document.querySelectorAll('a[href]')].filter(visible);
 const find=(path,name)=>links.find(a=>a.pathname===path&&label(a)===name);
 const body=clean(document.body.innerText);
 const ids=new Set([...document.querySelectorAll('.end > .txt.c_99')]
  .filter(a=>a.getClientRects().length).map(a=>bossId(label(a))).filter(Boolean));
 if(ids.size>1)return stop('Несколько номеров босса');
 const id=[...ids][0]||bossId(body);
 const invasion=document.querySelector('#time_till_next_invasion');
 const ended=/Армии Урфина разбиты/i.test(body);
 if(!id&&(ended||invasion?.getClientRects().length||s.between&&!document.querySelector('#time_till_boss_gen'))){
  if(s.pending||links.some(a=>label(a)==='Да!'))return stop('Нашествие завершено · проверь подтверждение');
  if(!s.between){
   if(!ended)return stop('Проверь окончание нашествия');
   s={on:true,between:true,retries:0};save();
   forecast.textContent='';deadline=undefined;
   for(let n=1;n<=24;n++)sessionStorage.removeItem('urfin.spent.'+n);
  }
  const str=invasion?label(invasion):'';
  const seconds=bossSeconds(str);
  if(seconds!==null)deadline??=t+seconds*1000;
  if(seconds!==0&&deadline>t){
   return later('До нашествия · '+(str||Math.ceil((deadline-t)/1000)+' с'),Math.min(1000,deadline-t));
  }
  if(deadline===undefined&&str)return stop('Неясный таймер нашествия · '+str.slice(0,40));
  if(s.retries>=3)return stop('Нашествие завершено · старт пока не виден');
  if((s.retries||deadline===undefined)&&!s.retryAt){
   s.retryAt=t+CHECK_SEC*1000;save();
  }
  if(s.retryAt>t)return later('Жду начала нашествия',s.retryAt-t);
  delete s.retryAt;s.retries++;save();
  return location.assign('/urfin/');
 }
 if(s.between){s={on:true};deadline=undefined;save()}
 const ledger='urfin.spent.'+id;
 const spent=Number(sessionStorage.getItem(ledger)||0);
 if(id&&s.id&&id!==s.id){
  if(s.pending||Number(id)!==Number(s.id)+1)return stop('Проверь смену босса');
  sessionStorage.removeItem('urfin.spent.'+s.id);
  s={on:true,id};deadline=undefined;save();
 }
 if(id)s.id=id;
 const advance=find('/urfin/next/','Далее');
 if(advance){
  if(s.pending||links.some(a=>label(a)==='Да!'))return stop('Проверь подтверждение');
  if(s.advancing)return stop('Повторная страница завершения босса');
  s={on:true,id:s.id,advancing:true};deadline=undefined;
  return click(advance);
 }
 if(s.advancing){delete s.advancing;save()}
 const timer=document.querySelector('#time_till_boss_gen');
 if(timer&&timer.getClientRects().length&&getComputedStyle(timer).visibility==='visible'&&!links.some(a=>/^Пройти сразу за|^Напасть(?: сразу за|$)/.test(label(a)))){
  if(s.pending)return stop('Босс сменился при подтверждении');
  if(s.started||s.watch){s={on:true,id:s.id};save()}
  const str=clean(timer.innerText);
  const sec=bossSeconds(str);
  if(sec===null)return stop('Неясный таймер · '+(str.slice(0,60)||'пусто'));
  deadline??=t+sec*1000;
  if(sec&&t<deadline)return later('Ожидание · '+str,Math.min(200,deadline-t));
  const a=find('/urfin/','Обновить');
  if(!a||s.refreshed)return stop('Проверь обновление');
  s.refreshed=true;return click(a);
 }
 if(s.pending){
  const p=s.pending;
  const yes=links.filter(a=>label(a)==='Да!');
  const q=[...body.matchAll(/Потратить\s*(\d+),?\s+чтобы\s+(пройти|напасть)\s+сейчас\?/gi)];
  if(!id||id!==p.id||t-p.time>15000||yes.length!==1||q.length!==1||+q[0][1]!==p.cost|| !permitted(id,p.verb,p.cost,spent)||q[0][2].toLowerCase()!==p.verb)
   return stop('Проверь цену и подтверждение');
  const path=yes[0].pathname;
  if(p.verb==='пройти'){
   const route=/^\/urfin\/auto\/[\w-]+\/confirmed\/?$/;
   if(!route.test(path))return stop('Автобой · другой формат ссылки «Да!»');
   const base=path.replace(/confirmed\/?$/,'');
   if(base!==p.path){
    if(!/^\/urfin\/auto\/[\w-]+\/?$/.test(location.pathname))
     return stop('Автобой · сменился код, проверь страницу');
    const current=location.pathname.replace(/\/?$/,'/');
    if(current!==base&&current!==p.path)
     return stop('Автобой · страница не совпала');
    if(!yes[0].matches('a.btn.green')||!find('/urfin/','Нет'))
     return stop('Автобой · проверь кнопки Да и Нет');
   }
  }else if(!/^\/urfin\/start\/(?:[\w-]+\/)?confirmed\/$/.test(path))
   return stop('Обычный бой · другая ссылка «Да!»');
  // Резервируем до перехода, даже если ответ сервера потеряется.
  sessionStorage.setItem(ledger,String(spent+p.cost));
  delete s.pending;return click(yes[0]);
 }
 if(links.some(a=>label(a)==='Да!'))return stop('Чужое подтверждение');
 const next=find('/urfin/','Далее');
 if(next&&s.started){return click(next)}
 if(document.querySelector('.fp_enemy')){
  const card=links.find(a=>a.matches('a.card:not(.chide2)')&&a.querySelector('.pix, .vipix')&&/^\/urfin\/battle\/attack[012]\/[\w-]+\/$/.test(a.pathname));
  if(!card){
   waitSince ||= t;
   const box=document.querySelector('.fbox');
   const times=[...(box?.innerText||'').matchAll(/(\d{1,3})\s*сек(?![а-я])/gi)].map(m=>Number(m[1]));
   const sec=times.length?Math.max(...times):null;
   if(sec!==null){
    if(sec>90)return stop('Проверь таймер карт');
    if(!dealAt||sec===0)dealAt=t+sec*1000;
    if(sec>0&&t<dealAt+300)return later('Карты через '+sec+' с',100);
   }else if(t<(dealAt||waitSince+8000))return later(dealAt?'Жду окончания таймера':'Не вижу таймер · жду 8 с',100);
   if(s.dealRefreshed)return stop('После обновления карт нет');
   const reload=find('/urfin/battle/','Обновить');
   if(!reload||!reload.querySelector('img[src="/img/ico36-reload.png"]'))return stop('Не вижу обновление в бою');
   s.dealRefreshed=true;s.started=true;return click(reload);
  }
  dealAt=waitSince=0;
  if(card.href===lastCard){
   if(t-lastClick>8000)return stop('Карта не сменилась');
   return later('Жду ход');
  }
  delete s.dealRefreshed;
  if(card.origin!==location.origin||card.target||card.search||card.hash)return stop('Проверь карту');
  s.started=true;save();lastCard=card.href;lastClick=t;msg('Разыгрываю карту');card.click();return later('Жду ход',230);
 }
 if(!id)return stop('Не вижу номер босса');
 function watchBoss(){
  s.watch=true;save();
  msg('Жду следующего босса · проверка через '+CHECK_SEC+' с');
  clearTimeout(job);
  job=setTimeout(()=>guarded(()=>{
   if(!read().on)return stop('Ожидание завершено');
   if(document.hidden)return later('Вкладка в фоне',500);
   location.assign('/urfin/');
  }),CHECK_SEC*1000);
 }
 if(s.watch)return watchBoss();
 const box=document.querySelector('.rmsg .ml70.small.c_da');
 const h=box&&hp(label(box));
 if(h>0){
  if(!s.samples||h>s.samples.at(-1)?.h)s.samples=[];
  s.samples.push({t,h});s.samples=s.samples.filter(x=>t-x.t<60000);save();
 }
 const auto=links.find(a=>/^\/urfin\/auto\/[\w-]+\/$/.test(a.pathname)&&label(a).startsWith('Пройти сразу за'));
 function price(a,re){
  const m=label(a).match(re);
  return m&&a.querySelector('img[src="/img/ico16-gold.png"]')?+m[1]:NaN;
 }
 function buy(a,cost,verb){
  if(!permitted(id,verb,cost,spent))return stop('Цена вне лимита или не видна');
  s.pending={cost,verb,id,time:t,path:a.pathname};s.started=true;click(a);
 }
 const start=links.find(a=>a.pathname==='/urfin/start/'&&/^Напасть(?: сразу за|$)/.test(label(a)));
 const c=auto?price(auto,/^Пройти сразу за\s*(\d+)$/):NaN;
 if(auto&&!Number.isFinite(c))return stop('Не вижу цену автобоя');
 const free=start&&label(start)==='Напасть'&&!start.querySelector('img');
 const cost=free?0:start?price(start,/^Напасть сразу за\s*(\d+)$/):NaN;
 const lag=nav?Math.max(0,(nav.responseStart-nav.requestStart)/1000):0;
 const plan=planFight(h>0?s.samples:[],cost,c,lag,id,spent);
 delete s.plan;forecast.textContent='';
 if(plan.mode==='measure'&&(s.checks||0)<2){
  s.checks=(s.checks||0)+1;save();
  msg('HP '+h+' · через 2 с замер '+(s.checks+1)+' из 3');
  clearTimeout(job);
  job=setTimeout(()=>guarded(()=>{
   if(!read().on||document.hidden)return stop('Замер отменён');
   location.assign('/urfin/');
  }),2000);
  return;
 }
 s.checks=0;
 if(plan.mode!=='normal'){
  if(plan.mode==='auto'){
   s.plan='№'+id+' · автобой '+c+' · с этой атакой '+(spent+c)+'/'+BOSS_BUDGET;
   return buy(auto,c,'пройти');
  }
  return watchBoss();
 }
 s.plan='№'+id+' · по времени ≈ '+plan.count+' · обычный бой '+cost+' · с этой атакой '+(spent+cost)+'/'+BOSS_BUDGET;
 if(free){s.started=true;return click(start)}
 buy(start,cost,'напасть');
}
if(s.on)run();else msg('Готов · нажми Пуск');
})();
