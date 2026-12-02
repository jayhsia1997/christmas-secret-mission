import { signInAnonymously, signOut, type Auth, type User } from "firebase/auth";

async function signInFreshAnonymous(auth: Auth): Promise<User> {
  const credential = await signInAnonymously(auth);
  if (!credential.user) {
    throw new Error("Anonymous sign-in failed");
  }
  return credential.user;
}

export async function ensureAnonymousUser(auth: Auth): Promise<User> {
  const current = auth.currentUser;
  if (current?.isAnonymous) {
    return current;
  }

  if (current) {
    await signOut(auth);
  }

  return signInFreshAnonymous(auth);
}

/** Drop the current Anonymous session and create a new one (new Player seat). */
export async function switchAnonymousUser(auth: Auth): Promise<User> {
  if (auth.currentUser) {
    await signOut(auth);
  }
  return signInFreshAnonymous(auth);
}
