import { Loader2 } from "lucide-react";
import { Navigate, Outlet } from "react-router";
import { useAuth } from "../../hooks/useAuth";

// access="guest": signed-out only. access="private": signed-in only.
function RouteGuard({ access }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div role="status" className="flex min-h-dvh items-center justify-center">
        <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin text-burgundy" />
        <span className="sr-only">Loading</span>
      </div>
    );
  }

  if (access === "guest" && user) return <Navigate to="/" replace />;
  if (access === "private" && !user) return <Navigate to="/login" replace />;

  return <Outlet />;
}

export default RouteGuard;
