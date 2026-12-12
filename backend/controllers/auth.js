const crypto = require('crypto')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { Op } = require('sequelize')
const { User, Store, PasswordReset } = require('../database/models')
const error_codes = require('./errors')
const { AuthError } = error_codes
const { normalizePhone, isValidMzPhone, phoneVariants, maskPhone, maskEmail } = require('../lib/phone')
const notifier = require('../services/notifier')
const { notify } = require('../services/orderEvents')

const ACCESS_TTL = process.env.JWT_ACCESS_TTL || '15m'
const REFRESH_TTL_DAYS = 7
const RESET_CODE_TTL_MIN = 15
const RESET_MAX_ATTEMPTS = 5
const PASSWORD_MIN = 8

const generateAccessToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: ACCESS_TTL })

const generateRefreshToken = (user) =>
  jwt.sign({ sub: user.id, jti: crypto.randomBytes(8).toString('hex') }, process.env.JWT_REFRESH_SECRET, { expiresIn: `${REFRESH_TTL_DAYS}d` })

const setRefreshToken = (res, refreshToken) => {
  const isProduction = process.env.NODE_ENV === 'production'
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'strict' : 'Lax',
    path: '/auth/refresh',
    maxAge: REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000
  })
}

const getAccessToken = (req) => {
  const authHeader = req.headers.authorization
  if (!authHeader) return null
  const [, accessToken] = authHeader.split(' ')
  return accessToken
}

// Força mínima da senha: 8+ caracteres com letras e números
function passwordProblem(password) {
  if (!password || password.length < PASSWORD_MIN) return `A senha deve ter pelo menos ${PASSWORD_MIN} caracteres.`
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'A senha deve conter letras e números.'
  return null
}

async function findByCredential(credential) {
  const value = String(credential || '').trim()
  if (!value) return null
  if (value.includes('@')) return User.findOne({ where: { email: value.toLowerCase() } })
  return User.findOne({ where: { phone: { [Op.in]: phoneVariants(value) } } })
}

async function startSession(res, user) {
  const accessToken = generateAccessToken(user)
  const refreshToken = generateRefreshToken(user)
  user.refreshTokenHash = await bcrypt.hash(refreshToken, 10)
  user.lastLoginAt = new Date()
  user.isActive = true
  await user.save()
  setRefreshToken(res, refreshToken)
  return accessToken
}

async function publicUser(user) {
  const store = user.role === 'seller' || user.role === 'admin'
    ? await Store.findOne({ where: { ownerId: user.id }, attributes: ['id', 'name', 'logoUrl', 'verified'] })
    : null
  const { prefsOf } = require('../services/alerts')
  return { ...user.toSafeJSON(), notificationPrefs: prefsOf(user), store }
}

/** GET/PUT /auth/preferences — alertas por SMS (os de segurança não podem ser desligados). */
exports.getPreferences = async (req, res) => {
  const user = await User.findByPk(req.user.id)
  res.json(require('../services/alerts').prefsOf(user))
}
exports.savePreferences = async (req, res) => {
  const { prefsOf, DEFAULT_PREFS } = require('../services/alerts')
  const user = await User.findByPk(req.user.id)
  const next = { ...prefsOf(user) }
  for (const k of Object.keys(DEFAULT_PREFS)) if (typeof req.body[k] === 'boolean') next[k] = req.body[k]
  user.notificationPrefs = next
  await user.save()
  res.json(next)
}

// middleware legado (rotas novas usam middleware/auth.js)
exports.authenticate = (req, res, next) => {
  try {
    const accessToken = getAccessToken(req)
    if (!accessToken) return res.status(401).json({ code: error_codes.ENOACCESS })
    req.payload = jwt.verify(accessToken, process.env.JWT_SECRET)
    next()
  } catch {
    return res.status(401).json({ code: error_codes.EACCESS_EXPIRED })
  }
}

