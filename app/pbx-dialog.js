import {useEffect,useRef,useState} from "react";
import {AudioLines,Phone,Clock3,CheckCircle2,AlertCircle,LoaderCircle,X} from "lucide-react";
import {readLogin} from "./extension-login";

export default function PbxDialog({list,extension,agent,duration,start,stop,close,settings}) {
  const box=useRef(null), guard=useRef(false);
  const [status,setStatus]=useState(null);
  const [stopping,setStopping]=useState(false);
  const multiple=list.length>1;
  const busy=status?.kind==="busy";
  const customer=list[status?.index??0];
  const saved=readLogin(extension);
  useEffect(()=>{
    const dialog=box.current;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  async function submit(event){
    event.preventDefault();
    if(guard.current || status) return;
    const field=event.currentTarget.elements.branchKey;
    const auth=saved?{ha1:saved}:{password:field.value.trim()};
    if(field) field.value="";
    guard.current=true;
    let index=0;
    try {
      const result=await start(list,auth,(i,title,text)=>{
        index=i;
        setStatus({kind:"busy",index,title,text});
      });
      setStatus({kind:"done",index,...result});
    } catch(error) {
      setStatus({kind:"error",index,title:"Chưa hoàn tất cuộc gọi",text:error.message});
    }
  }
  const Icon=busy?LoaderCircle:status?.kind==="error"?AlertCircle:CheckCircle2;
  return <dialog ref={box} className="pbxBox" aria-labelledby="pbxTitle"
    onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <form onSubmit={submit}>
      <div className="pbxTop">
        <span><AudioLines/></span>
        <h2 id="pbxTitle">{multiple?"Chiến dịch AI":"Gọi AI qua Asterisk"}</h2>
        {!busy && <button type="button" aria-label="Đóng" onClick={close}><X/></button>}
      </div>
      <div className="pbxPerson">
        <b>{multiple&&!status?list.length+" khách hàng":customer.name}</b>
        {multiple&&!status?<span>Gọi lần lượt theo danh sách</span>:<div>{customer.phone.replace(/^\+84/,"0").replace(/^(\d{4})(\d{3})(\d{3})$/,"$1 $2 $3")}</div>}
        {multiple&&status&&<small>Khách {status.index+1} / {list.length}</small>}
      </div>
      <div className="pbxMeta"><span><AudioLines/>{agent||"Trợ lý AI"}</span><span><Clock3/>Tối đa {duration} giây</span></div>
      {!status && (saved?<div className="pbxSaved"><CheckCircle2/>Máy nhánh Callio {extension.ext} · Đã lưu</div>:
        <label>Mật khẩu máy nhánh Callio {extension?.ext}
          <input type="password" name="branchKey" required maxLength={128} autoComplete="off" placeholder="Dùng một lần"/>
          <button className="pbxLink" type="button" onClick={()=>{close();settings();}}>Lưu máy nhánh trong Cài đặt</button>
        </label>)}
      <div className={"pbxInfo "+(status?.kind||"")} role={status?.kind==="error"?"alert":"status"} aria-live="polite">
        {status && <Icon/>}<div>{status&&<b>{status.title}</b>}{status?.text||"Có tính cước Callio và ElevenLabs. Giữ CRM mở đến khi nhận kết quả."}
        {stopping&&busy&&<b>Sẽ dừng sau số hiện tại.</b>}</div>
      </div>
      <div className="pbxActions">
        {!status && <><button type="button" className="light" onClick={close}>Hủy</button>
          <button type="submit"><Phone/>{multiple?"Bắt đầu chiến dịch":"Gọi ngay"}</button></>}
        {busy&&multiple&&<button type="button" className="light" disabled={stopping} onClick={()=>{stop();setStopping(true);}}>Dừng sau số hiện tại</button>}
        {status&&!busy&&<>
          {status.kind==="error"&&<button type="button" className="light" onClick={()=>{close();settings();}}>Cài đặt</button>}
          <button type="button" onClick={close}>Đóng</button>
        </>}
      </div>
    </form>
  </dialog>
}
