import test from "node:test";
import assert from "node:assert/strict";
import {findPbxCall,pbxHeaders} from "../app/pbx.js";

const log={id:"12345678-1234-1234-1234-123456789abc",created_at:new Date().toISOString()};
const ref=log.id.replaceAll("-","");
test("CRM gửi tên tiếng Việt và chặn xuống dòng trong header",()=>{
  assert.equal(pbxHeaders(log.id,"Vũ Ngọc Hân"),ref+"\nVũ Ngọc Hân\n");
  assert.equal(pbxHeaders(log.id,"A\nB,()").split("\n").length,3);
  assert.throws(()=>pbxHeaders("bad","A"));
});
test("Asterisk chỉ khớp đúng cuộc và trợ lý, bỏ qua cuộc thử",async()=>{
  const conversations=["conv_test","conv_other","conv_ok"].map(conversation_id=>({conversation_id}));
  const api=async path=>{
    if(path.includes("?")) return {conversations};
    const id=path.split("/").pop();
    return {conversation_id:id, agent_id:id==="conv_other"?"other":"a",
      conversation_initiation_client_data:{dynamic_variables:{
        sip_note:id==="conv_test"?"Test-tone-neutral":"CRM-"+ref+"-tone-anh"}}};
  };
  assert.equal((await findPbxCall(api,"a",log)).conversation_id,"conv_ok");
  assert.equal(await findPbxCall(api,"a",{...log,id:"other"}),undefined);
});
