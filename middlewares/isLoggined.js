const crypto = require('crypto');
const { registerModel } = require('../model/userschema');

const COOKIE_NAME = 'iclouds_user';
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getSecret() {
    const raw = process.env.SESSION_SECRET || process.env.DBurl || 'iclouds-default-session-secret';
    return crypto.createHash('sha256').update(raw).digest();
}

function signToken(payload) {
    const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
    return `${data}.${sig}`;
}

function verifyToken(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [data, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return null;
    }

    try {
        const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
        if (!parsed || !parsed.userId || !parsed.exp || parsed.exp < Date.now()) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

function parseCookies(cookieHeader) {
    const cookies = {};
    if (!cookieHeader) return cookies;
    const pairs = cookieHeader.split(';');
    for (const pair of pairs) {
        const idx = pair.indexOf('=');
        if (idx === -1) continue;
        const key = pair.slice(0, idx).trim();
        const val = pair.slice(idx + 1).trim();
        try {
            cookies[key] = decodeURIComponent(val);
        } catch {
            cookies[key] = val;
        }
    }
    return cookies;
}

function setAuthCookie(res, req, user) {
    const token = signToken({
        userId: String(user._id),
        username: user.username,
        exp: Date.now() + TOKEN_TTL_MS
    });
    const isSecure = Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
    res.cookie(COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isSecure,
        path: '/',
        maxAge: TOKEN_TTL_MS
    });
}

function clearAuthCookie(res) {
    res.clearCookie(COOKIE_NAME, { path: '/' });
}

async function attachUser(req, res, next) {
    req.user = null;
    res.locals.currentUser = null;

    try {
        const cookies = parseCookies(req.headers.cookie);
        const token = cookies[COOKIE_NAME];
        if (!token) return next();

        const payload = verifyToken(token);
        if (!payload) {
            clearAuthCookie(res);
            return next();
        }

        const user = await registerModel.findById(payload.userId).select('_id username isBlocked').lean();
        if (!user || user.isBlocked) {
            clearAuthCookie(res);
            return next();
        }

        req.user = { _id: String(user._id), username: user.username };
        res.locals.currentUser = req.user;
    } catch (err) {
        console.error('Auth middleware error:', err);
    }

    return next();
}

function isLoggined(req, res, next) {
    if (req.user) {
        return next();
    }
    const nextUrl = req.method === 'GET' && req.originalUrl ? `?next=${encodeURIComponent(req.originalUrl)}` : '';
    return res.redirect(`/userlogin${nextUrl}`);
}

module.exports = {
    isLoggined,
    attachUser,
    setAuthCookie,
    clearAuthCookie
};
