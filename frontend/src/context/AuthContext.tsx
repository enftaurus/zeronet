import React, { createContext, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import type { User } from '../types';
import { api } from '../services/api';

interface AuthContextType {
  user: User | null;
  loading: boolean;          // true while checking cookie on mount
  setUser: (user: User | null) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);  // start loading until cookie checked

  // On every mount (page load / refresh), try to restore the session from
  // the httpOnly JWT cookie via GET /api/me.
  useEffect(() => {
    api.get<{ success: boolean; user: User }>('/me')
      .then(data => { if (data.success) setUser(data.user) })
      .catch(() => { /* 401 = not logged in, just stay as null */ })
      .finally(() => setLoading(false));
  }, []);

  const logout = () => {
    api.post<{ success: boolean }>('/logout', {})
      .catch(err => console.error('Server logout failed:', err));
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, setUser, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
