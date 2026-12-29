import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_AUTH_REDIRECT,
  EMAIL_MAX_LENGTH,
  FULL_NAME_MAX_LENGTH,
  FULL_NAME_MIN_LENGTH,
  MAX_REDIRECT_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  SIGNUP_USER_METADATA_KEYS,
  VALIDATION_MESSAGES,
  buildSignupUserMetadata,
  sanitizeRedirectDestination,
  validateConfirmPassword,
  validateEmail,
  validateFullName,
  validatePassword,
  validateSignupInput,
} from "../lib/auth/validation.ts";

function assertValid(result, expectedValue) {
  assert.equal(result.ok, true, `expected valid result, got: ${JSON.stringify(result)}`);
  assert.equal(result.value, expectedValue);
}

function assertInvalid(result, expectedError) {
  assert.equal(result.ok, false, `expected invalid result, got: ${JSON.stringify(result)}`);
  if (expectedError !== undefined) {
    assert.equal(result.error, expectedError);
  }
}

test("validateEmail trims, lowercases, and accepts normal addresses", () => {
  assertValid(
    validateEmail("  User.Name+Tag@Example.COM "),
    "user.name+tag@example.com"
  );
  assertValid(validateEmail("a@b.co"), "a@b.co");
  assertValid(validateEmail("first_last@sub.example-domain.in"), "first_last@sub.example-domain.in");
  assertValid(validateEmail("USER@EXAMPLE.ORG"), "user@example.org");
});

test("validateEmail rejects missing, malformed, oversized, and control-character input", () => {
  assertInvalid(validateEmail(null), VALIDATION_MESSAGES.emailRequired);
  assertInvalid(validateEmail(undefined), VALIDATION_MESSAGES.emailRequired);
  assertInvalid(validateEmail(123), VALIDATION_MESSAGES.emailRequired);
  assertInvalid(validateEmail(""), VALIDATION_MESSAGES.emailRequired);
  assertInvalid(validateEmail("   "), VALIDATION_MESSAGES.emailRequired);

  const malformed = [
    "not-an-email",
    "@example.com",
    "user@",
    "user@@example.com",
    "user@example",
    "user@example..com",
    "user@.example.com",
    "user@example.com.",
    ".user@example.com",
    "user.@example.com",
    "user..name@example.com",
    "user@-example.com",
    "user@example-.com",
    "user@exa_mple.com",
    "user name@example.com",
    "user@exam ple.com",
    "user\u0000@example.com",
    "user@example.com\n",
    "user@example.com\t",
    "user@example.c",
  ];

  for (const candidate of malformed) {
    const result = validateEmail(candidate);
    assertInvalid(result);
    assert.equal(result.error, VALIDATION_MESSAGES.emailInvalid);
  }

  const longLocal = `${"a".repeat(65)}@example.com`;
  const longLabel = `user@${"b".repeat(64)}.com`;
  const longAddress = `${"c".repeat(EMAIL_MAX_LENGTH)}@example.com`;
  for (const candidate of [longLocal, longLabel, longAddress]) {
    assertInvalid(validateEmail(candidate), VALIDATION_MESSAGES.emailInvalid);
  }
});

test("validateEmail returns fixed messages without echoing input", () => {
  const input = "secret-user@example.com";
  const result = validateEmail(`${input}\n`);
  assertInvalid(result, VALIDATION_MESSAGES.emailInvalid);
  assert.equal(result.error.includes(input), false);
});

test("validateFullName trims, collapses whitespace, and supports unicode names", () => {
  assertValid(validateFullName("  Ada   Lovelace  "), "Ada Lovelace");
  assertValid(validateFullName("Al"), "Al");
  assertValid(validateFullName("O'Connor"), "O'Connor");
  assertValid(validateFullName("Ana María"), "Ana María");
  assertValid(validateFullName("अमित शर्मा"), "अमित शर्मा");
  assertValid(validateFullName("A".repeat(FULL_NAME_MAX_LENGTH)), "A".repeat(FULL_NAME_MAX_LENGTH));
});

test("validateFullName rejects empty, too-short, too-long, non-string, and control-character input", () => {
  assertInvalid(validateFullName(null), VALIDATION_MESSAGES.fullNameRequired);
  assertInvalid(validateFullName(undefined), VALIDATION_MESSAGES.fullNameRequired);
  assertInvalid(validateFullName(42), VALIDATION_MESSAGES.fullNameRequired);
  assertInvalid(validateFullName(""), VALIDATION_MESSAGES.fullNameRequired);
  assertInvalid(validateFullName("   "), VALIDATION_MESSAGES.fullNameRequired);

  assertInvalid(validateFullName("A"), VALIDATION_MESSAGES.fullNameInvalid);
  assertInvalid(validateFullName("A".repeat(FULL_NAME_MAX_LENGTH + 1)), VALIDATION_MESSAGES.fullNameInvalid);
  assertInvalid(validateFullName("Ada\nLovelace"), VALIDATION_MESSAGES.fullNameInvalid);
  assertInvalid(validateFullName("Ada\tLovelace"), VALIDATION_MESSAGES.fullNameInvalid);
  assertInvalid(validateFullName("Ada\u0000Lovelace"), VALIDATION_MESSAGES.fullNameInvalid);
  assertInvalid(validateFullName("Ada\u007fLovelace"), VALIDATION_MESSAGES.fullNameInvalid);
  assert.equal(FULL_NAME_MIN_LENGTH, 2);
});

