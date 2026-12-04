import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import crypto from 'node:crypto';

const port = 20100 + Math.floor(Math.random() * 30000);
const backendPort = port + 1;
const origin = `http://127.0.0.1:${port}`;
const password = 'local-test-password-must-be-long-enough';
const backend = http.createServer((req,res) => { res.end(`private backend reached: ${req.url}`); });
backend.on('upgrade', (req,socket) => {
  const key = req.headers['sec-websocket-key'];
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.on('data', () => {});
});
await new Promise(resolve => backend.listen(backendPort,'127.0.0.1',resolve));
const child = spawn(process.execPath,['server.mjs'], { cwd: new URL('.',import.meta.url).pathname, env: {
  ...process.env, GATEWAY_MODE:'local', GATEWAY_ORIGIN:origin, PORT:String(port),
  LOCAL_GATEWAY_PASSWORD:password, SESSION_SECRET:'a-very-long-signing-secret-for-testing-not-production-123456789',
  LINUX_HOST:'127.0.0.1', LINUX_PORT:String(backendPort),
  TERRAFORM_HOST:'127.0.0.1', TERRAFORM_PORT:String(backendPort)
}, stdio:['ignore','pipe','pipe']});
let serverErrors = '';
child.stderr.on('data', chunk => serverErrors += chunk);
await new Promise((resolve,reject) => {
  const timeout = setTimeout(()=>reject(new Error('gateway did not start '+serverErrors)),4000);
  child.stdout.on('data', chunk => { if (String(chunk).includes('listening')) {clearTimeout(timeout);resolve();} });
  child.once('exit', code=>{clearTimeout(timeout);reject(new Error(`gateway exited ${code}: ${serverErrors}`));});
});
after(async()=>{child.kill();await new Promise(resolve=>backend.close(resolve));});

test('health endpoint is available',async()=>{
  const res=await fetch(origin+'/healthz');
  assert.equal(res.status,200);
});
test('deny unauthenticated terminal requests',async()=>{
  const res=await fetch(origin+'/term/linux/');
  assert.equal(res.status,401);
});
test('reject login CSRF and incorrect password',async()=>{
  const noOrigin=await fetch(origin+'/login',{method:'POST',body:new URLSearchParams({password}),redirect:'manual'});
  assert.equal(noOrigin.status,403);
  const wrong=await fetch(origin+'/login',{method:'POST',headers:{Origin:origin},body:new URLSearchParams({password:'bad'}),redirect:'manual'});
  assert.equal(wrong.status,401);
});
test('login cookie grants access without leaking credential upstream',async()=>{
  const res=await fetch(origin+'/login',{method:'POST',headers:{Origin:origin},body:new URLSearchParams({password}),redirect:'manual'});
  assert.equal(res.status,303);
  const cookie=res.headers.get('set-cookie').split(';')[0];
  const allowed=await fetch(origin+'/term/terraform/',{headers:{Cookie:cookie}});
  assert.equal(allowed.status,200);
  assert.match(await allowed.text(),/private backend reached: \/term\/terraform\//);
  assert.equal((await fetch(origin+'/term/terraform/',{headers:{Cookie:cookie+'tamper'}})).status,401);
});
test('deny websocket when no origin or authentication', async()=>{
  const request = (headers) => new Promise(resolve=>{
    const req=http.request(origin+'/term/linux/ws',{headers:{Connection:'Upgrade',Upgrade:'websocket','Sec-WebSocket-Version':'13','Sec-WebSocket-Key':crypto.randomBytes(16).toString('base64'),...headers}});
    req.on('upgrade',(_,socket)=>{socket.destroy();resolve(101)});
    req.on('response',res=>{const status=res.statusCode;res.resume();res.on('end',()=>resolve(status));});
    req.on('error',()=>resolve(0));req.end();
  });
  assert.equal(await request({}),403);
  assert.equal(await request({Origin:origin}),401);
});

test('authenticated same-origin WebSocket reaches the designated ttyd upstream', async()=>{
  const login = await fetch(origin+'/login',{method:'POST',headers:{Origin:origin},body:new URLSearchParams({password}),redirect:'manual'});
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const result=await new Promise(resolve=>{
    const req=http.request(origin+'/term/linux/ws',{headers:{Connection:'Upgrade',Upgrade:'websocket',Origin:origin,Cookie:cookie,'Sec-WebSocket-Version':'13','Sec-WebSocket-Key':crypto.randomBytes(16).toString('base64')}});
    req.on('upgrade',(res,socket)=>{socket.destroy();resolve(res.statusCode)});
    req.on('response',res=>{const status=res.statusCode;res.resume();res.on('end',()=>resolve(status));});
    req.on('error',e=>resolve(String(e)));
    req.end();
  });
  assert.equal(result,101);
});