exports.register = async (req, res) => {
  try {
    const { name, phone, email, password } = req.body
    // Toda a conta nova é de cliente. O papel de vendedor só é dado quando a equipa aprova a
    // candidatura (KYC); "Quero vender" apenas encaminha para essa candidatura.
    const role = 'client'
    const wantsToSell = req.body.role === 'seller'

    if (!name || !phone || !password) {
      return res.status(400).json({ code: error_codes.ENOCREDENTIALS, message: 'Preencha nome, telefone e senha.' })
    }
    if (req.body.acceptTerms !== true) {
      return res.status(400).json({ code: 'TERMS_REQUIRED', message: 'Aceite os Termos e Condições e a Política de Privacidade para criar a conta.' })
    }
    if (!isValidMzPhone(phone)) {
      return res.status(400).json({ code: error_codes.ENOCREDENTIALS, message: 'Número de telemóvel moçambicano inválido.' })
    }
    const weak = passwordProblem(password)
    if (weak) return res.status(400).json({ code: error_codes.ENOCREDENTIALS, message: weak })

    if (await User.findOne({ where: { phone: { [Op.in]: phoneVariants(phone) } } })) {
      return res.status(409).json({ code: error_codes.EEXIST, message: 'Já existe uma conta com este telefone.' })
    }
    const normalizedEmail = email ? String(email).trim().toLowerCase() : null
    if (normalizedEmail && await User.findOne({ where: { email: normalizedEmail } })) {
      return res.status(409).json({ code: error_codes.EEXIST, message: 'Já existe uma conta com este e-mail.' })
    }

    const user = await User.create({
      name: String(name).trim(),
      phone: normalizePhone(phone),
      email: normalizedEmail,
      password: await bcrypt.hash(password, 10),
      role,
    })

    // Prova da aceitação (versão, hash do texto, IP e navegador)
    await require('../services/legal').accept(user, ['terms', 'privacy'], { context: 'signup', req }).catch((e) => console.error('[legal.signup]', e.message))
    const accessToken = await startSession(res, user)
    await notify(user.id, {
      type: 'system',
      title: `Bem-vindo à DUBANING, ${user.name.split(' ')[0]}!`,
      body: wantsToSell ? 'Para vender, envie a sua candidatura: dados da loja e documento de identificação. A equipa verifica em 1 a 2 dias úteis.' : 'Explore milhares de produtos de vendedores em todo o Moçambique.',
      link: wantsToSell ? '/account/sell' : '/',
    })

    return res.status(201).json({ message: 'Conta criada com sucesso', user: await publicUser(user), accessToken })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ code: error_codes.EREGISTER, message: 'Erro ao criar conta.' })
  }
}

exports.login = async (req, res) => {
  try {
    const { credential, password } = req.body
    if (!credential || !password) {
      return res.status(400).json({ code: error_codes.ENOCREDENTIALS, message: 'Indique telefone/e-mail e senha.' })
    }
    const user = await findByCredential(credential)
    // Mensagem genérica: não revelar se a conta existe
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ code: error_codes.EPASSWD_INCORRECT, message: 'Credenciais inválidas.' })
    }
    if (user.isSuspended) {
      return res.status(403).json({ code: error_codes.ESUSPENDED, message: 'Conta suspensa. Contacte o apoio ao cliente.' })
    }

    const accessToken = await startSession(res, user)
    return res.json({ user: await publicUser(user), accessToken })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ code: error_codes.ELOGIN, message: 'Erro ao iniciar sessão.' })
  }
}

exports.refresh = async (req, res) => {
  const allowed = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',')
  if (req.headers.origin && !allowed.includes(req.headers.origin)) {
    return res.status(403).end()
  }

  const fail = (code, message) => res.status(401).json({ code, message })
  const refreshToken = req.cookies.refreshToken
  if (!refreshToken) return fail(error_codes.ENOREFRESH, 'Sessão inexistente.')

  let payload
  try {
    payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET)
  } catch {
    return fail(error_codes.EREFRESH_INVALID, 'Sessão expirada.')
  }

  try {
    const user = await User.findByPk(payload.sub)
    if (!user || !user.refreshTokenHash || user.isSuspended) {
      return fail(error_codes.ESESSION_INVALID, 'Sessão inválida.')
    }

    const isValid = await bcrypt.compare(refreshToken, user.refreshTokenHash)
    if (!isValid) {
      // Token já rodado foi reutilizado: possível roubo de sessão → terminar todas as sessões
      user.refreshTokenHash = null
      user.isActive = false
      await user.save()
      res.clearCookie('refreshToken', { path: '/auth/refresh' })
      return fail(error_codes.EREFRESH_INVALID, 'Sessão inválida.')
    }

    const accessToken = await startSession(res, user)
    return res.json({ accessToken })
  } catch (err) {
    console.error('Refresh error:', err)
    return res.status(500).json({ code: error_codes.EREFRESH })
  }
}

