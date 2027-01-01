import { Mail } from "lucide-react";
import { useLocation } from "react-router";
import AuthForm from "../../components/auth/AuthForm";
import PasswordField from "../../components/auth/PasswordField";
import TextField from "../../components/auth/TextField";
import { useAuth } from "../../hooks/useAuth";
import { useAuthForm } from "../../hooks/useAuthForm";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { LIMITS, validateLogin } from "../../utils/authValidation";

function LoginPage() {
  useDocumentTitle("Sign in");
  const { login } = useAuth();
  const { state } = useLocation(); // set by RegisterPage
  const { formError, isSubmitting, handleSubmit, fieldProps } = useAuthForm({
    initialValues: { email: state?.email ?? "", password: "" },
    validate: validateLogin,
    onValid: login,
  });

  return (
    <AuthForm
      title="Welcome back."
      subtitle="Sign in to return to your notes and pick up where you left off."
      notice={state?.notice}
      error={formError}
      isSubmitting={isSubmitting}
      submitLabel="Sign in"
      pendingLabel="Signing in…"
      footer={{ text: "New to Nukta?", to: "/register", linkLabel: "Create an account" }}
      onSubmit={handleSubmit}
    >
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
        autoComplete="current-password"
        placeholder="Enter your password"
        required
      />
    </AuthForm>
  );
}

export default LoginPage;
