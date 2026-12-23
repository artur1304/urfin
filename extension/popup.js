'use strict';
const api=globalThis.browser||chrome;
const get=id=>document.getElementById(id);
get('version').textContent='v'+api.runtime.getManifest().version;
async function init(){
 const [tab]=await api.tabs.query({active:true,currentWindow:true});
 const send=cmd=>api.tabs.sendMessage(tab.id,{cmd},{frameId:0});
 const status=await send('status');
 if(!status)return;
 get('status').textContent=status;
 for(const id of ['settings','stop']){
  get(id).disabled=false;
  get(id).onclick=async()=>{
   try{await send(id);window.close()}
   catch{get('status').textContent='Вкладка изменилась. Откройте панель заново.'}
  };
 }
}
init().catch(()=>{});
