import { supabase } from '../supabase';

export interface AuthUser {
  uid: string;
  email: string;
}

export type AuthStateChangeCallback = (user: AuthUser | null) => void;

export const authService = {
  onAuthStateChanged: (callback: AuthStateChangeCallback) => {
    if (!supabase) {
      return () => {};
    }

    // Get current session initially
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        callback({
          uid: session.user.id,
          email: session.user.email || '',
        });
      } else {
        callback(null);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        callback({
          uid: session.user.id,
          email: session.user.email || '',
        });
      } else {
        callback(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  },

  signInWithEmail: async (email: string, password: string): Promise<AuthUser> => {
    if (!supabase) throw new Error("Supabase is not configured.");
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error("Authentication failed.");
    return {
      uid: data.user.id,
      email: data.user.email || '',
    };
  },

  signUpWithEmail: async (email: string, password: string): Promise<AuthUser> => {
    if (!supabase) throw new Error("Supabase is not configured.");
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error("Sign up failed.");
    return {
      uid: data.user.id,
      email: data.user.email || '',
    };
  },

  signInWithGoogle: async () => {
    if (!supabase) throw new Error("Supabase is not configured.");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin
      }
    });
    if (error) throw error;
  },

  signOut: async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }
};
