const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { Owner } = require('../models');
const { config } = require('../config/env');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/apiResponse');

// OWASP's recommended minimum work factor. Raise it if the hardware is fast
// enough that signup/login still feel instant.
const BCRYPT_ROUNDS = 10;

const signToken = (owner) =>
  jwt.sign({ sub: String(owner._id), email: owner.email }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });

/** Only these fields ever leave the API — never passwordHash. */
const publicOwner = (owner) => ({
  id: String(owner._id),
  name: owner.name,
  email: owner.email,
  createdAt: owner.createdAt,
});

/** POST /api/v1/auth/signup */
const signup = async (req, res) => {
  const { name, email, password } = req.body;

  const existing = await Owner.findOne({ email }).select('_id');
  if (existing) {
    throw AppError.conflict('EMAIL_IN_USE', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  let owner;
  try {
    owner = await Owner.create({ name, email, passwordHash });
  } catch (error) {
    // Unique index is the final guard against two simultaneous signups.
    if (error && error.code === 11000) {
      throw AppError.conflict('EMAIL_IN_USE', 'An account with this email already exists');
    }
    throw error;
  }

  return sendSuccess(
    res,
    { owner: publicOwner(owner), token: signToken(owner) },
    'Owner account created',
    201,
  );
};

/** POST /api/v1/auth/login */
const login = async (req, res) => {
  const { email, password } = req.body;

  const owner = await Owner.findOne({ email }).select('+passwordHash');
  const passwordMatches = owner ? await bcrypt.compare(password, owner.passwordHash) : false;

  // Same message for unknown email and wrong password.
  if (!owner || !passwordMatches) {
    throw AppError.unauthorized('Email or password is incorrect');
  }

  return sendSuccess(res, { owner: publicOwner(owner), token: signToken(owner) }, 'Signed in');
};

/** GET /api/v1/auth/me */
const me = async (req, res) => {
  const owner = await Owner.findById(req.owner.id);
  if (!owner) {
    throw AppError.unauthorized('This account no longer exists');
  }

  return sendSuccess(res, { owner: publicOwner(owner) }, 'Success');
};

module.exports = { signup, login, me };
