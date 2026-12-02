import {
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  type Auth,
} from 'firebase/auth'

const EMAIL_FOR_SIGN_IN_KEY = 'emailForSignIn'

export function storeEmailForSignIn(email: string): void {
  window.localStorage.setItem(EMAIL_FOR_SIGN_IN_KEY, email.trim())
}

export function readEmailForSignIn(): string | null {
  return window.localStorage.getItem(EMAIL_FOR_SIGN_IN_KEY)
}

export function clearEmailForSignIn(): void {
  window.localStorage.removeItem(EMAIL_FOR_SIGN_IN_KEY)
}

export function getHostEmailLinkContinueUrl(origin = window.location.origin): string {
  return `${origin.replace(/\/$/, '')}/host`
}

export async function sendHostEmailLink(
  auth: Auth,
  email: string,
): Promise<void> {
  const trimmed = email.trim()
  await sendSignInLinkToEmail(auth, trimmed, {
    url: getHostEmailLinkContinueUrl(),
    handleCodeInApp: true,
  })
  storeEmailForSignIn(trimmed)
}

export function isHostEmailSignInLink(
  auth: Auth,
  link = window.location.href,
): boolean {
  return isSignInWithEmailLink(auth, link)
}

export async function completeHostEmailLinkSignIn(
  auth: Auth,
  email: string,
  link = window.location.href,
): Promise<void> {
  await signInWithEmailLink(auth, email.trim(), link)
  clearEmailForSignIn()
}
