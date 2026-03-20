import { observable } from "@legendapp/state";
import { Session, User, AuthError } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { shareProfile } from "./shareStore";

export const authState = observable<{
  session: Session | null;
  user: User | null;
  loading: boolean;
  initialized: boolean;
}>({
  session: null,
  user: null,
  loading: false,
  initialized: false,
});

function syncUserToShareProfile(user: User) {
  shareProfile.userId.set(user.id);
  if (!shareProfile.displayName.peek()) {
    const name =
      user.user_metadata?.display_name ||
      user.email?.split("@")[0] ||
      "";
    if (name) {
      shareProfile.displayName.set(name);
    }
  }
}

export async function initAuth() {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session?.user) {
    authState.set({
      session,
      user: session.user,
      loading: false,
      initialized: true,
    });
    syncUserToShareProfile(session.user);
  } else {
    authState.set({
      session: null,
      user: null,
      loading: false,
      initialized: true,
    });
  }

  supabase.auth.onAuthStateChange((_event, session) => {
    authState.session.set(session);
    authState.user.set(session?.user ?? null);
    if (session?.user) {
      syncUserToShareProfile(session.user);
    }
  });
}

export async function signUp(
  email: string,
  password: string,
  displayName?: string
): Promise<{ error: AuthError | null }> {
  authState.loading.set(true);
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName || email.split("@")[0] },
    },
  });
  authState.loading.set(false);
  return { error };
}

export async function signIn(
  email: string,
  password: string
): Promise<{ error: AuthError | null }> {
  authState.loading.set(true);
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  authState.loading.set(false);
  return { error };
}

export async function signInAnonymously(): Promise<{
  error: AuthError | null;
}> {
  authState.loading.set(true);
  const { error } = await supabase.auth.signInAnonymously();
  authState.loading.set(false);
  return { error };
}

export async function signOut(): Promise<{ error: AuthError | null }> {
  authState.loading.set(true);
  const { error } = await supabase.auth.signOut();
  if (!error) {
    authState.session.set(null);
    authState.user.set(null);
  }
  authState.loading.set(false);
  return { error };
}
