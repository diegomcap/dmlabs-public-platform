// End-to-end smoke: trusted ephemeral GitHub Actions runner ONLY.
// Compose must run with BROKER_LOCAL_DEV=1 and SANDBOX_RUNTIME=runc.
// This test never publishes a terminal or provisions cloud resources.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import { randomBytes } from 'node:crypto';

const origin = 'http://127.0.0.1:8787';
const password = process.env.LOCAL_GATEWAY_PASSWORD;
if (!password || password.length < 24 || !process.env.CI) throw Error('This smoke test requires CI and local test credentials');
const sleep = ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function retry(label, callback, attempts=24) {
  let last;
  for (let i=0;i<attempts;i++) {
    try { return await callback(); }
    catch(e) { last=e; await sleep(1500); }
  }
  throw new Error(label+': '+last?.message);
}
async function login() {
  const response=await fetch(origin+'/login',{
    method:'POST', headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({password}),redirect:'manual'
  });
  assert.equal(response.status,303);
  const cookie=response.headers.get('set-cookie')?.split(';')[0];
  assert.match(cookie,/^lab_session=/);
  return cookie;
}
function dockerJson(args) {
  const p=spawnSync('docker',args,{encoding:'utf8',timeout:20_000});
  if(p.status!==0) throw Error('docker query failed: '+String(p.stderr).slice(0,300));
  return JSON.parse(p.stdout);
}
async function getTerminal(mode,cookie) {
  const response=await fetch(origin+'/term/'+mode+'/',{headers:{Cookie:cookie},signal:AbortSignal.timeout(30_000)});
  assert.equal(response.status,200,mode+' HTTP failed');
  const body=await response.text();
  assert.ok(body.includes('ttyd')||body.includes('terminal')||body.includes('html'),mode+' page missing');
}
async function webSocketHandshake(mode,cookie) {
  return await new Promise((resolve,reject)=>{
    const req=http.request(origin+'/term/'+mode+'/ws',{
      timeout:15_000,
      headers:{
        Connection:'Upgrade',
        Upgrade:'websocket',
        Origin:origin,
        Cookie:cookie,
        'Sec-WebSocket-Version':'13',
        'Sec-WebSocket-Key':randomBytes(16).toString('base64')
      }
    });
    req.on('upgrade',(res,socket)=>{
      socket.destroy();
      resolve(res.statusCode);
    });
    req.on('response',res=>{const status=res.statusCode;res.resume();res.on('end',()=>resolve(status));});
    req.on('timeout',()=>req.destroy(new Error('timeout')));
    req.on('error',reject);
    req.end();
  });
}

await retry('gateway startup', async()=>{
  const response=await fetch(origin+'/healthz',{signal:AbortSignal.timeout(2000)});
  assert.equal(response.status,200);
});
const unauth=await fetch(origin+'/term/linux/');
assert.equal(unauth.status,401);
const cookieOne=await login();
const cookieTwo=await login();
assert.notEqual(cookieOne,cookieTwo);
await retry('first Linux session',()=>getTerminal('linux',cookieOne));
await retry('first Terraform session',()=>getTerminal('terraform',cookieOne));
await retry('second Linux session',()=>getTerminal('linux',cookieTwo));
const invalid=await fetch(origin+'/term/linux/',{headers:{Cookie:cookieOne+'tampered'}});
assert.equal(invalid.status,401);
const status=await retry('Linux WebSocket handshake',async()=>{
  const code=await webSocketHandshake('linux',cookieOne);
  assert.equal(code,101,'expected authenticated WebSocket upgrade');
  return code;
},4);
assert.equal(status,101);
const p=spawnSync('docker',['ps','-q','--filter','label=dmlabs.terminal.managed=true'],{encoding:'utf8'});
assert.equal(p.status,0);
const containers=p.stdout.trim().split('\n').filter(Boolean);
assert.equal(containers.length,3,'expected 3 fresh sandboxes: two Linux, one Terraform');
const inspected=dockerJson(['inspect',...containers]);
const sessionIds=new Set();
for(const container of inspected) {
  assert.equal(container.Config.User,'10001:10001');
  assert.equal(container.HostConfig.ReadonlyRootfs,true);
  assert.equal(container.HostConfig.Privileged,false);
  assert.deepEqual(container.HostConfig.CapDrop,['ALL']);
  assert.equal(container.HostConfig.PidsLimit,96);
  const id=container.Config.Labels['dmlabs.terminal.id'];
  assert.match(id,/^[a-f0-9]{32}$/);
  sessionIds.add(id);
}
assert.equal(sessionIds.size,3);
console.log('E2E PASS: login, 401 denial, per-login and per-mode sandbox isolation, WS 101, runtime caps verified');
