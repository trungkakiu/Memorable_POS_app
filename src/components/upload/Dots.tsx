// Chấm tiến độ ở đầu trình hướng dẫn: ● bước đang làm, ● xanh bước đã xong.
export default function Dots({ labels, at }: { labels: string[]; at: number }) {
  return (
    <ol className="wiz-dots" aria-label="Các bước">
      {labels.map((l, i) => <li key={l} className={i + 1 < at ? 'done' : i + 1 === at ? 'on' : ''}><i />{l}</li>)}
    </ol>)
}
