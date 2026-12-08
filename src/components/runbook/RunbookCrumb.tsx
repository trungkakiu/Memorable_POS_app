// Đường dẫn "Sổ tay › Chương" phía trên tên hướng dẫn; bấm để mở sổ tay.
import { Link } from 'react-router-dom'
import { BookMarked } from 'lucide-react'
import { bookPath, useBookTree } from '../../lib/runbookBooks'

export default function RunbookCrumb({ bookId }: { bookId: unknown }) {
  const { books } = useBookTree()
  const p = bookPath(books, Number(bookId) || null)
  if (!p.book) return null
  return (
    <nav className="rbk-crumb-l" aria-label="Vị trí trong sổ tay">
      <BookMarked size={15} aria-hidden />
      <Link to={`/so-tay?sach=${p.book.id}`}>{p.book.title}</Link>
      {p.chapter && <><span aria-hidden> › </span><Link to={`/so-tay?sach=${p.chapter.id}`}>{p.chapter.title}</Link></>}
    </nav>)
}
