import { onAuthStateChanged, type User } from "firebase/auth";
import { useEffect, useState } from "react";
import { firebaseInit } from "../firebase/client";

export type AuthUserState =
  { status: "loading" } | { status: "unconfigured" } | { status: "signedOut" } | { status: "signedIn"; user: User };

function initialAuthState(): AuthUserState {
  return firebaseInit.ok ? { status: "loading" } : { status: "unconfigured" };
}

export function useAuthUser(): AuthUserState {
  const [state, setState] = useState<AuthUserState>(initialAuthState);

  useEffect(() => {
    if (!firebaseInit.ok) {
      return;
    }

    const { auth } = firebaseInit.clients;
    return onAuthStateChanged(auth, (user) => {
      setState(user ? { status: "signedIn", user } : { status: "signedOut" });
    });
  }, []);

  return state;
}
