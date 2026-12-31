import { createClient } from '@/lib/supabase'

// True when the account has an authenticator and this session has not entered the code yet.
export async function codeRequired() {
  const { data, error } = await createClient().auth.mfa.getAuthenticatorAssuranceLevel()
  if (error) throw error
  return data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'
}
