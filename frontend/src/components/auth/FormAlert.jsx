import { CircleAlert, CircleCheck } from "lucide-react";

const VARIANTS = {
  error: {
    Icon: CircleAlert,
    role: "alert",
    box: "border-burgundy/25 bg-burgundy/5 text-burgundy",
  },
  success: {
    Icon: CircleCheck,
    role: "status",
    box: "border-brass/40 bg-brass/10 text-ink",
  },
};

function FormAlert({ variant = "error", message }) {
  if (!message) return null;
  const { Icon, role, box } = VARIANTS[variant];

  return (
    <div
      role={role}
      className={`flex items-start gap-2.5 rounded-btn border px-3.5 py-3 text-sm leading-snug ${box}`}
    >
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="min-w-0 break-words">{message}</p>
    </div>
  );
}

export default FormAlert;
