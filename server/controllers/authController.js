const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { validateRegistration, validateLogin } = require('../utils/validate');

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });

const authResponse = (user) => ({
  token: signToken(user._id),
  user: { id: user._id, name: user.name, email: user.email },
});

// A real bcrypt hash compared against when the email is unknown, so "unknown email" and
// "wrong password" take similar time and cannot be told apart by timing.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 12);

// POST /api/auth/register
exports.register = async (req, res, next) => {
  try {
    const { error, value } = validateRegistration(req.body);
    if (error) return res.status(400).json({ message: error });

    const user = await User.create(value); // pre-save hook hashes password
    res.status(201).json(authResponse(user));
  } catch (err) {
    next(err); // duplicate email (11000) is mapped to 409 by the error handler
  }
};

// POST /api/auth/login
exports.login = async (req, res, next) => {
  try {
    const { error, value } = validateLogin(req.body);
    if (error) return res.status(400).json({ message: error });

    const user = await User.findOne({ email: value.email }).select('+password');
    const ok = user ? await user.matchPassword(value.password) : await bcrypt.compare(value.password, DUMMY_HASH);
    // Same message for "no user" and "wrong password" -> doesn't reveal which emails exist
    if (!user || !ok) return res.status(401).json({ message: 'Invalid email or password' });

    res.json(authResponse(user));
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/me
exports.me = (req, res) => {
  const { _id, name, email } = req.user;
  res.json({ user: { id: _id, name, email } });
};
