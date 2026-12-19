/** The small Ember square used in the header and on sign-in. */
export function EmberMark({ size = 34 }: { size?: number }) {
  return (
    <div
      aria-hidden="true"
      className="num flex items-center justify-center font-bold text-on-accent rounded-[10px] shrink-0"
      style={{
        width: size,
        height: size,
        background: "linear-gradient(135deg, #ff8a4d, #e8402a)",
        boxShadow: "0 0 24px rgba(255,106,61,0.55)",
        color: "#1a0b06",
      }}
    >
      E
    </div>
  );
}
