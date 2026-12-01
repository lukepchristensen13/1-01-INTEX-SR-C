// Login helpers. Roles: admin > editor > viewer, plus "field" for field staff.

function requireLogin(req, res, next) {
  if (req.session.user) return next();
  if (req.path.startsWith('/api/') || req.baseUrl.startsWith('/api')) {
    return res.status(401).json({ error: 'Please log in.' });
  }
  return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
}

// Usage: requireRole('admin', 'editor')
function requireRole(...roles) {
  return (req, res, next) => {
    const user = req.session.user;
    if (!user) return requireLogin(req, res, next);
    if (roles.includes(user.role)) return next();
    if (req.baseUrl.startsWith('/api')) return res.status(403).json({ error: 'Not allowed.' });
    return res.status(403).render('error', { title: 'Not allowed', message: "Your account doesn't have access to this page." });
  };
}

module.exports = { requireLogin, requireRole };
