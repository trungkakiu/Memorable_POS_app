// Gạch chân trong bài viết được lưu là <u>chữ</u> trong Markdown. Md không dựng HTML tùy ý, nên plugin nhỏ này chỉ nhận đúng cặp <u>…</u> cùng cấp.
type N = { type: string; value?: string; tagName?: string; properties?: object; children?: N[] }

function walk(node: N) {
  const kids = node.children
  if (!kids) return
  for (let i = 0; i < kids.length; i++) {
    const k = kids[i]
    if (k.type === 'raw' && /^<u>$/i.test((k.value || '').trim())) {
      const end = kids.findIndex((x, j) => j > i && x.type === 'raw' && /^<\/u>$/i.test((x.value || '').trim()))
      if (end > i) {
        const inner = kids.slice(i + 1, end)
        kids.splice(i, end - i + 1, { type: 'element', tagName: 'u', properties: {}, children: inner })
        walk(kids[i]); continue
      }
    }
    walk(k)
  }
}
export default function rehypeUnderline() { return (tree: N) => { walk(tree) } }
