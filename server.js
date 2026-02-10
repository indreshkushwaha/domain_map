const express = require('express')
const session = require('express-session')
const path = require('path')
const bcrypt = require('bcrypt')

const app = express()

const users = new Map()

app.set('view engine', 'ejs')
app.set('views', path.join(__dirname, 'views'))
app.use(express.urlencoded({ extended: true }))
app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))

app.use(
  session({
    secret: 'change-this-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true }
  })
)

function ensureAuth(req, res, next) {
  if (!req.session.user) return res.redirect('/login')
  next()
}

app.get('/', (req, res) => {
  if (req.session.user) return res.redirect('/' + req.session.user.username)
  res.redirect('/login')
})

app.get('/register', (req, res) => {
  res.render('register', { error: null })
})

app.post('/register', async (req, res) => {
  const { username, password } = req.body
  if (!username || !password) return res.render('register', { error: 'Missing fields' })
  if (users.has(username)) return res.render('register', { error: 'Username taken' })
  const hash = await bcrypt.hash(password, 10)
  users.set(username, { username, passwordHash: hash, links: [] })
  req.session.user = { username }
  res.redirect('/' + username)
})

app.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/' + req.session.user.username)
  res.render('login', { error: null })
})

app.post('/login', async (req, res) => {
  const { username, password } = req.body
  const user = users.get(username)
  if (!user) return res.render('login', { error: 'Invalid credentials' })
  const ok = await bcrypt.compare(password, user.passwordHash)
  if (!ok) return res.render('login', { error: 'Invalid credentials' })
  req.session.user = { username }
  res.redirect('/' + username)
})

app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login')
  })
})

app.get('/:username', ensureAuth, (req, res) => {
  const { username } = req.params
  if (req.session.user.username !== username) return res.status(403).send('Forbidden')
  const user = users.get(username)
  res.render('user', { username, links: user?.links || [] })
})

app.post('/:username/link', ensureAuth, (req, res) => {
  const { username } = req.params
  if (req.session.user.username !== username) return res.status(403).send('Forbidden')
  const domain = (req.body.domain || '').trim()
  if (!domain) return res.redirect('/' + username)
  let url = domain
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url
  try {
    const u = new URL(url)
    url = u.origin + (u.pathname === '/' ? '' : u.pathname)
  } catch {
    return res.redirect('/' + username)
  }
  const user = users.get(username)
  if (user) {
    user.links = user.links || []
    if (!user.links.includes(url)) user.links.push(url)
  }
  res.redirect('/' + username)
})

const port = process.env.PORT || 3000
app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}/`)
})
