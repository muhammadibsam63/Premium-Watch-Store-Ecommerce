// zod body validation: replaces req.body with the parsed (stripped) value.
export const validate = (schema) => (req, res, next) => {
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return res.status(400).json({ error: first?.message || 'Invalid request body' });
  }
  req.body = parsed.data;
  return next();
};
