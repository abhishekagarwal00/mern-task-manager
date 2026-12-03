const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Protects routes: expects header  Authorization: Bearer <token>
async function protect(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
    if (!token) return res.status(401).json({ message: 'Not authorized, token missing' });

    // Pin the algorithm so a token cannot choose its own (e.g. "none").
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    const user = await User.findById(decoded.id);
    if (!user) return res.status(401).json({ message: 'User no longer exists' });

    req.user = user; // downstream controllers use req.user._id
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Not authorized, token invalid or expired' });
  }
}

module.exports = { protect };