test("validatePassword enforces minimum 8 characters without trimming", () => {
  assert.equal(PASSWORD_MIN_LENGTH, 8);
  assert.equal(PASSWORD_MAX_LENGTH, 128);

  assertValid(validatePassword("12345678"), "12345678");
  assertValid(validatePassword(" pass word "), " pass word ");
  assertValid(validatePassword("x".repeat(PASSWORD_MAX_LENGTH)), "x".repeat(PASSWORD_MAX_LENGTH));

  assertInvalid(validatePassword(""), VALIDATION_MESSAGES.passwordRequired);
  assertInvalid(validatePassword(null), VALIDATION_MESSAGES.passwordRequired);
  assertInvalid(validatePassword(undefined), VALIDATION_MESSAGES.passwordRequired);
  assertInvalid(validatePassword("1234567"), VALIDATION_MESSAGES.passwordTooShort);
  assertInvalid(validatePassword("1234567\n"), VALIDATION_MESSAGES.passwordInvalid);
  assertInvalid(validatePassword("1234\u00005678"), VALIDATION_MESSAGES.passwordInvalid);
  assertInvalid(validatePassword("x".repeat(PASSWORD_MAX_LENGTH + 1)), VALIDATION_MESSAGES.passwordTooLong);
});

test("validatePassword counts characters rather than only trim length", () => {
  assertInvalid(validatePassword("  "), VALIDATION_MESSAGES.passwordTooShort);
  assertInvalid(validatePassword("   1234"), VALIDATION_MESSAGES.passwordTooShort);
  // Eight emoji code points are valid; the password is never modified.
  const emojiPassword = "😀".repeat(8);
  assertValid(validatePassword(emojiPassword), emojiPassword);
});

test("validateConfirmPassword requires non-empty exact equality", () => {
  assertValid(validateConfirmPassword("password123", "password123"), "password123");
  assertInvalid(validateConfirmPassword("password123", ""), VALIDATION_MESSAGES.confirmPasswordRequired);
  assertInvalid(validateConfirmPassword("password123", null), VALIDATION_MESSAGES.confirmPasswordRequired);
  assertInvalid(validateConfirmPassword("password123", "password124"), VALIDATION_MESSAGES.confirmPasswordMismatch);
  assertInvalid(validateConfirmPassword("password123", " password123"), VALIDATION_MESSAGES.confirmPasswordMismatch);
  assertInvalid(validateConfirmPassword("", ""), VALIDATION_MESSAGES.confirmPasswordRequired);
});

test("sanitizeRedirectDestination accepts safe relative destinations", () => {
  const cases = [
    ["/account", "/account"],
    ["/products", "/products"],
    ["/products?category=electronics&page=2", "/products?category=electronics&page=2"],
    ["/account#profile", "/account#profile"],
    ["  /account  ", "/account"],
    ["/products/../account", "/account"],
    ["/products?next=%2Faccount", "/products?next=%2Faccount"],
    ["/account?tab=orders&filter=recent", "/account?tab=orders&filter=recent"],
  ];

  for (const [input, expected] of cases) {
    assert.equal(sanitizeRedirectDestination(input), expected, `input: ${JSON.stringify(input)}`);
  }
});

test("sanitizeRedirectDestination rejects external, protocol-relative, encoded, and malformed destinations", () => {
  const unsafe = [
    "https://evil.example/steal",
    "http://evil.example",
    "HTTPS://EVIL.EXAMPLE",
    "//evil.example",
    "///evil.example",
    "////evil.example",
    "\\evil.example",
    "/\\evil.example",
    "/%2f%2fevil.example",
    "/%2F%2Fevil.example",
    "/%5cevil.example",
    "/%5Cevil.example",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "mailto:user@example.com",
    "account",
    "../account",
    "?next=/account",
    "#profile",
    "",
    "   ",
    "/account\nSet-Cookie: session=evil",
    "/account\r\nLocation: https://evil.example",
    "/account\u0000",
    "/account\t",
    "/acc\u0001ount",
    "/account\u007f",
    "/%E0%A4%A",
    "/%",
    `/${"a".repeat(MAX_REDIRECT_LENGTH)}`,
  ];

  for (const input of unsafe) {
    const result = sanitizeRedirectDestination(input);
    assert.equal(result, DEFAULT_AUTH_REDIRECT, `expected fallback for ${JSON.stringify(input)}`);
    assert.equal(result.startsWith("/"), true);
    assert.equal(result.startsWith("//"), false);
  }

  for (const value of [null, undefined, 42, {}, []]) {
    assert.equal(sanitizeRedirectDestination(value), DEFAULT_AUTH_REDIRECT);
  }
});

