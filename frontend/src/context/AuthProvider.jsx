import { useEffect, useState } from "react";
import { getCurrentUser, loginUser, logoutUser } from "../services/authApi";
import { AuthContext } from "./AuthContext";

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Restore the session from the httpOnly cookies on first load.
  useEffect(() => {
    let isActive = true;

    getCurrentUser()
      .then((currentUser) => isActive && setUser(currentUser))
      .catch(() => isActive && setUser(null))
      .finally(() => isActive && setIsLoading(false));

    return () => {
      isActive = false;
    };
  }, []);

  const login = async (credentials) => setUser(await loginUser(credentials));

  const logout = async () => {
    await logoutUser();
    setUser(null);
  };

  return (
    <AuthContext value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext>
  );
}

export default AuthProvider;
