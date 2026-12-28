/** The iPhone app's icon set (Theme/Icons.swift): 24×24 line icons. */
const paths = {
  rent: "M3.5 10.6 12 3.6l8.5 7V20a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM9.5 21v-6h5v6",
  grocery:
    "M3.5 4.5h2L8 14.2a1.6 1.6 0 0 0 1.6 1.2h7.3a1.6 1.6 0 0 0 1.6-1.2L20 7.6H6.2M9.5 19.5h.01M17 19.5h.01",
  gas: "M5 20.5V5.5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v15M3.5 20.5h11M7.5 8h5M13 9.5h3a2 2 0 0 1 2 2v5.5a1.6 1.6 0 0 0 3.2 0V9l-2.7-2.7",
  dining:
    "M7 3.5v7.5m3-7.5v7.5a3 3 0 0 1-3 3v7M17.5 3.5c-1.6 1.8-2.2 3.8-2.2 6.2 0 1.7.7 2.6 2.2 2.8v8",
  utils: "M13.4 3 5.5 13.6h5.6L10.4 21l8-10.9h-5.6z",
  kids: "M12 20.6C8.2 17.8 4.5 15 4.5 11.2A3.9 3.9 0 0 1 12 9.4a3.9 3.9 0 0 1 7.5 1.8c0 3.8-3.7 6.6-7.5 9.4z",
  fund: "M12 3.4 14.6 9l6.1.6-4.6 4.1 1.3 6-5.4-3.1L6.6 19.7l1.3-6L3.3 9.6 9.4 9z",
  fun: "M4.5 5h15l-7.5 7.6V20M8.5 20h7M6.8 7.4h10.4",
  income: "M12 20.5V4M6.5 9.5 12 4l5.5 5.5",
  other: "M3.5 6.5h17v11h-17zM3.5 7.4l8.5 5.4 8.5-5.4",
  home: "M3.5 10.6 12 3.6l8.5 7V20a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM9.5 21v-6h5v6",
  ledger: "M5 3.5h14v17l-2.3-1.6-2.4 1.6-2.3-1.6-2.4 1.6L7.3 19 5 20.5zM9 8.5h6M9 12.5h6",
  plus: "M12 5v14M5 12h14",
  edit: "M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM13.5 7l3.5 3.5",
  close: "M6 6l12 12M18 6L6 18",
  trash: "M4.5 6.5h15M9.5 6.5V4h5v2.5M6.8 6.5 8 20.5h8l1.2-14",
  moved: "M4 8h12M13 4.5 16.5 8 13 11.5M20 16H8M11 12.5 7.5 16l3.5 3.5",
  clock: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7v5.2l3.4 2",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.4 15.4 20 20",
  down: "M6 9l6 6 6-6",
  up: "M6 15l6-6 6 6",
  calendar: "M4.5 6h15v14h-15zM4.5 10h15M8.5 3.5V7M15.5 3.5V7",
  bars: "M5 20v-7M12 20V5M19 20v-10",
} as const;

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const d = Object.hasOwn(paths, name) ? paths[name as keyof typeof paths] : paths.other;
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}
