// Эти команды доступны только собственным страницам расширения.
const api=globalThis.browser||chrome;
api.runtime.onMessage.addListener((request,sender,reply)=>{
 if(sender.id!==api.runtime.id)return;
 if(request.cmd==='stop'){edit(false);stop()}
 else if(request.cmd==='settings')edit(true);
 else if(request.cmd!=='status')return;
 reply(ui('em').textContent+' · '+ui('#status').textContent+' · до '+MAX_GOLD+' за атаку, '+BOSS_BUDGET+' на босса');
});
