import test from 'node:test';
import assert from 'node:assert/strict';
import {LIMITS,sessionId,modeAllowed,buildContainerSpec} from './policy.mjs';
const id='a'.repeat(32), net='b'.repeat(64);
test('accepts only two fixed modes and opaque session identifiers',()=>{
  assert.equal(sessionId(id),true);
  assert.equal(sessionId('../host'),false);
  assert.equal(modeAllowed('terraform'),true);
  assert.equal(modeAllowed('root'),false);
});
test('sandbox specification forbids privilege, mounts and host network',()=>{
  const c=buildContainerSpec({id,mode:'linux',networkId:net,image:'example@sha256:'+'c'.repeat(64),runtime:'runsc'});
  assert.equal(c.HostConfig.ReadonlyRootfs,true);
  assert.equal(c.HostConfig.Privileged,false);
  assert.deepEqual(c.HostConfig.CapDrop,['ALL']);
  assert.equal(c.HostConfig.Memory,LIMITS.memory);
  assert.equal(c.HostConfig.PidsLimit,LIMITS.pids);
  assert.equal(c.HostConfig.NetworkMode,net);
  assert.equal(c.HostConfig.Binds,undefined);
  assert.equal(c.HostConfig.Runtime,'runsc');
  assert.equal(c.User,'10001:10001');
});
test('malicious modes, paths and runtimes rejected',()=>{
  for(const x of [
    {id:'../host',mode:'linux',networkId:net,image:'image',runtime:'runsc'},
    {id,mode:'bash -c root',networkId:net,image:'image',runtime:'runsc'},
    {id,mode:'linux',networkId:'host',image:'image',runtime:'runsc'},
    {id,mode:'linux',networkId:net,image:'image',runtime:'unknown'}
  ]) assert.throws(()=>buildContainerSpec(x));
});

