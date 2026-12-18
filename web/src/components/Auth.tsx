import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { PublicUser } from '../../../shared/types';
import { setCurrentUser } from '../lib/api';
import { logout as apiLogout, me } from '../lib/auth';

interface AuthApi {
  user: PublicUser | null;
  ready: boolean;
  signedIn: (u: PublicUser) => void;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthApi | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [ready, setReady] = useState(false);

  const signedIn = useCallback((u: PublicUser) => {
    setCurrentUser(u.last_name ?? u.name);
    setUser(u);
  }, []);

  useEffect(() => {
    void me().then((u) => {
      if (u) signedIn(u);
      setReady(true);
    });
  }, [signedIn]);

  const signOut = useCallback(async () => {
    await apiLogout();
    setCurrentUser('');
    setUser(null);
    location.hash = '#/login';
  }, []);

  return <Ctx.Provider value={{ user, ready, signedIn, signOut }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('AuthProvider の外で useAuth が呼ばれました');
  return v;
}
