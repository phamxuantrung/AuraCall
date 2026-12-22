import { useState } from "react";
import { brains, deep } from "./brain";
import Workshop from "./workshop";

export default function Coaching({ situations, config, C, M, api, run, ready, current, lock }) {
  const [text, edit] = useState("Chị chưa muốn mua, cứ gửi Zalo cho chị xem trước nhé.");
  const [answers, setAnswers] = useState({});
  const llm = config.llm || deep;
  function practice() {
    if (!confirm("Mô phỏng một lượt trả lời trên ElevenLabs có thể tốn credit. Không gọi điện. Tiếp tục?")) return;
    run(async () => {
      const result = await api("practice", { text, llm, agent: current, confirm: true });
      setAnswers(old => ({ ...old, [llm]: result }));
    });
  }
  return <div className="coaching">
    {!situations && <><h2>Mô hình trả lời</h2>
    <div className="brainChoices">
      {Object.entries(brains).map(([id, name]) =>
        <button type="button" key={id} aria-pressed={id === llm} onClick={() => C({ ...config, llm: id })}>
          <strong>{name}</strong><small>{id === llm ? "● Chính" : "Dự phòng"}</small>
        </button>)}
    </div>
    </>}<Workshop {...{situations,config,C}} />
    {situations && <details className="practice" open>
      <summary>Luyện hội thoại bằng văn bản</summary>
      <label>Khách nói gì?<textarea value={text} maxLength={350} onChange={e => { edit(e.target.value); setAnswers({}); }} /></label>
      <button disabled={lock || !ready || !text.trim()} onClick={practice}>Thử với {brains[llm]}</button>
      <p>{ready ? "Có thể tốn credit. Thời gian đo gồm cả mô phỏng." : "Lưu và đồng bộ trước khi thử."}</p>
      {Object.entries(answers).map(([id, a]) => <p key={id}><b>{brains[id]} · {(a.ms / 1000).toFixed(1)} giây</b><br/>{a.text}</p>)}
    </details>}
  </div>;
}
