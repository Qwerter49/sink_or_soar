// time and bytes of opening the page and one second of menu, phone profile
const t0=process.hrtime.bigint();
const P=require('../tests/page.cjs').open({root:process.argv[2],phone:true,saved:{world:'lookout',mode:'free',flights:1}});
const t1=process.hrtime.bigint();
(async()=>{await P.wait(5);const t2=process.hrtime.bigint();const h=process.memoryUsage();global.gc&&gc();
console.log('MEASURE',process.argv[2],JSON.stringify({files:P.start.files,bytes:P.start.bytes,openMs:Number(t1-t0)/1e6|0,menu5sMs:Number(t2-t1)/1e6|0,frames:P.frames,draws:P.draws,heapMB:process.memoryUsage().heapUsed/1e6|0,extMB:process.memoryUsage().arrayBuffers/1e6|0,errors:P.errors}));
if(process.argv[3]){const a=process.hrtime.bigint();await P.click('#btnFlyLast');await P.wait(20,"state==='ready'");console.log('LAUNCH ms',Number(process.hrtime.bigint()-a)/1e6|0,P.net.bytes)}
process.exit(0)})();
