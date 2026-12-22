import {randomBytes} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const env=process.env
const id=env.PBX_PHONE_ID
async function api(path,body){
 const r=await fetch('https://api.elevenlabs.io/v1/convai/'+path,{method:body?'PATCH':'GET',redirect:'error',headers:{'xi-api-key':env.ELEVENLABS_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!r.ok){const d=await r.json().catch(()=>({}));console.log(r.status,d.detail?.status,d.detail?.[0]?.loc);throw Error('API failed')}
 return r.json()
}
const res=await fetch('http://127.0.0.1:3018/api/list',{method:'POST',headers:{Authorization:'Bearer '+env.APP_PASSWORD},body:'{}'})
const {prefs,config}=await res.json()
assert(prefs.phone===id && config.is_active)
const agent=await api('agents/'+prefs.agent)
console.log('Agent matched',agent.name===config.agent_name)
assert(agent.name===config.agent_name)
const path='phone-numbers/'+id
const old=await api(path)
assert(!old.assigned_agent && !old.inbound_trunk.has_auth_credentials)
const password=randomBytes(24).toString('hex')
const saved=spawnSync('wsl.exe',['-d','AuraCallPBX','-u','root','--exec','bash','-c','umask 077; set -C; cat > /root/auracall-inbound.key'],{input:password})
assert(saved.status===0)
const {has_auth_credentials,username,...inbound}=old.inbound_trunk
await api(path,{inbound_trunk_config:{...inbound,credentials:{username:'auracallpbx',password}}})
const check=await api(path)
assert(check.inbound_trunk.has_auth_credentials&&check.inbound_trunk.username==='auracallpbx')
console.log('Inbound protected')
await api(path,{agent_id:prefs.agent})
const done=await api(path)
console.log('assigned',done.assigned_agent?.agent_id===prefs.agent,'auth',done.inbound_trunk.has_auth_credentials,'outbound unchanged',JSON.stringify(old.outbound_trunk)===JSON.stringify(done.outbound_trunk))
