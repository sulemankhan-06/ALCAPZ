//Client  Initialization

import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Authentication flow

import { supabase } from './supabase.js'

export async function signUp(email, password) {
  const { user, error } = await supabase.auth.signUp({ email, password })
  if (error) throw error
  return user
}

// User Login

export async function signIn(email, password) {
  const { user, session, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })
  if (error) throw error
  return { user, session }
}


// Logout

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}


// Session check

const { data: { session } } = await supabase.auth.getSession()
if (!session) {
   return res.status(401).json({ message: 'Unauthorized' })
}
