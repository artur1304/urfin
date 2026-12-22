const vm=require('node:vm'),assert=require('node:assert/strict');
const code=require('node:fs').readFileSync('Urfin.user.js','utf8');
let t=1000,tick,url,message={},timer={innerText:'34 м 11 с',getClientRects:()=>[1]};
const el={style:{},addEventListener(){},insertBefore(){},lastChild:{addEventListener(){}},querySelector:q=>q==='div'?message:el};
const body={append(){},innerText:'Армии Урфина разбиты! До нашествия'};
const store={'urfin20.v17':'{"on":true,"id":"24","watch":true}','urfin.spent.24':'80'};
let links=[],clicks=0;
const shared={};
const link=(innerText,pathname)=>({innerText,pathname,origin:'mock',getClientRects:()=>[1],closest:()=>null,querySelector:()=>innerText==='Напасть'?null:true,click:()=>clicks++});
const load=()=>vm.runInNewContext(code,{Date:{now:()=>t},performance:{getEntriesByType:()=>[]},
 document:{body,createElement:()=>el,querySelectorAll:q=>q==='a[href]'?links:[],querySelector:q=>q==='#time_till_next_invasion'?timer:null},
 sessionStorage:{setItem:(k,v)=>store[k]=v,getItem:k=>store[k]??null,removeItem:k=>delete store[k]},
 addEventListener(){},setTimeout:f=>tick=f,clearTimeout(){},navigator:{locks:{request:(key,fn)=>{fn();return Promise.resolve()}}},
 localStorage:{getItem:k=>shared[k]??null,setItem:(k,v)=>shared[k]=v,removeItem:k=>delete shared[k]},
 getComputedStyle:()=>({visibility:'visible'}),location:{origin:'mock',assign:x=>url=x}});
load();assert.match(message.textContent,/34 м 11 с/);assert.equal(store['urfin.spent.24'],undefined);
t+=2050000;timer.innerText='1 с';tick();assert.equal(url,undefined);
t+=1000;timer=null;tick();assert.equal(url,'/urfin/');
body.innerText='Босс 1 из 24';load();assert.equal(JSON.parse(store['urfin20.v17']).id,'1');
body.innerText='Неизвестная страница';load();assert.equal(message.textContent,'Не вижу номер босса');
console.log('OK');
const state=()=>JSON.parse(store['urfin20.v17']);
function page(text,anchors=[],data){
 if(data)store['urfin20.v17']=JSON.stringify({on:true,...data});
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
page(seven+'Вы нападали 3 раза',[start,link('Пройти сразу за 20','/urfin/auto/x/')],{id:'7'});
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
