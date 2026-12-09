/** Pure-policy builder: prevents any request from selecting an image, mount, network or privilege. */
export const LIMITS = Object.freeze({memory:384*1024*1024, nanoCpus:500_000_000, pids:96, ttlMs:12*60_000, maxSessions:4});
export function sessionId(value) { return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value); }
export function modeAllowed(mode) { return mode === 'linux' || mode === 'terraform'; }
export function buildContainerSpec({id,mode,networkId,image,runtime}) {
  if (!sessionId(id) || !modeAllowed(mode)) throw Error('Invalid sandbox request');
  if (!/^[a-f0-9]{12,64}$/.test(networkId)) throw Error('Invalid network identifier');
  if (!/^[-\w./:@]{5,200}$/.test(image)) throw Error('Invalid image reference');
  if (!['runsc','runc'].includes(runtime)) throw Error('Invalid runtime');
  return {
    Image:image, User:'10001:10001', WorkingDir:'/workspace',
    Env:[`LAB_MODE=${mode}`,'HOME=/workspace','TF_IN_AUTOMATION=1','TF_INPUT=0'],
    ExposedPorts:{'7681/tcp':{}},
    Labels:{'dmlabs.terminal.managed':'true','dmlabs.terminal.id':id},
    HostConfig:{
      Runtime:runtime, NetworkMode:networkId, Privileged:false, ReadonlyRootfs:true,
      CapDrop:['ALL'], SecurityOpt:['no-new-privileges'],
      NanoCpus:LIMITS.nanoCpus, Memory:LIMITS.memory, MemorySwap:LIMITS.memory,
      PidsLimit:LIMITS.pids, AutoRemove:false,
      Tmpfs:{'/workspace':'rw,nosuid,nodev,size=128m,uid=10001,gid=10001,mode=0700','/tmp':'rw,nosuid,nodev,size=32m'},
    },
    NetworkingConfig:{EndpointsConfig:{[networkId]:{}}}
  };
}

