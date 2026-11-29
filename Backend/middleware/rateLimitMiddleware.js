/**
 * Minimal in-memory sliding-window rate limiter (no external dependency).
 * Keyed by authenticated user id, falling back to IP.
 * For multi-instance deployments swap the Map for Redis.
 */
function createRateLimiter({ windowMs = 60 * 60 * 1000, max = 10, message } = {}) {
  const hits = new Map();
 
  // periodic cleanup so the map doesn't grow forever
  const timer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, list] of hits) {
      const fresh = list.filter((t) => t > cutoff);
      if (fresh.length) hits.set(key, fresh);
      else hits.delete(key);
    }
  }, Math.min(windowMs, 10 * 60 * 1000));
  if (timer.unref) timer.unref();
 
  return function rateLimiter(req, res, next) {
    const key = (req.user && (req.user.id || req.user.userId || req.user._id)) || req.ip;
    const now = Date.now();
    const list = (hits.get(key) || []).filter((t) => t > now - windowMs);
 
    if (list.length >= max) {
      const retryAfter = Math.max(1, Math.ceil((list[0] + windowMs - now) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: message || 'Too many requests. Please try again later.',
        retryAfterSeconds: retryAfter
      });
    }
 
    list.push(now);
    hits.set(key, list);
    res.set('X-RateLimit-Limit', String(max));
    res.set('X-RateLimit-Remaining', String(max - list.length));
    next();
  };
}
 
module.exports = { createRateLimiter };
 