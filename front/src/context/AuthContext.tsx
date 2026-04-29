import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { api, setTokens, setOnRefreshFailed } from '../services/api';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
  roleId?: number;
  locationId?: number | null;
  location?: string | null;
  initials: string;
  permissions?: string[];
}

interface AuthContextType {
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<{ success: boolean; twoFactorRequired?: boolean; userId?: number }>;
  verify2FA: (userId: number, code: string) => Promise<boolean>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
  isLoading: boolean;
  hasPermission: (permission: string) => boolean;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .map((s) => s[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch {
      // ignore
    }
    setTokens(null, null);
    setUser(null);
  }, []);

  useEffect(() => {
    setOnRefreshFailed(() => {
      setTokens(null, null);
      setUser(null);
    });
  }, []);

  useEffect(() => {
    const ref = typeof localStorage !== 'undefined' ? localStorage.getItem('refreshToken') : null;
    if (!ref) {
      setIsLoading(false);
      return;
    }
    api.auth
      .refresh()
      .then((data) => {
        if (data.accessToken) {
          setTokens(data.accessToken, data.refreshToken ?? ref);
          if (data.user) {
            const u = data.user as { id: number; name: string; email: string; role: string; permissions?: string[] };
            setUser({
              id: u.id,
              name: u.name,
              email: u.email,
              role: u.role,
              permissions: u.permissions,
              initials: getInitials(u.name),
            });
          } else {
            return api.auth.me().then((me) => {
              const u = me as { id: number; name: string; email: string; role: string; permissions?: string[] };
              setUser({
                id: u.id,
                name: u.name,
                email: u.email,
                role: u.role,
                permissions: u.permissions,
                initials: getInitials(u.name),
              });
            });
          }
        }
      })
      .catch(() => {
        setTokens(null, null);
        setUser(null);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      try {
        const data = await api.auth.login(email, password);
        if (data.twoFactorRequired) {
          return { success: false, twoFactorRequired: true, userId: data.userId };
        }
        if (data.accessToken && data.refreshToken) {
          setTokens(data.accessToken, data.refreshToken);
          const u = data.user as { id: number; name: string; email: string; role: string; permissions?: string[] };
          setUser({
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            permissions: u.permissions,
            initials: getInitials(u.name),
          });
          return { success: true };
        }
        return { success: false };
      } catch {
        return { success: false };
      }
    },
    []
  );

  const verify2FA = useCallback(
    async (userId: number, code: string): Promise<boolean> => {
      try {
        const data = await api.auth.twoFactorVerifyLogin(userId, code);
        setTokens(data.accessToken, data.refreshToken);
        const u = data.user as { id: number; name: string; email: string; role: string; permissions?: string[] };
        setUser({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          permissions: u.permissions,
          initials: getInitials(u.name),
        });
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (user.role === 'Super Admin') return true;
      return user.permissions?.includes(permission) ?? false;
    },
    [user]
  );

  const refreshUser = useCallback(async () => {
    try {
      const me = await api.auth.me();
      const u = me as { id: number; name: string; email: string; role: string; permissions?: string[] };
      setUser({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        permissions: u.permissions,
        initials: getInitials(u.name),
      });
    } catch {
      // ignore
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        verify2FA,
        logout,
        isAuthenticated: !!user,
        isLoading,
        hasPermission,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
