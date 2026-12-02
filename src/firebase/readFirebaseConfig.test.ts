import { describe, expect, it } from 'vitest'
import { readFirebaseConfig } from './readFirebaseConfig'

const completeEnv = {
  VITE_FIREBASE_API_KEY: 'test-api-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'example.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'example',
  VITE_FIREBASE_STORAGE_BUCKET: 'example.appspot.com',
  VITE_FIREBASE_MESSAGING_SENDER_ID: '1234567890',
  VITE_FIREBASE_APP_ID: '1:1234567890:web:abcdef',
}

describe('readFirebaseConfig', () => {
  it('maps Vite env vars into a Firebase client config', () => {
    expect(readFirebaseConfig(completeEnv)).toEqual({
      apiKey: 'test-api-key',
      authDomain: 'example.firebaseapp.com',
      projectId: 'example',
      storageBucket: 'example.appspot.com',
      messagingSenderId: '1234567890',
      appId: '1:1234567890:web:abcdef',
    })
  })

  it('throws when a required env var is missing', () => {
    const { VITE_FIREBASE_PROJECT_ID: _, ...incomplete } = completeEnv
    expect(() => readFirebaseConfig(incomplete)).toThrow(
      /VITE_FIREBASE_PROJECT_ID/,
    )
  })

  it('throws when a required env var is blank', () => {
    expect(() =>
      readFirebaseConfig({
        ...completeEnv,
        VITE_FIREBASE_API_KEY: '   ',
      }),
    ).toThrow(/VITE_FIREBASE_API_KEY/)
  })
})
