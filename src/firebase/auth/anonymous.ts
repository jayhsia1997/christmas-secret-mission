import {
  signInAnonymously,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth'

export async function ensureAnonymousUser(auth: Auth): Promise<User> {
  const current = auth.currentUser
  if (current?.isAnonymous) {
    return current
  }

  if (current) {
    await signOut(auth)
  }

  const credential = await signInAnonymously(auth)
  if (!credential.user) {
    throw new Error('Anonymous sign-in failed')
  }
  return credential.user
}
