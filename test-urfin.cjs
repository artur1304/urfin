const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('Urfin.user.js','utf8');
const {planFight:plan,bossId,permitted}=Function(src.slice(src.indexOf('const MAX_GOLD'),src.indexOf('const key='))+'return {planFight,bossId,permitted}')();
const sample=n=>[{t:0,h:n+2},{t:2000,h:n}];
for(let i=1;i<=24;i++){
 const id=bossId('Босс '+i+' из 24');
 assert.equal(id,String(i));
 assert.equal(plan([],0,10,5,id,0).mode,i<7?'auto':'measure');
 assert.equal(plan(sample(120),0,10,5,id,0).mode,i<7?'auto':'normal');
 assert.equal(plan(sample(120),20,40,5,id,0).mode,i<7?'wait':'normal');
 assert.equal(plan(sample(10),10,20,0,id,0).mode,'auto');
 assert.equal(plan(sample(51),5,10,5,id,0).mode,'auto');
 for(const verb of ['напасть','пройти']){
  assert(!permitted(id,verb,20,71));
  assert(!permitted(id,verb,40,0));
 }
}
assert.equal(bossId('Босс 25 из 24'),undefined);
assert.equal(plan(sample(120),10,40,0,'23',0,3).count,2);
assert.equal(plan([{t:0,h:10}],0,10,0,'7',0).mode,'measure');
for(const id of ['6','7']){
 let spent=0,n=0;
 for(const [normal,auto] of [[0,10],[5,10],[5,10],...Array(3).fill([10,20]),...Array(4).fill([20,40]),[50,100]]){
 const mode=plan(sample(150),normal,auto,0,id,spent).mode;
 if(mode==='wait')break;
 spent+=mode==='auto'?auto:normal;n++;
 }
 assert.deepEqual([n,spent],id==='6'?[6,90]:[8,80]);
}
console.log('OK');
assert.equal(plan(sample(600),0,10,0,'7',0,0).count,8);
assert.equal(plan(sample(600),0,10,0,'7',0,0).cost,80);
assert.equal(plan(sample(120),10,40,0,'7',0,3,30).count,4);
assert.equal(plan(sample(120),10,40,0,'7',0,3,70).count,1);
for(const samples of [[],sample(1),sample(120),[{t:0,h:20},{t:4000,h:20}]]){
 assert.equal(plan(samples,10,40,5,'7',30,3).mode,'normal');
 assert.equal(plan(samples,20,40,5,'7',80,8).mode,'wait');
}
for(const [seconds,quick,regular,cost] of [[160,4,3,90],[110,4,2,70],[60,5,1,80],[12,6,0,90],[600,0,8,80]]){
 const r=plan(sample(seconds),0,10,0,'7',0,0,50);
 assert.deepEqual([r.quick,r.count-r.quick,r.cost],[quick,regular,cost]);
}
for(let remaining=0;remaining<=90;remaining+=5){
 for(let sec=1;sec<=500;sec+=7){
  const r=plan(sample(sec),5,10,3,'7',90-remaining,1,50);
  if(r.count)assert(r.cost<=remaining);
  if(remaining>=5)assert.notEqual(r.mode,'wait');
 }
}
console.log('Series OK');
