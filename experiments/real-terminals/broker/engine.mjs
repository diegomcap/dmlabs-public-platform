// Docker Engine client, isolated behind the broker. Never expose this API to users.
import http from 'node:http';
const socketPath = process.env.DOCKER_SOCKET || '/var/run/docker.sock';
export class EngineError extends Error {
  constructor(status, message) { super(`Docker ${status}: ${message}`); this.status=status; }
}
export async function docker(method, path, payload) {
  const data = payload === undefined ? undefined : Buffer.from(JSON.stringify(payload));
  return await new Promise((resolve, reject) => {
    const req = http.request({socketPath, path: `/v1.45${path}`, method,
      headers: data ? {'content-type':'application/json','content-length':data.byteLength} : {}, timeout:12000}, res => {
      let result='';
      res.on('data', chunk => { result += chunk; if (result.length > 1_000_000) res.destroy(new Error('Engine output too large')); });
      res.on('end', () => {
        if (res.statusCode >= 400) return reject(new EngineError(res.statusCode,result.slice(0,300)));
        try { resolve(result ? JSON.parse(result) : {}); } catch { resolve(result); }
      });
    });
    req.on('timeout',()=>req.destroy(new Error('Docker Engine timeout')));
    req.on('error',reject);
    req.end(data);
  });
}

