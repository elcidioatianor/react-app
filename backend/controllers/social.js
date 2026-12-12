const crypto = require('crypto')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { Op } = require('sequelize')
const { OAuth2Client } = require('google-auth-library')
const { User } = require('../database/models')
const { isValidMzPhone, normalizePhone, phoneVariants } = require('../lib/phone')
const { notify } = require('../services/orderEvents')

const clientId = () => process.env.GOOGLE_CLIENT_ID || ''
let client = null
const googleClient = () => (client ||= new OAuth2Client(clientId()))

// GET /auth/providers — que logins sociais estão activos (o frontend esconde os botões dos inactivos)
exports.providers = (req, res) => {
  res.json({ google: clientId() || null })
}

async function verifyGoogle(credential) {
  const ticket = await googleClient().verifyIdToken({ idToken: credential, audience: clientId() })
  const p = ticket.getPayload()
  if (!p?.sub) throw new Error('Token sem identificador')
  return { sub: p.sub, email: p.email_verified ? String(p.email).toLowerCase() : null, name: p.name || p.given_name || 'Cliente', picture: p.picture || null }
}

/**
 * POST /auth/google { credential } — ID token devolvido pelo botão "Iniciar sessão com Google".
 * - Conta já ligada ao Google → inicia sessão.
 * - E-mail verificado igual ao de uma conta existente → liga a conta e inicia sessão.
 * - Caso contrário → pede o telemóvel (obrigatório para entregas) antes de criar a conta.
 */
exports.googleLogin = (startSession, publicUser) => async (req, res) => {
  if (!clientId()) return res.status(503).json({ message: 'Login com Google não está configurado.' })
  let g
  try {
    g = await verifyGoogle(req.body.credential)
  } catch {
    return res.status(401).json({ message: 'Não foi possível validar a conta Google. Tente novamente.' })
  }

  try {
    let user = await User.findOne({ where: { googleId: g.sub } })
    if (!user && g.email) {
      user = await User.findOne({ where: { email: g.email } })
      if (user) {
        user.googleId = g.sub
        if (!user.avatarUrl && g.picture) user.avatarUrl = g.picture
      }
    }
    if (user) {
      if (user.isSuspended) return res.status(403).json({ message: 'Conta suspensa. Contacte o apoio ao cliente.' })
      const accessToken = await startSession(res, user)
      return res.json({ user: await publicUser(user), accessToken })
    }

    // Conta nova: token de registo de curta duração com os dados verificados do Google
    const signupToken = jwt.sign({ kind: 'google-signup', ...g }, process.env.JWT_SECRET, { expiresIn: '20m' })
    res.json({ needsPhone: true, signupToken, profile: { name: g.name, email: g.email, picture: g.picture } })
  } catch (err) {
    console.error('Google login:', err)
    res.status(500).json({ message: 'Erro ao iniciar sessão com Google.' })
  }
}

// POST /auth/google/complete { signupToken, phone, role }
exports.googleComplete = (startSession, publicUser) => async (req, res) => {
  let g
  try {
    g = jwt.verify(req.body.signupToken, process.env.JWT_SECRET)
    if (g.kind !== 'google-signup') throw new Error()
  } catch {
    return res.status(400).json({ message: 'O pedido expirou. Volte a entrar com o Google.' })
  }
  const { phone } = req.body
  // Conta nova é sempre de cliente; vender exige candidatura aprovada (KYC)
  const role = 'client'
  const wantsToSell = req.body.role === 'seller'
  if (!isValidMzPhone(phone)) return res.status(400).json({ message: 'Número de telemóvel moçambicano inválido.' })
  if (req.body.acceptTerms !== true) return res.status(400).json({ code: 'TERMS_REQUIRED', message: 'Aceite os Termos e Condições e a Política de Privacidade.' })

  try {
    if (await User.findOne({ where: { googleId: g.sub } })) return res.status(409).json({ message: 'Esta conta Google já está registada. Entre novamente.' })
    if (await User.findOne({ where: { phone: { [Op.in]: phoneVariants(phone) } } })) {
      return res.status(409).json({ message: 'Já existe uma conta com este telemóvel. Entre com a senha e ligue o Google depois.' })
    }
    const user = await User.create({
      name: g.name,
      email: g.email && !(await User.findOne({ where: { email: g.email } })) ? g.email : null,
      phone: normalizePhone(phone),
      // Senha aleatória inutilizável; o utilizador pode definir uma em "Esqueci-me da senha"
      password: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10),
      googleId: g.sub,
      avatarUrl: g.picture,
      role,
    })
    await require('../services/legal').accept(user, ['terms', 'privacy'], { context: 'signup', req }).catch((e) => console.error('[legal.signup]', e.message))
    const accessToken = await startSession(res, user)
    await notify(user.id, {
      type: 'system',
      title: `Bem-vindo à DUBANING, ${user.name.split(' ')[0]}!`,
      body: wantsToSell ? 'Para vender, envie a sua candidatura: dados da loja e documento de identificação.' : 'A sua conta foi criada com o Google.',
      link: wantsToSell ? '/account/sell' : '/',
    })
    res.status(201).json({ user: await publicUser(user), accessToken })
  } catch (err) {
    console.error('Google complete:', err)
    res.status(500).json({ message: 'Erro ao criar a conta.' })
  }
}
