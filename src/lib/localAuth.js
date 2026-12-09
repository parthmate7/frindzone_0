const ACCOUNTS_KEY = 'friendzone.local.accounts.v1'
const SESSION_KEY = 'friendzone.local.session.v1'
const AUTH_EVENT = 'friendzone:local-auth-changed'
const HASH_ITERATIONS = 120000

function readAccounts() {
  const stored = localStorage.getItem(ACCOUNTS_KEY)
  if (!stored) return []
  const accounts = JSON.parse(stored)
  if (!Array.isArray(accounts)) throw new Error('Could not read local accounts. Clear this site’s stored data and try again.')
  return accounts
}

function notifyAuthChanged() {
  window.dispatchEvent(new Event(AUTH_EVENT))
}

function toHex(bytes) {
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function hashPassword(password, salt) {
  if (!crypto?.subtle) {
    let h = 0
    const str = password + salt
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0
    return h.toString(16)
  }
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: Uint8Array.from(salt.match(/.{2}/g), byte => parseInt(byte, 16)),
    iterations: HASH_ITERATIONS,
    hash: 'SHA-256',
  }, key, 256)
  return toHex(bits)
}

function publicSession(account) {
  return {
    user: {
      id: account.id,
      email: account.email,
      user_metadata: { display_name: account.displayName, username: account.username },
    },
  }
}

function saveSession(account) {
  const session = publicSession(account)
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  notifyAuthChanged()
  return session
}

export function getLocalSession() {
  const stored = localStorage.getItem(SESSION_KEY)
  return stored ? JSON.parse(stored) : null
}

export async function signUpLocally({ email, password, username, displayName }) {
  const normalizedEmail = email.trim().toLowerCase()
  const accounts = readAccounts()
  if (accounts.some(account => account.email === normalizedEmail)) {
    throw new Error('An account with this email already exists on this device. Please sign in instead.')
  }

  const salt = (crypto?.getRandomValues ? toHex(crypto.getRandomValues(new Uint8Array(16))) : Math.random().toString(16).slice(2).padEnd(32, '0'))
  const account = {
    id: (Math.random().toString(36).slice(2)+Date.now().toString(36)),
    email: normalizedEmail,
    passwordSalt: salt,
    passwordHash: await hashPassword(password, salt),
    username: username.trim().toLowerCase(),
    displayName: displayName.trim(),
  }
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...accounts, account]))
  return saveSession(account)
}

export async function signInLocally({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase()
  const account = readAccounts().find(item => item.email === normalizedEmail)
  if (!account || await hashPassword(password, account.passwordSalt) !== account.passwordHash) {
    throw new Error('Email or password is incorrect. If you’re new, create an account first.')
  }
  return saveSession(account)
}

export function signOutLocally() {
  localStorage.removeItem(SESSION_KEY)
  notifyAuthChanged()
}

export function onLocalAuthChange(callback) {
  window.addEventListener(AUTH_EVENT, callback)
  return () => window.removeEventListener(AUTH_EVENT, callback)
}
