// Thanh điều hướng hẹp dùng chung cho giao diện Quản lý và Văn phòng (biểu tượng trên, nhãn dưới).
// Dưới 1024px CSS chuyển mục thành hàng ngang trong menu trượt (styles/_responsive.scss).
import { ReactNode } from "react";
import { Link } from "react-router-dom";
import clsx from "clsx";

export function NavRail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav className="nav-rail" aria-label={label}>
      {children}
    </nav>
  );
}

export function NavRailItem({
  to,
  icon,
  label,
  active,
  badge = 0,
  atEnd,
  onClick,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  active: boolean;
  badge?: number;
  /** Đẩy mục xuống cuối thanh, tách khỏi nhóm trên bằng khoảng trống */
  atEnd?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      to={to}
      className={clsx("nav-rail-item", active && "on", atEnd && "nr-end")}
      aria-current={active ? "page" : undefined}
      aria-label={badge > 0 ? `${label}, ${badge} mục` : label}
      onClick={onClick}
    >
      <span className="nr-ico">
        {icon}
        {badge > 0 && <span className="nr-bdg">{badge > 99 ? "99+" : badge}</span>}
      </span>
      <span className="nr-lbl">{label}</span>
    </Link>
  );
}
