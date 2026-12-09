/** Dynamic per-login, per-mode worker lookup for an isolated local broker. */
import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';
export function leaseId(secret, loginId, mode) {
  if(!['linux','terraform'].includes(mode) || typeof loginId!=='string' || loginId.length<16) throw Error('Invalid lease subject');
  return createHmac('sha256', secret).update(`${mode}\0${loginId}`).digest('hex').slice(0,32);
}
function privateIpv4(ip) {
  if(isIP(ip)!==4) return false;
  const [a,b] = ip.split('.').map(Number);
  return a===10 || a===192 && b===168 || a===172 && b>=16 && b<=31;
}
export async function resolveSessionBroker({url,token,secret,loginId,mode,fetchImpl=fetch}) {
  const parsed=new URL(url);
  if(parsed.protocol!=='http:' || parsed.username || parsed.password || parsed.pathname!=='/' || parsed.search || parsed.hash) throw Error('Invalid broker URL');
  if(token.length<48 || secret.length<48) throw Error('Broker secrets too short');
  const id=leaseId(secret,loginId,mode);
  const response=await fetchImpl(new URL('/allocate',parsed),{
    method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},
    body:JSON.stringify({id,mode}),signal:AbortSignal.timeout(14_000)
  });
  if(!response.ok) throw Error(`Broker unavailable: ${response.status}`);
  const value=await response.json();
  if(!privateIpv4(value?.host) || value.port!==7681 || !Number.isFinite(value.expiresAt) || value.expiresAt<=Date.now() || value.expiresAt>Date.now()+13*60_000) throw Error('Invalid broker response');
  return {host:value.host,port:7681,expiresAt:value.expiresAt,id};
}

