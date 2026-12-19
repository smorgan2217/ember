/** Line icons used by the edge menu and phone header. Decorative: the button carries the name. */
const PATHS = {
  today: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  week: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4" />
    </>
  ),
  year: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  notes: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M14 3v5h5M9 13h7M9 17h5" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.5v2.6M12 18.9v2.6M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M2.5 12h2.6M18.9 12h2.6M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

export function Spark({ size = 20 }: { size?: number }) {
  // Three four-point stars: one large, one medium above right, one small below right. Placed so
  // their visual weight (not their outer box) sits on the centre of the 24-point square.
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8.5 5.4Q10.28 11.02 15.9 12.8Q10.28 14.58 8.5 20.2Q6.72 14.58 1.1 12.8Q6.72 11.02 8.5 5.4ZM17.9 1.5Q19.1 5.3 22.9 6.5Q19.1 7.7 17.9 11.5Q16.7 7.7 12.9 6.5Q16.7 5.3 17.9 1.5ZM15.9 16.7Q16.57 18.83 18.7 19.5Q16.57 20.17 15.9 22.3Q15.23 20.17 13.1 19.5Q15.23 18.83 15.9 16.7Z" fill="currentColor" />
    </svg>
  );
}