test("sanitizeRedirectDestination validates custom fallbacks", () => {
  assert.equal(sanitizeRedirectDestination("https://evil.example", "/login"), "/login");
  assert.equal(sanitizeRedirectDestination("https://evil.example", "/account"), "/account");
  assert.equal(sanitizeRedirectDestination("https://evil.example", "https://evil.example"), DEFAULT_AUTH_REDIRECT);
  assert.equal(sanitizeRedirectDestination("https://evil.example", "//evil.example"), DEFAULT_AUTH_REDIRECT);
});

test("validateSignupInput returns normalized signup data and only full_name metadata", () => {
  const result = validateSignupInput({
    email: "  Buyer@Example.COM ",
    fullName: "  Ada   Lovelace ",
    password: "password123",
    confirmPassword: "password123",
    admin: true,
    email_confirm: true,
    extra: "ignored",
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.value, {
    email: "buyer@example.com",
    fullName: "Ada Lovelace",
    password: "password123",
    metadata: { full_name: "Ada Lovelace" },
  });
  assert.deepEqual(Object.keys(result.value.metadata), ["full_name"]);
  assert.equal("role" in result.value, false);
  assert.equal("role" in result.value.metadata, false);
});

test("validateSignupInput reports field-level validation errors", () => {
  const missing = validateSignupInput({});
  assert.equal(missing.ok, false);
  assert.equal(missing.errors.email, VALIDATION_MESSAGES.emailRequired);
  assert.equal(missing.errors.fullName, VALIDATION_MESSAGES.fullNameRequired);
  assert.equal(missing.errors.password, VALIDATION_MESSAGES.passwordRequired);
  assert.equal(missing.errors.confirmPassword, VALIDATION_MESSAGES.confirmPasswordRequired);
  assert.equal("form" in missing.errors, false);

  const invalid = validateSignupInput({
    email: "not-an-email",
    fullName: "A",
    password: "short",
    confirmPassword: "different",
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.errors.email, VALIDATION_MESSAGES.emailInvalid);
  assert.equal(invalid.errors.fullName, VALIDATION_MESSAGES.fullNameInvalid);
  assert.equal(invalid.errors.password, VALIDATION_MESSAGES.passwordTooShort);
  assert.equal(invalid.errors.confirmPassword, VALIDATION_MESSAGES.confirmPasswordMismatch);

  const mismatch = validateSignupInput({
    email: "user@example.com",
    fullName: "Ada Lovelace",
    password: "password123",
    confirmPassword: "password124",
  });
  assert.equal(mismatch.ok, false);
  assert.equal("email" in mismatch.errors, false);
  assert.equal("fullName" in mismatch.errors, false);
  assert.equal("password" in mismatch.errors, false);
  assert.equal(mismatch.errors.confirmPassword, VALIDATION_MESSAGES.confirmPasswordMismatch);

  for (const input of [null, undefined, "string", 42, []]) {
    const result = validateSignupInput(input);
    assert.equal(result.ok, false);
    assert.equal(result.errors.form, VALIDATION_MESSAGES.signupInvalid);
  }
});

test("validateSignupInput rejects any role supplied at top level or in metadata", () => {
  const base = {
    email: "user@example.com",
    fullName: "Ada Lovelace",
    password: "password123",
    confirmPassword: "password123",
  };

  const topLevelRole = validateSignupInput({ ...base, role: "admin" });
  assert.equal(topLevelRole.ok, false);
  assert.deepEqual(topLevelRole.errors, { form: VALIDATION_MESSAGES.roleNotAllowed });
  assert.equal("value" in topLevelRole, false);

  const customerRole = validateSignupInput({ ...base, role: "customer" });
  assert.equal(customerRole.ok, false);
  assert.deepEqual(customerRole.errors, { form: VALIDATION_MESSAGES.roleNotAllowed });

  for (const key of ["metadata", "userMetadata", "user_metadata", "data"]) {
    const nestedRole = validateSignupInput({
      ...base,
      [key]: { full_name: "Ada Lovelace", role: "admin" },
    });
    assert.equal(nestedRole.ok, false, `expected ${key}.role to be rejected`);
    assert.deepEqual(nestedRole.errors, { form: VALIDATION_MESSAGES.roleNotAllowed });
    assert.equal("value" in nestedRole, false);
  }
});

test("buildSignupUserMetadata returns only full_name and rejects invalid names", () => {
  const metadata = buildSignupUserMetadata("  Ada   Lovelace ");
  assert.deepEqual(metadata, { full_name: "Ada Lovelace" });
  assert.deepEqual(Object.keys(metadata), [...SIGNUP_USER_METADATA_KEYS]);
  assert.deepEqual(SIGNUP_USER_METADATA_KEYS, ["full_name"]);
  assert.equal("role" in metadata, false);

  assert.throws(
    () => buildSignupUserMetadata("A"),
    (error) => error instanceof RangeError
  );
  assert.throws(
    () => buildSignupUserMetadata("   "),
    (error) => error instanceof RangeError
  );
});
