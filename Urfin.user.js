// ==UserScript==
// @name Урфин · автономная версия
// @version 0.23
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
let MAX_GOLD = 20;       // Золото за одну атаку. 0 — только бесплатные
let ECON_FROM = 7;       // До этого номера — только автобой
let BOSS_BUDGET = 90;    // Максимум золота на босса во вкладках профиля
let ECON_AUTO = MAX_GOLD;      // Максимум за автобой в экономном режиме
let MIN_BOSS_SEC = 50;   // Начальная оценка длительности обычного боя
let CHECK_SEC = 5;       // Через сколько секунд проверять смену босса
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
const key='urfin20.v23', now=Date.now(), read=()=>JSON.parse(sessionStorage.getItem(key)||'{}');
let CLICK_MS=800,TURBO=0;
const clickKey='urfin.lastActionAt';
function gameClick(link){
 localStorage.setItem(clickKey,String(Date.now()));
 link.click();
}
const fields=[
 ['За атаку',0,500],['На босса',0,999999],['Автобой в экономном режиме',0,500],
 ['Экономный режим с босса',1,25],['Обычный бой, с',1,300],['Проверка босса, с',1,3600],
 ['Пауза с №8, мс',250,5000]
];
const defaults=[MAX_GOLD,BOSS_BUDGET,ECON_AUTO,ECON_FROM,MIN_BOSS_SEC,CHECK_SEC,CLICK_MS,TURBO];
const settingsKey='urfin.settings.public';
function validate(values){
 if(!Array.isArray(values)||values.length!==fields.length+1||![0,1].includes(values[7]))return 'Неверный формат настроек';
 for(const [i,[name,min,max]] of fields.entries()){
  if(!Number.isSafeInteger(values[i])||values[i]<min||values[i]>max)
   return name+' · целое число от '+min+' до '+max;
 }
 return '';
}
function applySettings(values){
 [MAX_GOLD,BOSS_BUDGET,ECON_AUTO,ECON_FROM,MIN_BOSS_SEC,CHECK_SEC,CLICK_MS,TURBO]=values;
 ECON_AUTO=Math.min(ECON_AUTO,MAX_GOLD);
}
let prefs=defaults,invalidPrefs=false;
try{
 const raw=localStorage.getItem(settingsKey);
 if(raw!==null)prefs=JSON.parse(raw);
 if(Array.isArray(prefs)&&[6,7].includes(prefs.length)){
  if(prefs.length===6)prefs.push(CLICK_MS);
  prefs.push(0);
  if(!validate(prefs))localStorage.setItem(settingsKey,JSON.stringify(prefs));
 }
 if(validate(prefs))throw Error();
 applySettings(prefs);
}catch{invalidPrefs=true;prefs=defaults}
let dealAt=0, waitSince=0, throttleAt=null;
let s=read(), busy=false, job, deadline, lastCard='', lastClick=0;
const save=()=>sessionStorage.setItem(key,JSON.stringify(s));
const host=document.createElement('aside');
host.style.cssText='all:initial;position:fixed;z-index:2147483647;right:12px;bottom:12px;width:min(312px,calc(100vw - 16px));';
const panel=host.attachShadow({mode:'closed'});
panel.innerHTML=`
<style>
*{box-sizing:border-box}
section{--lime:#c1fa58;--line:#33363f;color:#eff2f7;background:#12141a;border:1px solid #40444e;border-radius:14px;box-shadow:0 15px 42px #0009;overflow:auto;max-height:calc(100vh - 16px);font:14px/1.4 system-ui;text-align:left}
header,footer,.row{display:flex;align-items:center;gap:9px}
header{gap:7px;background:linear-gradient(110deg,#252a32,#181a21);padding:12px 14px;border-bottom:1px solid var(--line);touch-action:none;user-select:none;cursor:grab}
header:active{cursor:grabbing}
svg{color:var(--lime);flex:none}
strong{letter-spacing:1.5px;font:italic 900 18px system-ui}
small,em,label,kbd{font:600 11px/1.4 ui-monospace,monospace;color:#a7afc0}
em{white-space:nowrap;font-size:10px;margin-left:auto;color:var(--lime);letter-spacing:.5px}
button{border:0;border-radius:8px;font:700 13px system-ui;color:#eef0f5;background:#292d36;cursor:pointer}
button:hover{filter:brightness(1.16)}button:focus-visible{outline:2px solid white}
#github{display:grid;place-items:center;width:26px;height:26px;border-radius:7px;background:#292d36}
#github svg{color:#d7dfed}
#github:hover svg{color:var(--lime)}
@media(max-width:320px){header{gap:5px;padding:10px 8px}header small{display:none}}
#fold{width:26px;height:26px;font-size:18px}
main{padding:14px 15px 0}
.row{justify-content:space-between}
label{letter-spacing:1px}
b{font-size:16px;font-variant-numeric:tabular-nums}
#spent{color:var(--lime)}
.track{background:#30333c;height:5px;border-radius:6px;margin:9px 0}
#bar{height:100%;background:var(--lime);border-radius:6px}
#status{margin-top:14px;border-left:3px solid var(--lime);padding:9px 10px;background:#20232b;border-radius:2px 7px 7px 2px;overflow-wrap:anywhere}
#plan{font-size:12px;color:#bec6d4;line-height:1.55}
#plan:not(:empty){margin-top:9px}
footer{padding:14px 15px}
footer button{height:36px;flex:1}
#start{color:#142007;background:var(--lime)}
#start:disabled{color:#a7afc0;background:#20232b;cursor:default}
kbd{border:1px solid #505561;border-radius:4px;padding:1px 4px;margin-left:5px}
[hidden]{display:none!important}
#settings{flex:0 0 39px;font-size:21px;color:var(--lime)}
#editor{padding:0 15px 14px}
#editor label{display:flex;align-items:center;justify-content:space-between;gap:8px;letter-spacing:0;font:500 13px system-ui;color:#e3e7f0;margin:7px 0}
#editor input{color:var(--lime);background:#090c11;border:1px solid #383f49;border-radius:6px;font:600 14px monospace;width:80px;padding:6px;text-align:right}
#editor #turbo{width:18px;height:18px;accent-color:var(--lime)}
#editor input:focus{outline:1px solid var(--lime)}
#editor h4{margin:14px 0 6px;font:700 11px system-ui;letter-spacing:1px;color:#aab4c4}
#editor button{padding:9px 11px}
#editor #save{background:var(--lime);color:#161c0b;flex:1}
#editor #defaults{background:none;color:#bdc7d6;padding:9px 0}
#notice{color:#ffac81;font-size:13px}
#editor small{display:block;line-height:1.5;font:12px system-ui;color:#aeb8c7}
</style>
<section>
<header title="Перетащи панель · двойной щелчок вернёт её в угол">
<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 0v7m0 10v7M0 12h7m10 0h7"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>
<strong>УРФИН</strong><small>v0.23</small><em></em>
<a id="github" href="https://github.com/artur1304/urfin" target="_blank" rel="noopener noreferrer" aria-label="GitHub Урфина" title="Открыть GitHub">
<svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor" style="pointer-events:none"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.65 7.65 0 0 1 8 3.86c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg></a>
<button id="fold" type="button">−</button>
</header>
<main>
<div class="row"><label id="boss"></label><b><span id="spent"></span> / <span id="budget">${BOSS_BUDGET}</span> <small>ЗОЛ.</small></b></div>
<div class="track"><div id="bar"></div></div>
<div class="row"><small>До <span id="limit">${MAX_GOLD}</span> за атаку</small><small id="lag"></small></div>
<div id="status" role="status"></div><div id="plan"></div>
</main>
<div id="editor" hidden>
${fields.map(([name,min,max],i)=>(i===0?'<h4>ЛИМИТЫ · ЗОЛОТО</h4>':i===3?'<small>0 — без трат. Автобой ограничен ценой атаки.</small><h4>ТАКТИКА</h4>':'')+
 '<label>'+name+'<input id="opt'+i+'" type="number" inputmode="numeric" min="'+min+'" max="'+max+'" step="1"></label>').join('')}
<small>1 — экономия с начала, 25 — только автобой.</small>
<label>Турбоавтобой №1–6<input type="checkbox" id="turbo"></label>
<small>Два подтверждения. Возможны две оплаты и пауза 15 с. Резерв на обе атаки сохраняется до конца босса.</small>
<button id="defaults">По умолчанию</button><div id="notice" role="alert"></div>
<div class="row"><button id="cancel">Отмена</button><button id="save">Сохранить</button></div>
</div>
<footer><button id="settings" aria-label="Настройки" title="Настройки · остановить скрипт">⚙</button><button id="start" type="button">Пуск</button><button id="stop" type="button">Стоп <kbd>Esc</kbd></button></footer>
</section>`;
document.body.append(host);
const ui=q=>panel.querySelector(q);
const header=ui('header'),fold=ui('#fold'),startBtn=ui('#start'),forecast=ui('#plan');
const posKey='urfin.panel', nav=performance.getEntriesByType('navigation')[0];
if(nav)ui('#lag').textContent='TTFB '+Math.round(nav.responseStart-nav.requestStart)+' мс';
let pos={},drag=null,armed=false;
try{pos=JSON.parse(localStorage.getItem(posKey))||{}}catch{}
function remember(){try{localStorage.setItem(posKey,JSON.stringify(pos))}catch{}}
function place(){
 const x=Math.max(0,innerWidth-host.offsetWidth-16),y=Math.max(0,innerHeight-host.offsetHeight-16);
 host.style.left=8+Math.min(x,Math.max(0,Number.isFinite(pos.x)?pos.x*x:x))+'px';
 host.style.top=8+Math.min(y,Math.max(0,Number.isFinite(pos.y)?pos.y*y:y))+'px';
 host.style.right=host.style.bottom='auto';
}
function compact(){
 ui('main').hidden=!!pos.fold;
 fold.textContent=pos.fold?'+':'−';
 fold.title=pos.fold?'Развернуть':'Свернуть';
 fold.setAttribute('aria-label',fold.title);
 place();
}
fold.onclick=()=>{if(armed)return;pos.fold=!pos.fold;compact();remember()};
header.ondblclick=e=>{if(e.target!==fold&&e.target!==ui("#github")){pos={};compact();remember()}};
header.onpointerdown=e=>{
 if(e.target===ui("#github")||e.target===fold||e.button!==0||drag)return;
 header.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,x:e.clientX-host.offsetLeft,y:e.clientY-host.offsetTop};
};
header.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return;
 const ratio=(v,max)=>Math.max(0,Math.min(1,v/Math.max(1,max)));
 pos.x=ratio(e.clientX-drag.x-8,innerWidth-host.offsetWidth-16);
 pos.y=ratio(e.clientY-drag.y-8,innerHeight-host.offsetHeight-16);
 place();
};
header.onlostpointercapture=()=>{drag=null;remember()};
compact();
new ResizeObserver(place).observe(host);
addEventListener('resize',place);
forecast.textContent=s.plan||'';
function msg(t){
 const id=s.id||bossId(document.body.innerText);
 const ledger='urfin.spent.'+id;
 const spent=id?Math.max(Number(localStorage.getItem(ledger)||0),Number(sessionStorage.getItem(ledger)||0)):0;
 ui('#boss').textContent=id?'БОСС '+id+' / 24':'БЮДЖЕТ НА БОССА';
 ui('#spent').textContent=String(spent);
 ui('#bar').style.width=Math.min(100,100*spent/Math.max(1,BOSS_BUDGET))+'%';
 ui('#status').textContent=t;
 ui('em').textContent=s.on?'● АКТИВЕН':armed?'ПУСК?':'ОЖИДАНИЕ';
 startBtn.disabled=!!s.on;
 if(!s.on&&pos.fold){pos.fold=false;compact()}
}
function stop(t='Остановлено'){
 forecast.textContent='';
 clearTimeout(job);busy=false;dealAt=waitSince=0;deadline=undefined;lastCard="";lastClick=0;s={};reset();msg(t);save();
}

