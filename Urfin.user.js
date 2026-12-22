// ==UserScript==
// @name Урфин · автономная версия
// @version 0.18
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
const BOSS_BUDGET = 90;    // Максимум золота на босса во вкладках профиля
const ECON_AUTO = MAX_GOLD;      // Максимум за автобой в экономном режиме
const MIN_BOSS_SEC = 50;   // Начальная оценка длительности обычного боя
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
// Номер атаки начинается с единицы. Таблица нужна только для прогноза.
function tariff(n){
 return n===1?[0,10]:n<=3?[5,10]:n<=6?[10,20]:n<=10?[20,40]:
        n<=15?[50,100]:n<=25?[100,150]:n<=45?[100,300]:[100,500];
}
function lifeEstimate(samples){
 const last=samples.at(-1);
 if(!last||last.h<=0)return null;
 let rate=0;
 for(const x of samples){
  const dt=(last.t-x.t)/1000;
  if(dt>=1)rate=Math.max(rate,(x.h-last.h)/dt);
 }
 return rate>0?{rate,left:last.h/rate}:null;
}
function planFight(samples,normal,auto,lag,id,spent,done,duration,checks=0){
 const fast=permitted(id,'пройти',auto,spent);
 const manual=+id>=ECON_FROM&&(normal===0||permitted(id,'напасть',normal,spent));
 if(!manual&&!fast)return {mode:'wait',count:0};
 const life=lifeEstimate(samples);
 // Замеры нужны только тогда, когда они могут изменить выбор режима.
 if(manual&&fast&&!life&&checks<2)return {mode:'measure',count:0};
 const fallback=manual&&(!fast||!life||normal<=auto)?'normal':'auto';
 const single=mode=>({mode,count:1,quick:Number(mode==='auto'),cost:mode==='auto'?auto:normal,life});
 if(!life&&+id>=ECON_FROM)return single(fallback);
 const horizon=Number.isSafeInteger(done)&&done>=0?50:1;
 const normalTime=Math.max(1,duration||MIN_BOSS_SEC)+lag;
 const autoTime=1+3*lag;
 const available=life?Math.max(0,life.left-lag):Infinity;
 let best=null;
 // Перебираем длину начальной серии автобоёв, затем только обычные бои.
 for(let prefix=0;prefix<=horizon;prefix++){
  if(prefix&&!fast)break;
  let cost=0;
  for(let i=0;i<horizon;i++){
   const q=i<prefix;
   if(!q&&+id<ECON_FROM)break;
   const price=(i?tariff(done+i+1):[normal,auto])[Number(q)];
   if(!(price===0&&!q)&&!permitted(id,q?'пройти':'напасть',price,spent+cost))break;
   const count=i+1, quick=Math.min(prefix,count);
   if((count-quick)*normalTime+quick*autoTime>available)break;
   cost+=price;
   if(!best||count>best.count||count===best.count&&cost<best.cost)
    best={mode:quick?'auto':'normal',count,cost,quick,life};
  }
 }
 // Даже если времени мало, после серии остаётся попытка обычного боя.
 return best||{...single(fast?'auto':'normal'),risk:true};
}
const key='urfin20.v18', now=Date.now(), read=()=>JSON.parse(sessionStorage.getItem(key)||'{}');
let dealAt=0, waitSince=0;
let s=read(), busy=false, job, deadline, lastCard='', lastClick=0;
const save=()=>sessionStorage.setItem(key,JSON.stringify(s));
const panel=document.createElement('aside');
panel.style.cssText='position:fixed;right:6px;bottom:6px;z-index:2147483647;background:#102033;color:white;padding:12px;border-radius:12px;font:14px/1.6 system-ui;width:220px';
panel.innerHTML='<b>Урфин 0.18 · до '+MAX_GOLD+' за атаку</b><div></div><small></small><br><button type="button">Пуск</button> <button type="button">Стоп · Esc</button>';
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
 msg('До '+MAX_GOLD+' золота за атаку. До '+BOSS_BUDGET+' на босса во вкладках профиля. Продолжит и в следующих нашествиях с новым бюджетом. Стоп — Esc.');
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
function run(){
 if(!s.on)return;
 // Проверку и резервирование бюджета во всех вкладках выполняем по очереди.
 navigator.locks.request('urfin.budget',()=>guarded(step))
  .catch(()=>stop('Нет доступа к общему бюджету'));
}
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
   for(let n=1;n<=24;n++){
    localStorage.removeItem('urfin.spent.'+n);
    sessionStorage.removeItem('urfin.spent.'+n);
   }
  }
  const str=invasion?label(invasion):'';
  const seconds=bossSeconds(str);
  if(seconds!==null)deadline??=t+seconds*1000;
  if(seconds!==0&&deadline>t){
   return later('До нашествия · '+(str||Math.ceil((deadline-t)/1000)+' с'),Math.min(1000,deadline-t));
  }
  if(deadline===undefined&&str)return stop('Неясный таймер нашествия · '+str.slice(0,40));

  if((s.retries||deadline===undefined)&&!s.retryAt){
   s.retryAt=t+CHECK_SEC*1000;save();
  }
  if(s.retryAt>t)return later('Жду начала нашествия',s.retryAt-t);
  delete s.retryAt;s.retries++;save();
  return location.assign('/urfin/');
 }
 if(s.between){s={on:true};deadline=undefined;save()}
 const ledger='urfin.spent.'+id;
 const spent=Math.max(Number(localStorage.getItem(ledger)||0),Number(sessionStorage.getItem(ledger)||0));
 if(id&&sessionStorage.getItem(ledger)!==null){
  localStorage.setItem(ledger,String(spent));sessionStorage.removeItem(ledger);
 }
 if(id&&s.id&&id!==s.id){
  if(s.pending||Number(id)<=Number(s.id))return stop('Проверь смену босса');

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
  if(!a||(s.refreshed||0)>=3)return stop('Проверь обновление');
  s.refreshed=(s.refreshed||0)+1;return click(a);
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
  localStorage.setItem(ledger,String(spent+p.cost));
  if(p.verb==='напасть')s.manualAt=p.time;
  s.attempts=(s.attempts||0)+1;
  delete s.pending;return click(yes[0]);
 }
 if(links.some(a=>label(a)==='Да!'))return stop('Чужое подтверждение');
 const next=find('/urfin/','Далее');
 if(next&&s.started){
  if(s.returning)return stop('Повторная страница результата боя');
  s.returning=true;
  if(s.manualAt){
   const elapsed=(t-s.manualAt)/1000;
   if(elapsed>=1&&elapsed<=300){
    const old=Number(sessionStorage.getItem('urfin.duration'));
    sessionStorage.setItem('urfin.duration',String(old?0.6*old+0.4*elapsed:elapsed));
   }
   delete s.manualAt;
  }
  return click(next);
 }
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
  msg('Проверю доступные атаки через '+CHECK_SEC+' с');
  clearTimeout(job);
  job=setTimeout(()=>guarded(()=>{
   if(!read().on)return stop('Ожидание завершено');
   if(document.hidden)return later('Вкладка в фоне',500);
   location.assign('/urfin/');
  }),CHECK_SEC*1000);
 }
 delete s.watch;delete s.returning;delete s.refreshed;
 delete s.started;delete s.manualAt;save();
 const box=document.querySelector('.rmsg .ml70.small.c_da');
 const h=box&&hp(label(box));
 if(h>0){
  if(!s.samples||h>s.samples.at(-1)?.h)s.samples=[];
  s.samples.push({t,h});s.samples=s.samples.filter(x=>t-x.t<60000);save();
 }else delete s.samples;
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
 if(auto&&!Number.isFinite(c)&&+id<ECON_FROM)return stop('Не вижу цену автобоя');
 const free=start&&label(start)==='Напасть'&&!start.querySelector('img');
 const cost=free?0:start?price(start,/^Напасть сразу за\s*(\d+)$/):NaN;
 const lag=nav?Math.max(0,(nav.responseStart-nav.requestStart)/1000):0;
 const previous=body.match(/Вы нападали\s+(\d+)\s+раз/i);
 const done=previous?Number(previous[1]):free?0:s.attempts;
 if(previous||free)s.attempts=done;
 const duration=Number(sessionStorage.getItem('urfin.duration'))||MIN_BOSS_SEC;
 const plan=planFight(h>0?s.samples:[],cost,c,lag,id,spent,done,duration,s.checks||0);
 delete s.plan;forecast.textContent='';
 if(plan.mode==='measure'){
  s.checks=(s.checks||0)+1;save();
  msg('№'+id+' · HP '+(h||'не видно')+' · замер '+(s.checks+1)+' через 2 с');
  clearTimeout(job);
  job=setTimeout(()=>guarded(()=>{
   if(!read().on)return stop();
   if(document.hidden){delete s.checks;save();return later('Вкладка в фоне',500)}
   location.assign('/urfin/');
  }),2000);
  return;
 }
 delete s.checks;
 const life=plan.life;
 const timing=life?'HP '+h+' · −'+Math.round(life.rate)+'/с · осталось ≈ '+Math.ceil(life.left)+' с':
  +id<ECON_FROM?'Только автобой':'Нет прогноза HP';
 const estimate=' · '+timing+' · бой ≈ '+Math.round(duration)+' с'+
  (plan.risk?' · риск не успеть':' · план '+plan.quick+' авто + '+(plan.count-plan.quick)+' обычн. за '+plan.cost+' зол.');
 if(plan.mode!=='normal'){
  if(plan.mode==='auto'){
   s.plan='№'+id+' · автобой '+c+' · с этой атакой '+(spent+c)+'/'+BOSS_BUDGET+estimate;
   return buy(auto,c,'пройти');
  }
  return watchBoss();
 }
 s.plan='№'+id+' · обычный бой '+cost+' · с этой атакой '+(spent+cost)+'/'+BOSS_BUDGET+estimate;
 if(free){s.manualAt=t;s.attempts=1;s.started=true;return click(start)}
 buy(start,cost,'напасть');
}
if(s.on)run();else msg('Готов · нажми Пуск');
})();
