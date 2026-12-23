export function pbxHeaders(id,name) {
  const ref=id.replaceAll("-","");
  if (!/^[a-f0-9]{32}$/.test(ref)) throw Error("CRM: Mã cuộc gọi không hợp lệ.");
  const safe=String(name||"").normalize("NFC").replace(/[^a-zA-Z0-9À-ỹ -]/gu," ")
    .replace(/[^\p{L}0-9 -]/gu," ").replace(/\s+/g," ").trim().slice(0,80);
  return ref+"\n"+(safe||"Khach hang")+"\n";
}

export async function findPbxCall(el,agent,log) {
  const since=Math.floor(Date.parse(log.created_at)/1000)-30;
  const query=new URLSearchParams({agent_id:agent,call_start_after_unix:String(since),page_size:"10"});
  const list=await el("convai/conversations?"+query);
  const ref="CRM-"+log.id.replaceAll("-","")+"-tone-";
  for (const row of list.conversations) {
    if (!/^conv_[\w-]+$/.test(row.conversation_id) || row.start_time_unix_secs<since) continue;
    const d=await el("convai/conversations/"+row.conversation_id);
    const note=d.conversation_initiation_client_data?.dynamic_variables?.sip_note;
    if (d.agent_id===agent && d.conversation_id===row.conversation_id &&
        typeof note==="string" && note.startsWith(ref)) return d;
  }
}
