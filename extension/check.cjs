const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const dist=process.argv[2]||'dist';
for(const target of ['chromium','firefox','safari']){
 const folder=dist+'/'+target+'/';
 const manifest=JSON.parse(fs.readFileSync(folder+'manifest.json'));
 assert.deepEqual(manifest.content_scripts[0].matches,['https://elem.mobi/urfin/*']);
 const code=fs.readFileSync(folder+'urfin.js','utf8');
 assert(!code.includes('127.0.0.1'));
 new vm.Script(code);new vm.Script(fs.readFileSync(folder+'popup.js','utf8'));
 let handler;
 const api={runtime:{id:'mock',onMessage:{addListener:fn=>handler=fn}}};
 const harness=fs.readFileSync('test-invasion.cjs','utf8')
 .replace(/^const code=.*$/m,'const code=extensionCode;')
 .replace('4 авто',code.includes('BOSS_BUDGET = 60')?'3 авто':'4 авто')
 .replaceAll('urfin20.v20','urfin.extension.v21')
 .replace('code,{innerWidth','code,{browser:api,innerWidth')
 .replace('document:{body','document:{getElementById:()=>null,body');
 const nodes=Function('require','extensionCode','api',harness+'\nreturn nodes')(require,code,api);
 handler({cmd:'settings'},{id:'mock'},()=>{});
 assert(!nodes['#editor'].hidden);
 handler({cmd:'stop'},{id:'mock'},()=>{});
 assert(nodes['#editor'].hidden);
 console.log(target,'OK');
}
