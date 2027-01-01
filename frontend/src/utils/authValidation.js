// Mirrors backend/src/modules/auth/auth.validation.js
export const LIMITS = { name: 50, email: 254 };
const PASSWORD_MAX = 128;
const PASSWORD_MAX_BYTES = 72;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PASSWORD_RULES = [
  { label: "At least 8 characters", test: (v) => v.length >= 8 },
  { label: "One lowercase letter", test: (v) => /[a-z]/.test(v) },
  { label: "One uppercase letter", test: (v) => /[A-Z]/.test(v) },
  { label: "One number", test: (v) => /\d/.test(v) },
  { label: "One special character", test: (v) => /[^A-Za-z0-9]/.test(v) },
];

function emailError(email) {
  if (!email) return "Email is required.";
  if (email.length > LIMITS.email) return "Email is too long.";
  if (!EMAIL_PATTERN.test(email)) return "Enter a valid email address.";
  return "";
}

function passwordSizeError(password) {
  const bytes = new TextEncoder().encode(password).length;
  if (password.length > PASSWORD_MAX || bytes > PASSWORD_MAX_BYTES) {
    return "Password is too long.";
  }
  return "";
}

const normalizeEmail = (email) => email.trim().toLowerCase();

export function validateLogin({ email, password }) {
  const payload = { email: normalizeEmail(email), password };
  let passwordError = passwordSizeError(password);
  if (!password) passwordError = "Password is required.";
  else if (!password.trim()) passwordError = "Password cannot contain only spaces.";

  return {
    payload,
    errors: { email: emailError(payload.email), password: passwordError },
  };
}

export function validateRegister({ name, email, password, confirmPassword }) {
  const payload = {
    name: name.trim(),
    email: normalizeEmail(email),
    password,
  };

  let nameError = "";
  if (payload.name.length < 2) nameError = "Name must be at least 2 characters.";
  else if (payload.name.length > LIMITS.name) nameError = "Name is too long.";

  const unmet = PASSWORD_RULES.find((rule) => !rule.test(password));
  const passwordError = unmet
    ? `Password needs: ${unmet.label.toLowerCase()}.`
    : passwordSizeError(password);

  let confirmError = "";
  if (!confirmPassword) confirmError = "Please confirm your password.";
  else if (confirmPassword !== password) confirmError = "Passwords do not match.";

  return {
    payload,
    errors: {
      name: nameError,
      email: emailError(payload.email),
      password: passwordError,
      confirmPassword: confirmError,
    },
  };
}
