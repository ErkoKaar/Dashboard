/** Linnuke, mis joonistub ilmudes vasakult paremale (.check-draw globals.css-is). */
export function DrawnCheck({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`check-draw ${className}`}
      aria-hidden
    >
      <path d="M4 12.5l5 5L20 6.5" pathLength={1} />
    </svg>
  );
}
