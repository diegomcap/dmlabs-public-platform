/**
 * LOCAL-ONLY session broker; holds a Docker Engine socket on a dedicated host.
 * IMPORTANT: Docker Engine control == host admin. Never expose broker to public network.
 */
import http from 'node:http';
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {docker} from './engine.mjs';
import {LIMITS,sessionId,modeAllowed,buildContainerSpec} from './policy.mjs';

const secret=process.env.BROKER_TOKEN||'';
const image=process.env.SANDBOX_IMAGE||'';
const runtime=process.env.SANDBOX_RUNTIME||'runsc';
const project=process.env.COMPOSE_PROJECT_NAME||'dmlabs-local-real-terminals';
const localDev=process.env.BROKER_LOCAL_DEV==='1';
const port=Number(process.env.BROKER_PORT||8788);
if (secret.length < 48) throw Error('BROKER_TOKEN must contain >=48 characters');
if (!/^[-\w./:@]{5,200}$/.test(image)) throw Error('SANDBOX_IMAGE required');
if (runtime !== 'runsc' && !(runtime === 'runc' && localDev)) throw Error('Only runsc allowed unless explicitly LOCAL DEV');
if (runtime === 'runsc' && !image.includes('@sha256:') && !localDev) throw Error('Use a digest-pinned image for non-local testing');
const leases=new Map(); // key: id; value: {id,mode,networkId,containerId,ip,expiresAt}
const allocating=new Map();

async function findGateway() {
  const filters=encodeURIComponent(JSON.stringify({label:[`com.docker.compose.project=${project}`,'com.docker.compose.service=gateway']}));
  const found=await docker('GET',`/containers/json?filters=${filters}`);
  if (!Array.isArray(found) || found.length!==1) throw Error('Expected precisely one running gateway container');
  return found[0].Id;
}
const networkName=id=>`dmlabs-terminal-${id}`;
const containerName=id=>`dmlabs-terminal-shell-${id}`;
async function removeDockerResources(lease) {
  if (lease.containerId) { try { await docker('DELETE',`/containers/${lease.containerId}?force=true&v=true`); } catch(e) { console.error('container cleanup:',e.message); } }
  if (lease.networkId) {
    try { await docker('POST',`/networks/${lease.networkId}/disconnect`,{Container:lease.gatewayId,Force:true}); } catch(e) { console.error('gateway disconnect:',e.message); }
    try { await docker('DELETE',`/networks/${lease.networkId}`); } catch(e) { console.error('network cleanup:',e.message); }
  }
}
async function launch(id,mode) {
  const lease={id,mode,networkId:null,containerId:null,gatewayId:null,expiresAt:Date.now()+LIMITS.ttlMs};
  try {
    lease.gatewayId=await findGateway();
    const network=await docker('POST','/networks/create',{Name:networkName(id),Driver:'bridge',Internal:true,Attachable:false,Labels:{'dmlabs.terminal.managed':'true','dmlabs.terminal.id':id}});
    lease.networkId=network.Id;
    await docker('POST',`/networks/${network.Id}/connect`,{Container:lease.gatewayId});
    const spec=buildContainerSpec({id,mode,networkId:network.Id,image,runtime});
    const created=await docker('POST',`/containers/create?name=${containerName(id)}`,spec);
    lease.containerId=created.Id;
    await docker('POST',`/containers/${created.Id}/start`);
    const details=await docker('GET',`/containers/${created.Id}/json`);
    const netInfo=Object.values(details.NetworkSettings?.Networks||{}).find(x=>x.NetworkID===network.Id);
    if (!netInfo?.IPAddress) throw Error('Sandbox has no private IP');
    lease.ip=netInfo.IPAddress;
    console.log(`session created mode=${mode} ttl=${LIMITS.ttlMs}ms id=${id.slice(0,8)}`);
    return lease;
  } catch(err) { await removeDockerResources(lease); throw err; }
}
async function acquire(id,mode) {
  if (leases.has(id)) {
    const lease=leases.get(id);
    if (lease.mode!==mode) throw Error('Session mode mismatch');
    if (Date.now()<lease.expiresAt) return lease;
    leases.delete(id); await removeDockerResources(lease);
  }
  if (allocating.has(id)) return await allocating.get(id);
  if (leases.size + allocating.size >= LIMITS.maxSessions) { const err=Error('Capacity reached');err.status=429;throw err; }
  const promise=launch(id,mode);
  allocating.set(id,promise);
  try { const lease=await promise; leases.set(id,lease); return lease; }
  finally { allocating.delete(id); }
}
function validAuth(req) {
  const authorization=req.headers.authorization||'';
  const expected=`Bearer ${secret}`;
  const a=Buffer.from(authorization), b=Buffer.from(expected);
  return a.length===b.length && timingSafeEqual(a,b);
}
function reply(res,code,obj) { res.writeHead(code,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(obj)); }
async function readJson(req) {
  return await new Promise((resolve,reject)=>{
    let data='';
    req.on('data',chunk=>{ data+=chunk; if(data.length>1024){reject(Error('Too long'));req.destroy();} });
    req.on('end',()=>{try{resolve(JSON.parse(data));}catch{reject(Error('Invalid JSON'));}});
    req.on('error',reject);
  });
}
const server=http.createServer(async(req,res)=>{
  if(req.url==='/healthz' && req.method==='GET') return reply(res,200,{status:'ok'});
  if(!validAuth(req)) return reply(res,401,{error:'Unauthorized'});
  if(req.url!=='/allocate' || req.method!=='POST') return reply(res,404,{error:'Not found'});
  try {
    const body=await readJson(req);
    if(!sessionId(body?.id)||!modeAllowed(body?.mode)) return reply(res,400,{error:'Bad request'});
    const lease=await acquire(body.id,body.mode);
    return reply(res,200,{host:lease.ip,port:7681,expiresAt:lease.expiresAt});
  } catch(e) { console.error('broker request:',e.message);return reply(res,e.status||503,{error:e.status===429?'Capacity reached':'Worker unavailable'}); }
});
server.requestTimeout=12_000;server.headersTimeout=12_000;
const reaper=setInterval(async()=>{
  for(const [id,lease] of leases) if(Date.now()>=lease.expiresAt){leases.delete(id);await removeDockerResources(lease);}
},10_000);
function exit() { clearInterval(reaper); server.close(); Promise.all([...leases.values()].map(removeDockerResources)).finally(()=>process.exit(0)); }
process.on('SIGTERM',exit);process.on('SIGINT',exit);
server.listen(port,'0.0.0.0',()=>console.log(`Local session broker started on ${port}. DO NOT EXPOSE.`));

