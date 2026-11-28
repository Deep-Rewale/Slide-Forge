/**
 * Strip sensitive fields from a user record before it leaves the server.
 * Works with both hydrated documents and `.lean()` plain objects.
 */
export default function sanitizeUser(user) {
  if (!user) return null;
  const raw = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  const { _id, id, passwordHash, __v, ...safe } = raw;
  return { id: String(_id ?? id ?? ''), ...safe };
}
