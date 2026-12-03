import { app } from 'electron'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

/**
 * A random id for this computer, made on first launch and never synced. Day log pages carry
 * it so each computer writes only its own pages.
 */
let cached = ''

export function getInstallId() {
  if (cached) return cached
  const file = path.join(app.getPath('userData'), 'install-id')
  try {
    const text = fs.readFileSync(file, 'utf8').trim()
    if (/^[a-f0-9]{12}$/.test(text)) {
      cached = text
      return cached
    }
  } catch {
    // First launch: made below.
  }
  cached = crypto.randomBytes(6).toString('hex')
  try {
    fs.writeFileSync(file, `${cached}\n`, 'utf8')
  } catch (error) {
    console.error('Could not save the install id:', error.message)
  }
  return cached
}
