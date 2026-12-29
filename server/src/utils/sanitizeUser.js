/**
 * Strip sensitive fields from a user record before it leaves the server.
 * Works with both hydrated documents and `.lean()` plain objects.
 */
export default function sanitizeUser(user) {
  if (!user) return null;
  const { _id, id, name, email, avatar, role, createdAt, updatedAt } = user;
  return { id: String(_id ?? id ?? ''), name, email, avatar, role, createdAt, updatedAt };
}
