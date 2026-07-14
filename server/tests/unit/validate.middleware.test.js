const Joi = require('joi');
const validate = require('../../src/middlewares/validate');
const ApiError = require('../../src/utils/ApiError');

function run(middleware, req) {
  return new Promise((resolve) => middleware(req, {}, resolve));
}

describe('validate middleware', () => {
  const schema = {
    body: Joi.object({
      email: Joi.string().email().required(),
      age: Joi.number().integer().min(18),
    }),
  };

  it('passes and normalizes a valid body', async () => {
    const req = { body: { email: 'a@b.com', age: '21' } };
    const err = await run(validate(schema), req);
    expect(err).toBeUndefined();
    expect(req.body.age).toBe(21); // Joi coerced the string
  });

  it('strips unknown keys (mass-assignment guard)', async () => {
    const req = { body: { email: 'a@b.com', role: 'admin' } };
    await run(validate(schema), req);
    expect(req.body.role).toBeUndefined();
  });

  it('collects all errors, not just the first', async () => {
    const req = { body: { email: 'nope', age: 3 } };
    const err = await run(validate(schema), req);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.statusCode).toBe(400);
    expect(err.details.length).toBe(2);
  });
});
