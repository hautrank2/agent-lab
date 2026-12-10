/**
 * Màu thật (đã tính theo theme sáng / tối) của một class token, vd `text-primary`.
 * Dùng khi vẽ canvas — canvas không đọc được biến CSS như `var(--primary)`.
 */
export const resolveColor = (className: string): string => {
  const probe = document.createElement("span");
  probe.className = className;
  document.body.appendChild(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
};
