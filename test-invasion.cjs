const vm=require('node:vm'),assert=require('node:assert/strict');
const code=require('node:fs').readFileSync('Urfin.user.js','utf8');
let t=1000,tick,url,message={},timer={innerText:'34 м 11 с',getClientRects:()=>[1]};
const nodes={'#status':message};
const el={style:{},offsetWidth:312,offsetHeight:220,offsetLeft:0,offsetTop:0,attachShadow(){return this},
 querySelector:q=>nodes[q]??={style:{},setAttribute(){},setPointerCapture(){},addEventListener(){}}};
const body={append(){},innerText:'Армии Урфина разбиты! До нашествия'};
const store={'urfin20.v20':'{"on":true,"id":"24","watch":true}','urfin.spent.24':'80'};
let hpBox=null,links=[],clicks=0;
const shared={};
const link=(innerText,pathname)=>({innerText,pathname,origin:'mock',getClientRects:()=>[1],closest:()=>null,querySelector:()=>innerText==='Напасть'?null:true,click:()=>clicks++});
const load=()=>vm.runInNewContext(code,{innerWidth:900,innerHeight:700,ResizeObserver:class{observe(){}},Date:{now:()=>t},performance:{getEntriesByType:()=>[]},
 document:{body,createElement:()=>el,querySelectorAll:q=>q==='a[href]'?links:[],querySelector:q=>q==='#time_till_next_invasion'?timer:q.includes('.rmsg')?hpBox:null},
 sessionStorage:{setItem:(k,v)=>store[k]=v,getItem:k=>store[k]??null,removeItem:k=>delete store[k]},
 addEventListener(){},setTimeout:f=>tick=f,clearTimeout(){},navigator:{locks:{request:(key,fn)=>{fn();return Promise.resolve()}}},
 localStorage:{getItem:k=>shared[k]??null,setItem:(k,v)=>shared[k]=v,removeItem:k=>delete shared[k]},
 getComputedStyle:()=>({visibility:'visible'}),location:{origin:'mock',assign:x=>url=x}});
load();assert.match(message.textContent,/34 м 11 с/);assert.equal(store['urfin.spent.24'],undefined);
t+=2050000;timer.innerText='1 с';tick();assert.equal(url,undefined);
t+=1000;timer=null;tick();assert.equal(url,'/urfin/');
body.innerText='Босс 1 из 24';load();assert.equal(JSON.parse(store['urfin20.v20']).id,'1');
body.innerText='Неизвестная страница';load();assert.equal(message.textContent,'Не вижу номер босса');
console.log('OK');
const state=()=>JSON.parse(store['urfin20.v20']);
function page(text,anchors=[],data){
 if(data)store['urfin20.v20']=JSON.stringify({on:true,...data});
 links=anchors;body.innerText=text;load();
}
const seven='Босс 7 из 24 ';
const start=link('Напасть сразу за 10','/urfin/start/');
page(seven,[start],{id:'4',watch:true,attempts:3});
assert.equal(state().pending.cost,10);
page('Босс 9 из 24');assert(!state().on);
page(seven,[start],{id:'7',watch:true});
shared['urfin.spent.7']='85';
const yes=link('Да!','/urfin/start/confirmed/');
page(seven+'Потратить 10, чтобы напасть сейчас?',[yes]);
assert(!state().on);assert.equal(clicks,2);
shared['urfin.spent.7']='30';
page(seven+'Вы нападали 3 раза',[start,link('Пройти сразу за 40','/urfin/auto/x/')],{id:'7'});
assert.equal(state().pending.verb,'напасть');
page(seven+'Потратить 10, чтобы напасть сейчас?',[yes]);
assert.equal(shared['urfin.spent.7'],'40');
t+=32000;
const next=link('Далее','/urfin/');
page('Результаты',[next]);assert.equal(store['urfin.duration'],'32');
const before=clicks;page('Результаты',[next]);assert.equal(clicks,before);assert(!state().on);
page('Армии Урфина разбиты!',[],{between:true,retries:5});
url=null;t+=5000;tick();assert.equal(url,'/urfin/');
console.log('Transitions OK');
shared['urfin.spent.7']='0';
const choices=[link('Напасть','/urfin/start/'),link('Пройти сразу за 10','/urfin/auto/x/')];
const baseline=clicks;
hpBox={innerText:'162 из 200'};
store['urfin.duration']='50';
page(seven,choices,{id:'7'});assert.equal(clicks,baseline);
assert.match(message.textContent,/замер 2/);
t+=2000;hpBox.innerText='160 из 200';page(seven,choices);
assert.equal(state().pending.verb,'пройти');
assert.match(state().plan,/4 авто \+ 3 обычн/);
page(seven,choices,{id:'7'});t+=2000;page(seven,choices);
assert.match(message.textContent,/замер 3/);
t+=2000;page(seven,choices);assert(state().manualAt);
assert.equal(clicks,baseline+2);
console.log('HP OK');

const header=nodes.header;
header.onpointerdown({pointerId:1,button:0,clientX:12,clientY:12});
header.onpointermove({pointerId:1,clientX:144,clientY:108});
header.onlostpointercapture();
assert.equal(el.style.left,'132px');assert.equal(el.style.top,'96px');
nodes['#fold'].onclick();assert(nodes.main.hidden);
page(seven,[],{id:'7'});
assert.equal(el.style.left,'132px');assert(nodes.main.hidden);
header.ondblclick({target:header});assert(!nodes.main.hidden);assert.equal(el.style.left,'580px');
console.log('Panel OK');
shared['urfin.spent.7']='40';
nodes['#settings'].onclick();assert(!state().on);
assert(!nodes['#editor'].hidden);
nodes['#opt0'].value='';nodes['#save'].onclick();assert(nodes['#notice'].textContent);
nodes['#opt0'].value='10';nodes['#opt1'].value='45';nodes['#save'].onclick();
assert(nodes['#editor'].hidden);assert.equal(shared['urfin.spent.7'],'40');
page(seven,[start],{id:'7'});assert(!state().pending);
nodes['#settings'].onclick();assert.equal(nodes['#opt0'].value,'10');
assert.equal(nodes['#opt2'].value,'10');assert.equal(nodes['#opt1'].value,'45');
nodes['#defaults'].onclick();assert.equal(nodes['#opt0'].value,'20');
nodes['#cancel'].onclick();nodes['#settings'].onclick();assert.equal(nodes['#opt0'].value,'10');
nodes['#opt0'].value='0';nodes['#save'].onclick();
page(seven,[start],{id:'7'});assert(!state().pending);
console.log('Settings OK');
