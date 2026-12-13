const paths = {
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3",
  book: "M5 5a2 2 0 0 1 2-2h12v18H7a2 2 0 0 1-2-2ZM5 19q0-2 2-2h12M9 7h6M9 11h4",
  hive: "M2 8l10-6 10 6M4 7v13h16V7M4 11h16M4 15h16M10 18h4M3 20h18",
  edit: "M4 16 16.7 3.3a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4",
  down: "M6 9l6 6 6-6",
  plus: "M5 12h14M12 5v14",
  check: "M4 12l5 5L20 6",
  next: "M4 12h16M14 6l6 6-6 6",
  close: "M6 6l12 12M6 18L18 6",
  dots: "M5 12h.5M12 12h.5M19 12h.5",
  drag: "M4 9h16M4 15h16",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"
};

export function Icon({ name, size = 22 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
