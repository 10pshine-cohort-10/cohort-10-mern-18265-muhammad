import { useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";

// Placeholder until the notes screen is built.
function HomePage() {
  useDocumentTitle("Home");
  const { user, logout } = useAuth();
  const [error, setError] = useState("");

  const handleLogout = () => logout().catch((reason) => setError(reason.message));

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="font-display text-3xl font-semibold break-words">
        Welcome, {user.name}.
      </h1>
      <p className="text-sm text-sepia">Your notes will appear here.</p>
      <button
        type="button"
        onClick={handleLogout}
        className="h-11 rounded-btn border border-paper-border bg-ivory px-5 text-sm font-medium hover:bg-linen"
      >
        Sign out
      </button>
      {error && (
        <p role="alert" className="text-sm text-burgundy">
          {error}
        </p>
      )}
    </main>
  );
}

export default HomePage;