function reset(){armed=false;startBtn.textContent='Пуск'}
function guarded(fn){
 try{fn()}catch(e){
 clearTimeout(job);busy=false;s={};reset();
 try{sessionStorage.removeItem(key)}catch{}
 msg('Ошибка запуска · '+e.message);
 }
}
const editor=ui('#editor');
function fill(values){
 ui('#turbo').checked=!!values[7];
 values.slice(0,7).forEach((v,i)=>ui('#opt'+i).value=String(v));
 ui('#notice').textContent='';
}
function edit(open){
 editor.hidden=!open;
 ui('footer').hidden=open;
 fold.disabled=open;
 if(open){
  stop('Остановлено для настройки');
  fill(prefs);
  ui('em').textContent='НАСТРОЙКИ';
 }else msg('Настройки закрыты · нажми Пуск');
 compact();
}
ui('#settings').onclick=()=>edit(true);
ui('#cancel').onclick=()=>edit(false);
ui('#defaults').onclick=()=>fill(defaults);
ui('#save').onclick=()=>{
 const values=fields.map((_,i)=>{
  const raw=ui('#opt'+i).value.trim();
  return /^\d+$/.test(raw)?Number(raw):NaN;
 });
 values.push(Number(ui('#turbo').checked));
 const error=validate(values);
 if(error){ui('#notice').textContent=error;return}
 values[2]=Math.min(values[0],values[2]);
 try{
  if(values[4]!==MIN_BOSS_SEC)sessionStorage.removeItem('urfin.duration');
  localStorage.setItem(settingsKey,JSON.stringify(values));
 }catch{ui('#notice').textContent='Не удалось сохранить в браузере';return}
 prefs=values;invalidPrefs=false;applySettings(values);
 ui('#budget').textContent=String(BOSS_BUDGET);
 ui('#limit').textContent=String(MAX_GOLD);
 edit(false);msg('Сохранено · нажми Пуск');
};
addEventListener('storage',e=>{
 if(e.key!==settingsKey&&e.key!==null)return;
 invalidPrefs=true;
 stop('Настройки изменены в другой вкладке · обнови страницу');
});
startBtn.addEventListener('click',e=>{
 e.preventDefault();e.stopPropagation();
 guarded(()=>{
 if(invalidPrefs){msg('Проверь настройки и сохрани их');return}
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
ui('#stop').addEventListener('click',()=>guarded(()=>stop()));
addEventListener('keydown',e=>{if(e.key==='Escape'){if(!editor.hidden)edit(false);stop()}});
addEventListener('pageshow',e=>{if(e.persisted)stop('Возврат по истории')});
const clean=t=>t.replace(/\s+/g,' ').trim();
const label=a=>clean(a.innerText);
const visible=a=>a.getClientRects().length&&getComputedStyle(a).visibility==='visible'&&getComputedStyle(a).pointerEvents!=='none'&&!a.closest('.chide2,[hidden],[inert]');
const later=(t,ms=150)=>{msg(t);clearTimeout(job);job=setTimeout(run,ms)};
function click(a,twice=false){
 if(!visible(a)||!read().on||a.origin!==location.origin||!a.pathname.startsWith('/urfin/')||a.search||a.hash||a.target)return stop('Ссылка не проверена');
 const confirmedHref=a.href;
 busy=true;save();forecast.textContent=s.plan||'';msg(label(a)||'Карта');gameClick(a);
 // Оба клика в одном проходе под блокировкой бюджета. Не повторять по таймеру.
 if(twice&&read().on&&a.isConnected&&visible(a)&&a.href===confirmedHref&&
    !document.hidden&&!document.querySelector('#thtm')&&!document.querySelector('#gotomainpage_btn'))
  gameClick(a);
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
 const saved=localStorage.getItem(settingsKey);
 if(invalidPrefs||(saved||JSON.stringify(defaults))!==JSON.stringify(prefs))return stop('Настройки изменились · обнови страницу');
 if(document.hidden)return later('Вкладка в фоне',400);
 const links=[...document.querySelectorAll('a[href]')].filter(visible);
 const find=(path,name)=>links.find(a=>a.pathname===path&&label(a)===name);
 const body=clean(document.body.innerText);
 const throttle=document.querySelector('#thtm');
 const gate=document.querySelector('#gotomainpage_btn');
 if(gate||throttle){
  if(s.pending||links.some(a=>label(a)==='Да!'))return stop('Ограничение при оплате · проверь бой');
  if(s.throttleRetried)return stop('Повторное ограничение · увеличь паузу в настройках');
  throttleAt??=t;
  const elapsed=t-throttleAt;
  const value=throttle?.textContent.trim()||'';
  if(elapsed>60000)return stop('Проверь страницу ограничения');
  if(elapsed<15000||value&&value!=='0')
   return later('Пауза игры · '+Math.max(Math.ceil((15000-elapsed)/1000),Number(value)||0)+' с',500);
  const refresh=gate?.querySelector('a[href]');
  if(!refresh||!visible(refresh))return later('Жду кнопку обновления',500);
  if(label(refresh)!=='Обновить'||refresh.pathname!=='/urfin/battle/')
   return stop('Неизвестная кнопка после паузы');
  s.throttleRetried=true;
  return click(refresh);
 }
 throttleAt=null;
 delete s.throttleRetried;
 const ids=new Set([...document.querySelectorAll('.end > .txt.c_99')]
  .filter(a=>a.getClientRects().length).map(a=>bossId(label(a))).filter(Boolean));
 if(ids.size>1)return stop('Несколько номеров босса');
 const id=[...ids][0]||bossId(body);
 if(id&&s.pending&&id!==s.pending.id)return stop('Проверь смену босса');
 // Ждём до выбора действия и резервирования золота. После паузы заново читаем страницу.
 if(Number(id||s.id)>=8){
  const elapsed=t-Number(localStorage.getItem(clickKey)??-Infinity);
  if(elapsed>=0&&elapsed<CLICK_MS)
   return later('Пауза · '+(CLICK_MS-elapsed)+' мс',CLICK_MS-elapsed);
 }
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
  const n=p.done;
  const twice=TURBO===1 && +id>=1 && +id<=6 && p.verb==='пройти' &&
   path===p.path+'confirmed/' && Number.isSafeInteger(n) && n>=0 && n<45 &&
   tariff(n+1)[1]===p.cost && tariff(n+2)[1]===p.cost &&
   permitted(id,p.verb,p.cost,spent+p.cost);
  const reserve=p.cost*(twice?2:1);
  if(twice)s.plan='Турбо · резерв '+reserve+' · '+(spent+reserve)+'/'+BOSS_BUDGET;
  localStorage.setItem(ledger,String(spent+reserve));
  if(p.verb==='напасть')s.manualAt=p.time;
  s.attempts=(s.attempts||0)+1;
  delete s.pending;return click(yes[0],twice);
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
  s.started=true;save();lastCard=card.href;lastClick=t;msg('Разыгрываю карту');gameClick(card);return later('Жду ход',230);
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
  s.pending={cost,verb,id,time:t,path:a.pathname,done:previous||free?done:null};s.started=true;click(a);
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
if(invalidPrefs)stop('Проверь настройки и сохрани их');else if(s.on)run();else msg('Готов · нажми Пуск');
})();
