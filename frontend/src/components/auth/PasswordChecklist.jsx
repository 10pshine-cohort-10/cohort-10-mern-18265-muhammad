import { Check, Circle } from "lucide-react";
import { PASSWORD_RULES } from "../../utils/authValidation";

function PasswordChecklist({ password }) {
  return (
    <ul
      aria-label="Password requirements"
      className="-mt-2 grid gap-1.5 text-xs sm:grid-cols-2"
    >
      {PASSWORD_RULES.map(({ label, test }) => {
        const isMet = test(password);
        const Icon = isMet ? Check : Circle;

        return (
          <li
            key={label}
            className={`flex items-center gap-2 ${isMet ? "text-ink" : "text-sepia"}`}
          >
            <Icon
              aria-hidden="true"
              className={`h-3.5 w-3.5 shrink-0 ${isMet ? "text-brass" : "text-sepia/40"}`}
            />
            {label}
            <span className="sr-only">{isMet ? " (met)" : " (not met)"}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default PasswordChecklist;
