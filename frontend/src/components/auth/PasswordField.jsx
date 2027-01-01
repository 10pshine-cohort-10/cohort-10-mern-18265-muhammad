import { useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import TextField from "./TextField";

function PasswordField(props) {
  const [isVisible, setIsVisible] = useState(false);
  const ToggleIcon = isVisible ? EyeOff : Eye;

  return (
    <TextField
      {...props}
      icon={Lock}
      type={isVisible ? "text" : "password"}
      trailing={
        <button
          type="button"
          onClick={() => setIsVisible((visible) => !visible)}
          aria-label={isVisible ? "Hide password" : "Show password"}
          className="absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-btn text-sepia hover:bg-parchment hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/40"
        >
          <ToggleIcon aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
        </button>
      }
    />
  );
}

export default PasswordField;