exports.profile = async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id)
    res.json(await publicUser(user))
  } catch (err) {
    console.error(err)
    res.status(500).json({ code: error_codes.EINTERNAL })
  }
}

// PUT /auth/profile — dados pessoais
exports.updateProfile = async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id)
    const { name, email, avatarUrl } = req.body

    if (name !== undefined) {
      if (String(name).trim().length < 2) return res.status(400).json({ message: 'Nome inválido.' })
      user.name = String(name).trim()
    }
    if (email !== undefined) {
      const normalized = email ? String(email).trim().toLowerCase() : null
      if (normalized && normalized !== user.email) {
        if (await User.findOne({ where: { email: normalized, id: { [Op.ne]: user.id } } })) {
          return res.status(409).json({ message: 'Este e-mail já está associado a outra conta.' })
        }
      }
      user.email = normalized
    }
    if (avatarUrl !== undefined) user.avatarUrl = avatarUrl || null

    await user.save()
    res.json(await publicUser(user))
  } catch (err) {
    if (err.name === 'SequelizeValidationError') return res.status(400).json({ message: 'Dados inválidos: verifique o e-mail.' })
    console.error(err)
    res.status(500).json({ message: 'Erro ao actualizar perfil.' })
  }
}

// PUT /auth/password — alterar senha com a senha actual
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body
    const user = await User.findByPk(req.user.id)
    if (!currentPassword || !(await bcrypt.compare(currentPassword, user.password))) {
      return res.status(400).json({ message: 'A senha actual está incorrecta.' })
    }
    const weak = passwordProblem(newPassword)
    if (weak) return res.status(400).json({ message: weak })
    if (await bcrypt.compare(newPassword, user.password)) {
      return res.status(400).json({ message: 'A nova senha deve ser diferente da actual.' })
    }

    user.password = await bcrypt.hash(newPassword, 10)
    const accessToken = await startSession(res, user) // invalida outras sessões (novo refresh token)
    await notify(user.id, { type: 'security', title: 'Senha alterada', body: 'A senha da sua conta foi alterada. Se não foi você, contacte o apoio imediatamente.' })
    require('../services/alerts').sms(user.id, 'password_changed')
    res.json({ message: 'Senha alterada com sucesso.', accessToken })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Erro ao alterar a senha.' })
  }
}

/**
 * POST /auth/forgot { credential } — envia um código de 6 dígitos por SMS (ou e-mail).
 * Responde sempre da mesma forma, exista ou não a conta, para não revelar utilizadores.
 */
exports.forgotPassword = async (req, res) => {
  try {
    const { credential } = req.body
    if (!credential) return res.status(400).json({ message: 'Indique o telefone ou e-mail da conta.' })

    const user = await findByCredential(credential)
    const channel = String(credential).includes('@') ? 'email' : 'sms'
    const destination = channel === 'email' ? maskEmail(String(credential).toLowerCase()) : maskPhone(credential)
    const response = { message: 'Se existir uma conta com estes dados, enviámos um código de verificação.', channel, destination, expiresInMinutes: RESET_CODE_TTL_MIN }

    if (!user || user.isSuspended) return res.json(response)

    // Invalida códigos anteriores
    await PasswordReset.update({ usedAt: new Date() }, { where: { userId: user.id, usedAt: null } })

    const code = String(crypto.randomInt(100000, 1000000))
    await PasswordReset.create({
      userId: user.id,
      channel,
      codeHash: await bcrypt.hash(code, 10),
      expiresAt: new Date(Date.now() + RESET_CODE_TTL_MIN * 60 * 1000),
    })

    const text = `DUBANING: o seu código para redefinir a senha é ${code}. Válido por ${RESET_CODE_TTL_MIN} minutos. Não partilhe este código.`
    const sent = channel === 'email'
      ? await notifier.sendEmail(user.email, 'Redefinir senha', text)
      : await notifier.sendSMS(user.phone, text)

    if (!sent.delivered && !sent.simulated) {
      return res.status(502).json({ message: 'Não foi possível enviar o SMS agora. Tente novamente dentro de instantes.' })
    }
    // Mensagem simulada (sem envio real): em desenvolvimento devolvemos o código para testar o fluxo
    if (sent.simulated && (process.env.NODE_ENV !== 'production' || process.env.APP_STAGE === 'staging')) response.devCode = code
    res.json(response)
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Erro ao enviar código. Tente novamente.' })
  }
}

