import Link from "next/link";

/** "?" discreto que lleva a una pantalla con la explicación formal. */
export default function HelpLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label} title={label}
      style={{ width: 22, height: 22, borderRadius: 11, border: "1.5px solid var(--border)", color: "var(--muted)", fontSize: 12, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}>?</Link>
  );
}
