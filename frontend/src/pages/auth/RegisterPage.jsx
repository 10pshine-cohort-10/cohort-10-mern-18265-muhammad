import { Mail, User } from "lucide-react";
import { useNavigate } from "react-router";
import AuthForm from "../../components/auth/AuthForm";
import PasswordChecklist from "../../components/auth/PasswordChecklist";
import PasswordField from "../../components/auth/PasswordField";
import TextField from "../../components/auth/TextField";
import { useAuthForm } from "../../hooks/useAuthForm";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { registerUser } from "../../services/authApi";
import { LIMITS, validateRegister } from "../../utils/authValidation";

const INITIAL_VALUES = { name: "", email: "", password: "", confirmPassword: "" };

function RegisterPage() {
  useDocumentTitle("Create account");
  const navigate = useNavigate();

  const createAccount = async (details) => {
    await registerUser(details);
    // Registering does not start a session, so send the user to sign in.
    navigate("/login", {
      replace: true,
      state: { email: details.email, notice: "Account created. Sign in to continue." },
    });
  };

  const { values, formError, isSubmitting, handleSubmit, fieldProps } =
    useAuthForm({
      initialValues: INITIAL_VALUES,
      validate: validateRegister,
      onValid: createAccount,
      toFieldErrors: (error) =>
        error.status === 409
          ? { email: "An account with this email already exists." }
          : null,
    });

  return (
    <AuthForm
      title="Start your journal."
      subtitle="Create an account to keep your thoughts in one place."
      error={formError}
      isSubmitting={isSubmitting}
      submitLabel="Create account"
      pendingLabel="Creating account…"
      footer={{ text: "Already have an account?", to: "/login", linkLabel: "Sign in" }}
      onSubmit={handleSubmit}
    >
      <TextField
        {...fieldProps("name")}
        label="Name"
        icon={User}
        autoComplete="name"
        placeholder="Your name"
        maxLength={LIMITS.name}
        required
      />
      <TextField
        {...fieldProps("email")}
        label="Email address"
        icon={Mail}
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        maxLength={LIMITS.email}
        required
      />
      <PasswordField
        {...fieldProps("password")}
        label="Password"
        autoComplete="new-password"
        placeholder="Create a password"
        required
      />
      <PasswordChecklist password={values.password} />
      <PasswordField
        {...fieldProps("confirmPassword")}
        label="Confirm password"
        autoComplete="new-password"
        placeholder="Type it again"
        required
      />
    </AuthForm>
  );
}

export default RegisterPage;