// POST /auth/reset { credential, code, newPassword }
exports.resetPassword = async (req, res) => {
  try {
    const { credential, code, newPassword } = req.body
    const invalid = () => res.status(400).json({ message: 'Código inválido ou expirado.' })
    if (!credential || !code) return invalid()

    const user = await findByCredential(credential)
    if (!user) return invalid()

    const reset = await PasswordReset.findOne({
      where: { userId: user.id, usedAt: null, expiresAt: { [Op.gt]: new Date() } },
      order: [['createdAt', 'DESC']],
    })
    if (!reset || reset.attempts >= RESET_MAX_ATTEMPTS) return invalid()

    if (!(await bcrypt.compare(String(code).trim(), reset.codeHash))) {
      reset.attempts += 1
      await reset.save()
      const left = RESET_MAX_ATTEMPTS - reset.attempts
      return res.status(400).json({ message: left > 0 ? `Código incorrecto. Restam ${left} tentativa(s).` : 'Código bloqueado. Peça um novo código.' })
    }

    // Apenas validar o código (passo intermédio do formulário)
    if (!newPassword) return res.json({ valid: true })

    const weak = passwordProblem(newPassword)
    if (weak) return res.status(400).json({ message: weak })

    user.password = await bcrypt.hash(newPassword, 10)
    user.refreshTokenHash = null // termina sessões abertas noutros dispositivos
    if (reset.channel === 'sms' && !user.phoneVerifiedAt) user.phoneVerifiedAt = new Date() // provou que tem o telemóvel
    await user.save()
    reset.usedAt = new Date()
    await reset.save()

    await notify(user.id, { type: 'security', title: 'Senha redefinida', body: 'A senha da sua conta foi redefinida com um código de verificação.' })
    require('../services/alerts').sms(user.id, 'password_changed')
    const accessToken = await startSession(res, user)
    res.json({ message: 'Senha redefinida com sucesso.', user: await publicUser(user), accessToken })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Erro ao redefinir a senha.' })
  }
}

// Invalidar refresh token
exports.logout = async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id)
    if (user) {
      user.refreshTokenHash = null
      user.isActive = false
      await user.save()
    }
    res.clearCookie('refreshToken', { path: '/auth/refresh' })
    return res.status(204).end()
  } catch (err) {
    console.error(err)
    return res.status(500).json({ code: error_codes.ELOGOUT })
  }
}

exports.require_role = (...allowedRoles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: 'Não autenticado' })
  if (!allowedRoles.includes(req.user.role)) return res.status(403).json({ message: 'Acesso negado' })
  next()
}

exports.passwordProblem = passwordProblem

// Login social
const social = require('./social')
exports.providers = social.providers
exports.googleLogin = social.googleLogin(startSession, publicUser)
exports.googleComplete = social.googleComplete(startSession, publicUser)

// POST /auth/phone/code — envia o código de verificação para o telemóvel da conta
exports.sendPhoneCode = async (req, res) => {
  try {
    if (req.user.phoneVerifiedAt) return res.json({ verified: true })
    const { sendCode } = require('../services/verification')
    const { maskPhone } = require('../lib/phone')
    res.json({ ...(await sendCode(req.user, 'phone', req.user.phone)), to: maskPhone(req.user.phone) })
  } catch (e) {
    res.status(e.status || 500).json({ message: e.status ? e.message : 'Não foi possível enviar o código.' })
  }
}

// POST /auth/phone/verify { code }
exports.verifyPhone = async (req, res) => {
  try {
    const { checkCode } = require('../services/verification')
    await checkCode(req.user, 'phone', req.body.code, req.user.phone)
    req.user.phoneVerifiedAt = new Date()
    await req.user.save()
    res.json({ verified: true, user: await publicUser(req.user) })
  } catch (e) {
    res.status(e.status || 500).json({ message: e.status ? e.message : 'Não foi possível verificar.' })
  }
}
