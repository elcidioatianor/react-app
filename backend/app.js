// Carregar o .env da pasta da app (no Passenger o app.js é o ponto de entrada)
require('dotenv').config({ path: require('path').join(__dirname, '.env'), quiet: true });

//const createError = require('http-errors');
const crypto = require('crypto')
const cors = require("cors");
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const logger = require('morgan');
const passport = require('passport')
const helmet = require('helmet')
const csrfGuard = require('./controllers/csrf')

//Rotas
const indexRouter = require('./routes/index');
const usersRouter = require('./routes/users');
const authRouter = require('./routes/auth');
const profileRouter = require('./routes/profile');
const storeRouter = require('./routes/stores');
const productRouter = require('./routes/products');
const orderRouter = require('./routes/orders');
const chatRouter = require('./routes/chat');
const accountRouter = require('./routes/account');
const shippingRouter = require('./routes/shipping');
const courierRouter = require('./routes/courier');
const adminRouter = require('./routes/admin');
const uploadRouter = require('./routes/uploads');
const contentRouter = require('./routes/content');
const logisticsRouter = require('./routes/logistics');
const paymentsRouter = require('./routes/payments');
const financeRouter = require('./routes/finance');
const engagementRouter = require('./routes/engagement');

//App principal
const app = express();

// Passport
require('./config/passport')(passport)
app.use(passport.initialize())

//app.set('views', path.join(__dirname, 'views'));
//app.set('view engine', 'pug');

app.use(logger('dev'));

// Atrás do Apache/Passenger em produção: necessário para req.secure e cookies "secure"
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((o) => o.trim()).filter(Boolean);

app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD'],
  credentials: true,
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-CSRF-Token'
  ],
  //exposedHeaders: [
  //'Content-Range'
  //],
  optionsSuccessStatus: 204
}));

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  // O OpenStreetMap bloqueia mosaicos pedidos sem Referer (a omissão do helmet é no-referrer)
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://accounts.google.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://accounts.google.com"],
      fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      connectSrc: ["'self'", "https://accounts.google.com"],
      frameSrc: ["'self'", "https://accounts.google.com"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      frameAncestors: ["'none'"]
    }
  },
  // Necessário para o popup do login com Google
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }
}))

// rawBody: necessário para validar a assinatura das notificações de pagamento
app.use(express.json({ limit: '1mb', verify: (req, res, buf) => { if (req.originalUrl.startsWith('/payments/webhook/')) req.rawBody = buf; } }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
// Documentos KYC: nunca servidos como ficheiros estáticos (só pela API, com autenticação)
app.use('/uploads/.private', (req, res) => res.status(404).end());
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '7d' }));
//app.options('*', cors()) //Allow OPTIONS method

// Em produção o mesmo processo serve o frontend compilado (frontend/dist copiado para FRONTEND_DIST).
// Navegações do browser (Accept: text/html) recebem a SPA; as chamadas XHR (Accept: application/json)
// seguem para a API — as mesmas regras do proxy do Vite em desenvolvimento.
const frontendDist = process.env.FRONTEND_DIST ? path.resolve(__dirname, process.env.FRONTEND_DIST) : null;
if (frontendDist && require('fs').existsSync(path.join(frontendDist, 'index.html'))) {
  app.use(express.static(frontendDist, {
    index: false,
    setHeaders: (res, file) => {
      res.setHeader('Cache-Control', file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  }));
  app.use((req, res, next) => {
    if ((req.method === 'GET' || req.method === 'HEAD') && req.accepts(['json', 'html']) === 'html' && !req.path.startsWith('/uploads/')) {
      res.setHeader('Cache-Control', 'no-cache');
      return res.sendFile(path.join(frontendDist, 'index.html'));
    }
    next();
  });
}

//PROTECÇÃO CONTRA CSRF
app.use((req, res, next) => {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!req.cookies.csrfToken) {
    const token = crypto.randomBytes(32).toString('hex')

    res.cookie('csrfToken', token, {
      maxAge: 7 * 24 * 60 * 60 * 1000, // igual à duração da sessão (refresh token)
      secure: isProduction,
      sameSite: isProduction ? 'strict' : 'Lax'
    })
  }

  next()
})

app.use('/', indexRouter);
app.use('/users', usersRouter);
app.use('/auth', authRouter);
app.use('/profile', profileRouter);
app.use('/stores', storeRouter);
app.use('/products', productRouter);
app.use('/orders', orderRouter);
app.use('/chat', chatRouter);
app.use('/account', accountRouter);
app.use('/shipping', shippingRouter);
app.use('/courier', courierRouter);
app.use('/admin', adminRouter);
app.use('/uploads', csrfGuard, uploadRouter);
app.use('/content', contentRouter);
app.use('/logistics', logisticsRouter);
app.use('/payments', paymentsRouter);
app.use('/seller-application', csrfGuard, require('./routes/sellerApplication'));
app.use('/finance', financeRouter);
app.use('/quotes', csrfGuard, require('./routes/quotes'));
app.use('/documents', csrfGuard, require('./routes/documents'));
app.use('/legal', csrfGuard, require('./routes/legal'));
app.use('/assistant', csrfGuard, require('./routes/assistant'));
app.use('/', engagementRouter);

// catch 404 and forward to error handler
app.use(function (req, res, next) {
  //TODO: refatorar isto para retornar json
  res.status(404);
  res.json({
    error: '404 - Resource Not Found',
    code: 404
  });
});

// error handler
app.use(function (err, req, res, next) {
  res.status(err.status || 500);
  console.log('app.js ---')
  console.error(err);

  res.json({
    error: err.message,
    code: err.status || 500,
    stack: req.app.get('env') === 'development' ? err.stack : ''
  });
});

module.exports = app;

// cPanel "Gerenciar aplicações" (Passenger) arranca sempre o app.js: nesse caso arrancar o servidor completo
// (ligação à BD + listen). Com `node server` / `npm start` isto não corre.
if (require.main === module || typeof PhusionPassenger !== 'undefined') {
  require('./server');
}
