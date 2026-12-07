var express = require('express');
var router = express.Router();
const { User } = require('../database/models');

const { authenticate } = require('../middleware/auth');

/* GET users listing. */
router.get('/', function(req, res, next) {
  res.json(['Users list here']);
});

/* GET single user by ID (authenticated) */
router.get('/:id', authenticate, async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, {
      attributes: ['id', 'name', 'role']
    });
    if (!user) {
      return res.status(404).json({ message: 'Utilizador não encontrado.' });
    }
    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao buscar utilizador.' });
  }
});

module.exports = router;
