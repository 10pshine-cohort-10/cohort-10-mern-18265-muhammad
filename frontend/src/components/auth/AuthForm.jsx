import { Loader2 } from "lucide-react";
import { Link } from "react-router";
import FormAlert from "./FormAlert";

function AuthForm({
  title,
  subtitle,
  notice,
  error,
  isSubmitting,
  submitLabel,
  pendingLabel,
  footer,
  onSubmit,
  children,
}) {
  return (
    <>
      <header className="mb-8">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          {title}
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-sepia">{subtitle}</p>
      </header>

      <form
        className="space-y-5"
        onSubmit={onSubmit}
        noValidate
        aria-busy={isSubmitting}
      >
        <FormAlert variant="success" message={error ? "" : notice} />
        <FormAlert message={error} />
        {children}
        <button
          type="submit"
          disabled={isSubmitting}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-btn bg-burgundy px-4 text-sm font-semibold text-ivory transition-colors hover:bg-burgundy/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-burgundy focus-visible:ring-offset-2 focus-visible:ring-offset-ivory disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting && (
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          )}
          {isSubmitting ? pendingLabel : submitLabel}
        </button>
      </form>

      <p className="mt-7 text-center text-sm text-sepia">
        {footer.text}{" "}
        <Link
          to={footer.to}
          className="rounded-sm font-medium text-burgundy underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/40"
        >
          {footer.linkLabel}
        </Link>
      </p>
    </>
  );
}

export default AuthForm;
