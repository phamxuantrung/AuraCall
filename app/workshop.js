import { useState } from "react";
import { joinScript, splitScript } from "./playbooks";

export default function Workshop({ situations, config, C }) {
  const [query, search] = useState("");
  const { rules, rows } = splitScript(config.system_prompt);
  function change(patch) {
    C({ ...config, ...patch });
  }
  function update(next) {
    change({system_prompt:joinScript(rules,next)});
  }
  return <>
    {!situations ? <>
    <label>Lời mở đầu<textarea value={config.first_message} onChange={e=>change({first_message:e.target.value})}/></label>
    <label>Hướng dẫn hội thoại<textarea className="dialogRules" value={rules} onChange={e=>change({system_prompt:joinScript(e.target.value,rows)})}/></label>
    <p>Dùng <code>{"{{customer_name}}"}</code> cho tên khách và <code>{"{{note}}"}</code> cho ghi chú.</p>
    </> : <section className="scenarioList">
      <div className="sectionLine"><div><h2>Tình huống và cách trả lời</h2><p>Kịch bản hiện tại · {rows.length} tình huống</p></div></div>
      <div className="filterCases">
      <input type="search" placeholder="Tìm câu khách nói hoặc lời đáp" value={query} onChange={e=>search(e.target.value)}/>
      <button className="light" onClick={()=>{search("");update([["",""], ...rows]);}}>+ Thêm tình huống</button>
      </div><div className="caseList">{rows.map(([q,a],i)=> (q+" "+a).toLowerCase().includes(query.toLowerCase()) &&
        <details key={i + "-" + rows.length} ref={node => { if (node && !q && !a) node.open = true; }}><summary><span>{String(i+1).padStart(2,"0")}</span>{q || "Tình huống mới"}</summary>
          <label>Khách nói<input value={q} onChange={e=>update(rows.with(i,[e.target.value.replaceAll(" → "," - "),a]))}/></label>
          <label>Trợ lý đáp hoặc xử lý<textarea value={a} onChange={e=>update(rows.with(i,[q,e.target.value.replace(/[\r\n]+/g," ")]))}/></label>
          <button className="light" onClick={()=>{if(confirm("Gỡ tình huống này khỏi bản nháp?")) update(rows.filter((_,j)=>j!==i));}}>Gỡ tình huống</button>
        </details>)}</div>
      <p>Bấm Lưu & đồng bộ để áp dụng thay đổi cho trợ lý.</p>
    </section>}
  </>;
}
