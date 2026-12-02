export type FirebaseClientConfig = {
  apiKey: string
  authDomain: string
  projectId: string
  storageBucket: string
  messagingSenderId: string
  appId: string
}

const ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
] as const

type FirebaseEnvKey = (typeof ENV_KEYS)[number]

const CONFIG_KEYS = [
  'apiKey',
  'authDomain',
  'projectId',
  'storageBucket',
  'messagingSenderId',
  'appId',
] as const satisfies readonly (keyof FirebaseClientConfig)[]

function readRequired(
  env: Record<string, string | undefined>,
  key: FirebaseEnvKey,
): string {
  const value = env[key]?.trim()
  if (!value) {
    throw new Error(`Missing required Firebase env var: ${key}`)
  }
  return value
}

export function readFirebaseConfig(
  env: Record<string, string | undefined>,
): FirebaseClientConfig {
  const values = ENV_KEYS.map((key) => readRequired(env, key))
  return Object.fromEntries(
    CONFIG_KEYS.map((key, index) => [key, values[index]]),
  ) as FirebaseClientConfig
}
