
import express from 'express'
import { supabase } from '../supabase.js'

const router = express.Router()

// Middleware to get user from token
async function getUserFromToken(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1]
  if (!token) return res.status(401).json({ message: 'No token provided' })

  const { data: { user }, error } = await supabase.auth.getUser(token)
  if (error || !user) return res.status(401).json({ message: 'Unauthorized' })

  req.user = user
  next()
}

// GET current user profile
router.get('/me', getUserFromToken, async (req, res) => {
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', req.user.id)
    .single()

  if (error) return res.status(400).json({ error: error.message })
  res.json({ user: req.user, profile })
})

// PATCH update profile
router.patch('/me', getUserFromToken, async (req, res) => {
  const { username } = req.body

  const { error } = await supabase
    .from('profiles')
    .update({ username })
    .eq('id', req.user.id)

  if (error) return res.status(400).json({ error: error.message })
  res.json({ message: 'Profile updated successfully' })
})

export default router
