import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudflareConfig, verifyAccessAssertion} from './cloudflare-access.mjs';

const teamDomain='https://dmlabs-demo.cloudflareaccess.com';
const audience='a'.repeat(64);
const config=cloudflareConfig({teamDomain,audience,allowedEmails:new Set(['owner@example.com'])});
const keys={};
const fakeAssertion='x'.repeat(120);
const validPayload={sub:'user-123',email:'owner@example.com',exp:Math.floor(Date.now()/1000)+600};
const checked=async(assertion,gotKeys,options)=>{
  assert.equal(assertion,fakeAssertion);
  assert.equal(gotKeys,keys);
  assert.deepEqual(options,{issuer:teamDomain,audience,algorithms:['RS256']});
  return {payload:validPayload};
};

test('strict Cloudflare config must include team, AUD and allowlist',()=>{
  assert.throws(()=>cloudflareConfig({teamDomain:'http://bad.example',audience,allowedEmails:new Set(['owner@example.com'])}));
  assert.throws(()=>cloudflareConfig({teamDomain,audience:'bad',allowedEmails:new Set(['owner@example.com'])}));
  assert.throws(()=>cloudflareConfig({teamDomain,audience,allowedEmails:new Set()}));
  assert.throws(()=>cloudflareConfig({teamDomain,audience,allowedEmails:new Set([' OWNER@example.com'])}));
});

test('signed allowed assertion binds a distinct broker login id',async()=>{
  const value=await verifyAccessAssertion({assertion:fakeAssertion,verifyJwt:checked,keys,config});
  assert.equal(value.user,'owner@example.com');
  assert.equal(value.exp,validPayload.exp*1000);
  assert.match(value.loginId,/^[a-f0-9]{64}$/);
  const another=await verifyAccessAssertion({assertion:'y'.repeat(120),
    verifyJwt:async()=>({payload:validPayload}),keys,config});
  assert.notEqual(value.loginId,another.loginId);
});

test('deny missing, malformed, unverified and forbidden identity assertions',async()=>{
  assert.equal(await verifyAccessAssertion({assertion:'bad',verifyJwt:checked,keys,config}),null);
  assert.equal(await verifyAccessAssertion({assertion:fakeAssertion,verifyJwt:async()=>{throw Error('bad signature');},keys,config}),null);
  for(const payload of [
    {...validPayload,email:'attacker@example.com'},
    {...validPayload,exp:Math.floor(Date.now()/1000)-10},
    {...validPayload,exp:'not-an-integer'},
    {...validPayload,sub:''},
    {...validPayload,email:null},
  ]){
    assert.equal(await verifyAccessAssertion({assertion:fakeAssertion,verifyJwt:async()=>({payload}),keys,config}),null);
  }
});
