import test from 'node:test';
import assert from 'node:assert/strict';
import {leaseId,resolveSessionBroker} from './broker-client.mjs';
const secret='s'.repeat(64),token='t'.repeat(64),loginId='n'.repeat(24);
const options={url:'http://broker:8788/',token,secret,loginId,mode:'linux'};
test('session identity scoped to authenticated login and CLI mode',()=>{
 assert.equal(leaseId(secret,loginId,'linux'),leaseId(secret,loginId,'linux'));
 assert.notEqual(leaseId(secret,loginId,'linux'),leaseId(secret,loginId,'terraform'));
 assert.notEqual(leaseId(secret,loginId,'linux'),leaseId(secret,'z'.repeat(24),'linux'));
 assert.throws(()=>leaseId(secret,'','linux'));
});
test('broker only receives opaque ID and mode, never login credential',async()=>{
 const f=async(url,request)=>{
   assert.equal(String(url),'http://broker:8788/allocate');
   assert.equal(request.headers.authorization,`Bearer ${token}`);
   const body=JSON.parse(request.body);
   assert.equal(body.mode,'linux');
   assert.equal(body.id.length,32);
   assert.ok(!request.body.includes(loginId));
   return {ok:true,json:async()=>({host:'172.19.0.8',port:7681,expiresAt:Date.now()+600000})};
 };
 const result=await resolveSessionBroker({...options,fetchImpl:f});
 assert.equal(result.host,'172.19.0.8');
 assert.equal(result.port,7681);
});
test('rejects HTTP redirect/SSRF responses and public IPs',async()=>{
 for(const host of ['169.254.169.254','127.0.0.1','8.8.8.8','evil.example']){
   await assert.rejects(resolveSessionBroker({...options,fetchImpl:async()=>({ok:true,json:async()=>({host,port:7681,expiresAt:Date.now()+600000})})}));
 }
 await assert.rejects(resolveSessionBroker({...options,url:'https://remote.example/'}));
 await assert.rejects(resolveSessionBroker({...options,fetchImpl:async()=>({ok:false,status:401})}));
});

