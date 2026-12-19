import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";

export default function ActionButton({
  busy,
  disabled = false,
  onClick,
  icon,
  label,
  tone,
}: {
  busy: boolean;
  disabled?: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  tone: "primary" | "danger" | "ghost" | "whatsapp";
}) {
  const tones = {
    primary: "bg-accent-amber text-white hover:bg-base-dark active:bg-base-dark",
    danger:
      "border border-red-200 text-red-700 hover:bg-red-600 hover:text-white hover:border-red-600 active:bg-red-600 active:text-white",
    ghost:
      "border border-base-dark/20 text-base-dark/70 hover:bg-base-dark hover:text-white active:bg-base-dark active:text-white",
    whatsapp: "bg-[#25D366] text-white hover:bg-[#128C4A] active:bg-[#128C4A]",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className={`inline-flex items-center gap-1.5 font-body text-xs font-semibold uppercase tracking-wider px-4 py-2.5 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-amber focus-visible:ring-offset-2 ${tones[tone]}`}
    >
      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
      {label}
    </button>
  );
}
