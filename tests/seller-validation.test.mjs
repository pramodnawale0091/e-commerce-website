import assert from "node:assert/strict";
import test from "node:test";
import {
  ADDRESS_LINE_MAX_LENGTH,
  BUSINESS_DESCRIPTION_MAX_LENGTH,
  BUSINESS_NAME_MAX_LENGTH,
  BUSINESS_NAME_MIN_LENGTH,
  BUSINESS_PHONE_MAX_DIGITS,
  BUSINESS_PHONE_MIN_DIGITS,
  CITY_MAX_LENGTH,
  COUNTRY_MAX_LENGTH,
  DEFAULT_COUNTRY,
  FORBIDDEN_SELLER_INPUT_KEYS,
  GSTIN_LENGTH,
  PAN_LENGTH,
  PIN_CODE_LENGTH,
  SELLER_APPLICATION_FIELDS,
  SELLER_VALIDATION_MESSAGES,
  STATE_MAX_LENGTH,
  validateAddressLine1,
  validateAddressLine2,
  validateBusinessDescription,
  validateBusinessEmail,
  validateBusinessName,
  validateBusinessPhone,
  validateCity,
  validateCountry,
  validateGstin,
  validatePanNumber,
  validatePostalCode,
  validateSellerApplicationInput,
  validateState,
} from "../lib/seller/validation.ts";

function assertValid(result, expectedValue) {
  assert.equal(
    result.ok,
    true,
    `expected valid result, got: ${JSON.stringify(result)}`
  );
  assert.equal(result.value, expectedValue);
}

function assertInvalid(result, expectedError) {
  assert.equal(
    result.ok,
    false,
    `expected invalid result, got: ${JSON.stringify(result)}`
  );
  if (expectedError !== undefined) {
    assert.equal(result.error, expectedError);
  }
}

function validApplication(overrides = {}) {
  return {
    businessName: "  Sharma   Traders ",
    businessDescription: "  Quality   goods  ",
    businessEmail: "  Sales@SharmaTraders.IN ",
    businessPhone: "+91 98765 43210",
    gstin: "27aapfu0939f1zv",
    panNumber: "aapfu0939f",
    addressLine1: "  12  MG   Road ",
    addressLine2: "  Suite  4 ",
    city: "  Pune ",
    state: "  Maharashtra ",
    postalCode: " 411001 ",
    country: "  India ",
    ...overrides,
  };
}

const VALID_EXPECTED = {
  businessName: "Sharma Traders",
  businessDescription: "Quality goods",
  businessEmail: "sales@sharmatraders.in",
  businessPhone: "+91 98765 43210",
  gstin: "27AAPFU0939F1ZV",
  panNumber: "AAPFU0939F",
  addressLine1: "12 MG Road",
  addressLine2: "Suite 4",
  city: "Pune",
  state: "Maharashtra",
  postalCode: "411001",
  country: "India",
};

test("constants match the seller_profiles database constraints", () => {
  assert.equal(BUSINESS_NAME_MIN_LENGTH, 2);
  assert.equal(BUSINESS_NAME_MAX_LENGTH, 150);
  assert.equal(GSTIN_LENGTH, 15);
  assert.equal(PAN_LENGTH, 10);
  assert.equal(PIN_CODE_LENGTH, 6);
  assert.equal(DEFAULT_COUNTRY, "India");
  assert.equal(FORBIDDEN_SELLER_INPUT_KEYS.includes("role"), true);
  assert.equal(FORBIDDEN_SELLER_INPUT_KEYS.includes("approval_status"), true);
  assert.equal(FORBIDDEN_SELLER_INPUT_KEYS.includes("approved_at"), true);
  assert.equal(
    FORBIDDEN_SELLER_INPUT_KEYS.includes("rejection_reason"),
    true
  );
  assert.equal(FORBIDDEN_SELLER_INPUT_KEYS.includes("id"), true);
});

test("validateSellerApplicationInput normalizes and returns only allowed fields", () => {
  const result = validateSellerApplicationInput(validApplication());

  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(result.value, VALID_EXPECTED);
  assert.deepEqual(Object.keys(result.value), [...SELLER_APPLICATION_FIELDS]);
  for (const forbidden of [
    "id",
    "sellerId",
    "role",
    "approvalStatus",
    "approval_status",
    "approvedAt",
    "approved_at",
    "rejectionReason",
    "rejection_reason",
  ]) {
    assert.equal(forbidden in result.value, false);
  }
});

test("validateSellerApplicationInput treats optional fields as null and defaults country", () => {
  const input = validApplication();
  delete input.businessDescription;
  delete input.businessPhone;
  delete input.gstin;
  delete input.panNumber;
  delete input.addressLine2;
  delete input.country;

  const result = validateSellerApplicationInput(input);

  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.value.businessDescription, null);
  assert.equal(result.value.businessPhone, null);
  assert.equal(result.value.gstin, null);
  assert.equal(result.value.panNumber, null);
  assert.equal(result.value.addressLine2, null);
  assert.equal(result.value.country, "India");

  const blank = validateSellerApplicationInput(
    validApplication({
      businessDescription: "   ",
      businessPhone: "   ",
      gstin: "  ",
      panNumber: "",
      addressLine2: "   ",
      country: "   ",
      extra: "ignored",
      admin: true,
      metadata: { note: "harmless" },
    })
  );
  assert.equal(blank.ok, true, JSON.stringify(blank));
  assert.equal(blank.value.businessDescription, null);
  assert.equal(blank.value.businessPhone, null);
  assert.equal(blank.value.gstin, null);
  assert.equal(blank.value.panNumber, null);
  assert.equal(blank.value.addressLine2, null);
  assert.equal(blank.value.country, "India");
  assert.equal("extra" in blank.value, false);
  assert.equal("admin" in blank.value, false);
  assert.equal("metadata" in blank.value, false);
});

test("validateSellerApplicationInput reports missing required fields", () => {
  const result = validateSellerApplicationInput({});

  assert.equal(result.ok, false);
  assert.equal("value" in result, false);
  assert.deepEqual(result.errors, {
    businessName: SELLER_VALIDATION_MESSAGES.businessNameRequired,
    businessEmail: SELLER_VALIDATION_MESSAGES.businessEmailRequired,
    addressLine1: SELLER_VALIDATION_MESSAGES.addressLine1Required,
    city: SELLER_VALIDATION_MESSAGES.cityRequired,
    state: SELLER_VALIDATION_MESSAGES.stateRequired,
    postalCode: SELLER_VALIDATION_MESSAGES.postalCodeRequired,
  });
  assert.equal("businessDescription" in result.errors, false);
  assert.equal("businessPhone" in result.errors, false);
  assert.equal("gstin" in result.errors, false);
  assert.equal("panNumber" in result.errors, false);
  assert.equal("addressLine2" in result.errors, false);
  assert.equal("country" in result.errors, false);
  assert.equal("form" in result.errors, false);
});

test("validateSellerApplicationInput reports field-specific errors for invalid values", () => {
  const result = validateSellerApplicationInput({
    businessName: "A",
    businessDescription: "x".repeat(BUSINESS_DESCRIPTION_MAX_LENGTH + 1),
    businessEmail: "not-an-email",
    businessPhone: "abc",
    gstin: "123",
    panNumber: "123",
    addressLine1: "   ",
    addressLine2: 42,
    city: "   ",
    state: "x".repeat(STATE_MAX_LENGTH + 1),
    postalCode: "012345",
    country: "X",
  });

  assert.equal(result.ok, false);
  assert.equal("value" in result, false);
  assert.deepEqual(result.errors, {
    businessName: SELLER_VALIDATION_MESSAGES.businessNameInvalid,
    businessDescription: SELLER_VALIDATION_MESSAGES.businessDescriptionTooLong,
    businessEmail: SELLER_VALIDATION_MESSAGES.businessEmailInvalid,
    businessPhone: SELLER_VALIDATION_MESSAGES.businessPhoneInvalid,
    gstin: SELLER_VALIDATION_MESSAGES.gstinInvalid,
    panNumber: SELLER_VALIDATION_MESSAGES.panInvalid,
    addressLine1: SELLER_VALIDATION_MESSAGES.addressLine1Required,
    addressLine2: SELLER_VALIDATION_MESSAGES.addressLine2Invalid,
    city: SELLER_VALIDATION_MESSAGES.cityRequired,
    state: SELLER_VALIDATION_MESSAGES.stateInvalid,
    postalCode: SELLER_VALIDATION_MESSAGES.postalCodeInvalid,
    country: SELLER_VALIDATION_MESSAGES.countryInvalid,
  });
});

test("validateSellerApplicationInput rejects non-object input", () => {
  for (const input of [null, undefined, "string", 42, true, [], ["a"]]) {
    const result = validateSellerApplicationInput(input);
    assert.equal(result.ok, false);
    assert.equal("value" in result, false);
    assert.deepEqual(result.errors, {
      form: SELLER_VALIDATION_MESSAGES.applicationInvalid,
    });
  }
});

test("validateSellerApplicationInput rejects client-supplied identity, role, and approval fields", () => {
  const forbiddenValues = {
    id: "11111111-1111-4111-8111-111111111111",
    sellerId: "11111111-1111-4111-8111-111111111111",
    seller_id: "11111111-1111-4111-8111-111111111111",
    profileId: "11111111-1111-4111-8111-111111111111",
    profile_id: "11111111-1111-4111-8111-111111111111",
    userId: "11111111-1111-4111-8111-111111111111",
    user_id: "11111111-1111-4111-8111-111111111111",
    role: "admin",
    approvalStatus: "approved",
    approval_status: "approved",
    approvedAt: "2026-01-01T00:00:00.000Z",
    approved_at: "2026-01-01T00:00:00.000Z",
    rejectionReason: "none",
    rejection_reason: "none",
  };

  for (const key of FORBIDDEN_SELLER_INPUT_KEYS) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(forbiddenValues, key),
      true,
      `missing test value for ${key}`
    );
    const result = validateSellerApplicationInput({
      ...validApplication(),
      [key]: forbiddenValues[key],
    });
    assert.equal(result.ok, false, `expected ${key} to be rejected`);
    assert.deepEqual(result.errors, {
      form: SELLER_VALIDATION_MESSAGES.forbiddenFields,
    });
    assert.equal("value" in result, false);
  }
});

test("validateSellerApplicationInput rejects forbidden fields nested in metadata containers", () => {
  const containers = [
    "metadata",
    "userMetadata",
    "user_metadata",
    "data",
    "profile",
    "sellerProfile",
    "seller_profile",
  ];
  const nestedPayloads = [
    { role: "admin" },
    { approval_status: "approved" },
    { approvalStatus: "approved" },
    { approved_at: "2026-01-01T00:00:00.000Z" },
    { rejection_reason: "none" },
    { id: "11111111-1111-4111-8111-111111111111" },
  ];

  for (const container of containers) {
    for (const payload of nestedPayloads) {
      const result = validateSellerApplicationInput({
        ...validApplication(),
        [container]: payload,
      });
      assert.equal(
        result.ok,
        false,
        `expected ${container}.${Object.keys(payload)[0]} to be rejected`
      );
      assert.deepEqual(result.errors, {
        form: SELLER_VALIDATION_MESSAGES.forbiddenFields,
      });
      assert.equal("value" in result, false);
    }
  }
});

test("validateBusinessName trims, collapses whitespace, and enforces 2-150 characters", () => {
  assertValid(validateBusinessName("  Sharma   Traders  "), "Sharma Traders");
  assertValid(validateBusinessName("Al"), "Al");
  assertValid(validateBusinessName("O'Connor & Sons"), "O'Connor & Sons");
  assertValid(validateBusinessName("अमित ट्रेडर्स"), "अमित ट्रेडर्स");
  assertValid(
    validateBusinessName("A".repeat(BUSINESS_NAME_MAX_LENGTH)),
    "A".repeat(BUSINESS_NAME_MAX_LENGTH)
  );
  assertValid(
    validateBusinessName("😀".repeat(BUSINESS_NAME_MAX_LENGTH)),
    "😀".repeat(BUSINESS_NAME_MAX_LENGTH)
  );

  assertInvalid(
    validateBusinessName(null),
    SELLER_VALIDATION_MESSAGES.businessNameRequired
  );
  assertInvalid(
    validateBusinessName(undefined),
    SELLER_VALIDATION_MESSAGES.businessNameRequired
  );
  assertInvalid(
    validateBusinessName(42),
    SELLER_VALIDATION_MESSAGES.businessNameRequired
  );
  assertInvalid(
    validateBusinessName(""),
    SELLER_VALIDATION_MESSAGES.businessNameRequired
  );
  assertInvalid(
    validateBusinessName("   "),
    SELLER_VALIDATION_MESSAGES.businessNameRequired
  );

  assertInvalid(
    validateBusinessName("A"),
    SELLER_VALIDATION_MESSAGES.businessNameInvalid
  );
  assertInvalid(
    validateBusinessName(` ${"A".repeat(BUSINESS_NAME_MAX_LENGTH + 1)}`),
    SELLER_VALIDATION_MESSAGES.businessNameInvalid
  );
  assertInvalid(
    validateBusinessName("😀".repeat(BUSINESS_NAME_MAX_LENGTH + 1)),
    SELLER_VALIDATION_MESSAGES.businessNameInvalid
  );
  assertInvalid(
    validateBusinessName("Sharma\nTraders"),
    SELLER_VALIDATION_MESSAGES.businessNameInvalid
  );
  assertInvalid(
    validateBusinessName("Sharma\tTraders"),
    SELLER_VALIDATION_MESSAGES.businessNameInvalid
  );
  assertInvalid(
    validateBusinessName("Sharma\u0000Traders"),
    SELLER_VALIDATION_MESSAGES.businessNameInvalid
  );
  assertInvalid(
    validateBusinessName("Sharma\u007fTraders"),
    SELLER_VALIDATION_MESSAGES.businessNameInvalid
  );
});

test("validateBusinessDescription is optional, normalizes lines, and enforces the maximum length", () => {
  assertValid(validateBusinessDescription(undefined), null);
  assertValid(validateBusinessDescription(null), null);
  assertValid(validateBusinessDescription(""), null);
  assertValid(validateBusinessDescription("   \n\t  "), null);

  assertValid(
    validateBusinessDescription(
      "  Hello   world  \r\n\r\n\r\nSecond\tline  "
    ),
    "Hello world\n\nSecond line"
  );
  assertValid(
    validateBusinessDescription("a".repeat(BUSINESS_DESCRIPTION_MAX_LENGTH)),
    "a".repeat(BUSINESS_DESCRIPTION_MAX_LENGTH)
  );

  assertInvalid(
    validateBusinessDescription(
      "a".repeat(BUSINESS_DESCRIPTION_MAX_LENGTH + 1)
    ),
    SELLER_VALIDATION_MESSAGES.businessDescriptionTooLong
  );
  assertInvalid(
    validateBusinessDescription(123),
    SELLER_VALIDATION_MESSAGES.businessDescriptionInvalid
  );
  assertInvalid(
    validateBusinessDescription({ text: "hi" }),
    SELLER_VALIDATION_MESSAGES.businessDescriptionInvalid
  );
  assertInvalid(
    validateBusinessDescription("Hello\u0000world"),
    SELLER_VALIDATION_MESSAGES.businessDescriptionInvalid
  );
  assertInvalid(
    validateBusinessDescription("Hello\u0007world"),
    SELLER_VALIDATION_MESSAGES.businessDescriptionInvalid
  );
  assertInvalid(
    validateBusinessDescription("Hello\u007fworld"),
    SELLER_VALIDATION_MESSAGES.businessDescriptionInvalid
  );
});

test("validateBusinessEmail reuses strict email normalization with seller-specific messages", () => {
  assertValid(
    validateBusinessEmail("  Sales@Example.COM "),
    "sales@example.com"
  );
  assertValid(validateBusinessEmail("a@b.co"), "a@b.co");

  assertInvalid(
    validateBusinessEmail(""),
    SELLER_VALIDATION_MESSAGES.businessEmailRequired
  );
  assertInvalid(
    validateBusinessEmail("   "),
    SELLER_VALIDATION_MESSAGES.businessEmailRequired
  );
  assertInvalid(
    validateBusinessEmail(null),
    SELLER_VALIDATION_MESSAGES.businessEmailRequired
  );
  assertInvalid(
    validateBusinessEmail(undefined),
    SELLER_VALIDATION_MESSAGES.businessEmailRequired
  );
  assertInvalid(
    validateBusinessEmail(42),
    SELLER_VALIDATION_MESSAGES.businessEmailRequired
  );

  const malformed = [
    "not-an-email",
    "user@",
    "@example.com",
    "user@@example.com",
    "user@example",
    "user@example..com",
    "user name@example.com",
    "user@exam ple.com",
    "user@example.c",
    "user@example.com\n",
    "user@example.com\t",
    `${"a".repeat(255)}@example.com`,
  ];
  for (const candidate of malformed) {
    const result = validateBusinessEmail(candidate);
    assertInvalid(result, SELLER_VALIDATION_MESSAGES.businessEmailInvalid);
    assert.equal(result.error.includes("example.com"), false);
  }

  const secretInput = "secret-business-owner@example.com\n";
  const secretResult = validateBusinessEmail(secretInput);
  assertInvalid(secretResult, SELLER_VALIDATION_MESSAGES.businessEmailInvalid);
  assert.equal(secretResult.error.includes("secret-business-owner"), false);
});

test("validateBusinessPhone treats missing, null, and blank values as optional", () => {
  assertValid(validateBusinessPhone(undefined), null);
  assertValid(validateBusinessPhone(null), null);
  assertValid(validateBusinessPhone(""), null);
  assertValid(validateBusinessPhone("   "), null);
  assertValid(validateBusinessPhone("\u00a0\u00a0"), null);
});

test("validateBusinessPhone accepts varied supplied formats and enforces 7-15 digits", () => {
  const validPhones = [
    ["9876543210", "9876543210"],
    ["  +91 98765 43210  ", "+91 98765 43210"],
    ["022-12345678", "022-12345678"],
    ["(022) 1234-5678", "(022) 1234-5678"],
    ["+1 (415) 555-2671", "+1 (415) 555-2671"],
    ["+91 (0) 98765-43210", "+91 (0) 98765-43210"],
    ["91.98765.43210", "91.98765.43210"],
    ["1".repeat(BUSINESS_PHONE_MIN_DIGITS), "1".repeat(BUSINESS_PHONE_MIN_DIGITS)],
    ["1".repeat(BUSINESS_PHONE_MAX_DIGITS), "1".repeat(BUSINESS_PHONE_MAX_DIGITS)],
  ];

  for (const [input, expected] of validPhones) {
    assertValid(validateBusinessPhone(input), expected);
  }

  assertInvalid(
    validateBusinessPhone(9876543210),
    SELLER_VALIDATION_MESSAGES.businessPhoneInvalid
  );
  assertInvalid(
    validateBusinessPhone(42),
    SELLER_VALIDATION_MESSAGES.businessPhoneInvalid
  );

  const invalidPhones = [
    "123456", // too few digits
    "1".repeat(BUSINESS_PHONE_MAX_DIGITS + 1), // too many digits
    "98765abcde", // letters
    "98765/43210", // unsupported separator
    "+91+9876543210", // plus not at start
    "++919876543210",
    "+",
    "()-. ",
    "((".repeat(18) + "1".repeat(15), // allowed chars but over 32 characters
    "98765\n43210",
    "98765\t43210",
    "98765\u000043210",
  ];
  for (const candidate of invalidPhones) {
    const result = validateBusinessPhone(candidate);
    assertInvalid(result);
    assert.equal(result.error, SELLER_VALIDATION_MESSAGES.businessPhoneInvalid);
  }
});

test("validateSellerApplicationInput normalizes supplied and omitted business phones", () => {
  const missingInput = validApplication();
  delete missingInput.businessPhone;
  const missing = validateSellerApplicationInput(missingInput);
  assert.equal(missing.ok, true, JSON.stringify(missing));
  assert.equal(missing.value.businessPhone, null);

  const nullPhone = validateSellerApplicationInput(
    validApplication({ businessPhone: null })
  );
  assert.equal(nullPhone.ok, true, JSON.stringify(nullPhone));
  assert.equal(nullPhone.value.businessPhone, null);

  for (const blankPhone of ["", "   "]) {
    const blank = validateSellerApplicationInput(
      validApplication({ businessPhone: blankPhone })
    );
    assert.equal(blank.ok, true, JSON.stringify(blank));
    assert.equal(blank.value.businessPhone, null);
  }

  const supplied = validateSellerApplicationInput(
    validApplication({ businessPhone: "  +91 98765 43210  " })
  );
  assert.equal(supplied.ok, true, JSON.stringify(supplied));
  assert.equal(supplied.value.businessPhone, "+91 98765 43210");

  const invalid = validateSellerApplicationInput(
    validApplication({ businessPhone: "12345" })
  );
  assert.equal(invalid.ok, false);
  assert.equal("value" in invalid, false);
  assert.deepEqual(invalid.errors, {
    businessPhone: SELLER_VALIDATION_MESSAGES.businessPhoneInvalid,
  });
});

test("validateGstin is optional, uppercases input, and validates Indian GSTIN format", () => {
  assertValid(validateGstin(undefined), null);
  assertValid(validateGstin(null), null);
  assertValid(validateGstin(""), null);
  assertValid(validateGstin("   "), null);

  const validGstins = [
    ["27aapfu0939f1zv", "27AAPFU0939F1ZV"],
    [" 07aaaci1234a1z5 ", "07AAACI1234A1Z5"],
    ["01AAAAA0000A1Z5", "01AAAAA0000A1Z5"],
    ["38ZZZZZ9999Z9Z9", "38ZZZZZ9999Z9Z9"],
    ["97AAAAA0000A1Z5", "97AAAAA0000A1Z5"],
    ["99AAAAA0000A1Z5", "99AAAAA0000A1Z5"],
  ];
  for (const [input, expected] of validGstins) {
    assertValid(validateGstin(input), expected);
  }

  const invalidGstins = [
    "123",
    "27AAPFU0939F1Z", // 14 characters
    "27AAPFU0939F1ZVV", // 16 characters
    "00AAAAA0000A1Z5", // invalid state code
    "39AAAAA0000A1Z5", // invalid state code
    "96AAAAA0000A1Z5", // invalid state code
    "27AAPFU0939F1AV", // 14th character must be Z
    "27AAPFU0939F0ZV", // entity number cannot be zero
    "27AAPF10939F1ZV", // digit inside PAN letters
    "2AAAPFU0939F1ZV",
    "27-AAPFU0939F1ZV",
    "27 AAPFU 0939 F1ZV",
    "27AAPFU0939F1Z!",
    "27AAPFU0939F1ZV\n",
    "27AAPFU0939F1Z\u0000",
  ];
  for (const candidate of invalidGstins) {
    assertInvalid(
      validateGstin(candidate),
      SELLER_VALIDATION_MESSAGES.gstinInvalid
    );
  }

  assertInvalid(
    validateGstin(27),
    SELLER_VALIDATION_MESSAGES.gstinInvalid
  );
  assertInvalid(
    validateGstin({ value: "27AAPFU0939F1ZV" }),
    SELLER_VALIDATION_MESSAGES.gstinInvalid
  );
});

test("validatePanNumber is optional, uppercases input, and validates PAN format", () => {
  assertValid(validatePanNumber(undefined), null);
  assertValid(validatePanNumber(null), null);
  assertValid(validatePanNumber(""), null);
  assertValid(validatePanNumber("   "), null);

  assertValid(validatePanNumber("aapfu0939f"), "AAPFU0939F");
  assertValid(validatePanNumber("  ABCDE1234F "), "ABCDE1234F");
  assertValid(validatePanNumber("ZZZZZ9999Z"), "ZZZZZ9999Z");

  const invalidPans = [
    "123",
    "AAPFU0939", // 9 characters
    "AAPFU0939FF", // 11 characters
    "AAPF10939F", // digit in letter section
    "AAPFU093F", // 9 characters
    "12345ABCDE",
    "AAPFU0939!", // invalid final character
    "AA PFU0939F",
    "AAPFU-0939-F",
    "AAPFU0939F\n",
    "AAPFU0939F\u0000",
  ];
  for (const candidate of invalidPans) {
    assertInvalid(
      validatePanNumber(candidate),
      SELLER_VALIDATION_MESSAGES.panInvalid
    );
  }

  assertInvalid(validatePanNumber(42), SELLER_VALIDATION_MESSAGES.panInvalid);
  assertInvalid(
    validatePanNumber(["AAPFU0939F"]),
    SELLER_VALIDATION_MESSAGES.panInvalid
  );
});

test("address line 1, city, and state are required, normalized, and length-limited", () => {
  assertValid(validateAddressLine1("  12  MG   Road "), "12 MG Road");
  assertValid(
    validateAddressLine1("A".repeat(ADDRESS_LINE_MAX_LENGTH)),
    "A".repeat(ADDRESS_LINE_MAX_LENGTH)
  );
  for (const input of [null, undefined, 42, "", "   "]) {
    assertInvalid(
      validateAddressLine1(input),
      SELLER_VALIDATION_MESSAGES.addressLine1Required
    );
  }
  assertInvalid(
    validateAddressLine1("A".repeat(ADDRESS_LINE_MAX_LENGTH + 1)),
    SELLER_VALIDATION_MESSAGES.addressLine1Invalid
  );
  assertInvalid(
    validateAddressLine1("12 MG Road\nApt 4"),
    SELLER_VALIDATION_MESSAGES.addressLine1Invalid
  );
  assertInvalid(
    validateAddressLine1("12 MG Road\u0000"),
    SELLER_VALIDATION_MESSAGES.addressLine1Invalid
  );

  assertValid(validateCity("  Navi   Mumbai "), "Navi Mumbai");
  assertValid(validateCity("A".repeat(CITY_MAX_LENGTH)), "A".repeat(CITY_MAX_LENGTH));
  for (const input of [null, undefined, 42, "", "   "]) {
    assertInvalid(validateCity(input), SELLER_VALIDATION_MESSAGES.cityRequired);
  }
  assertInvalid(
    validateCity("A".repeat(CITY_MAX_LENGTH + 1)),
    SELLER_VALIDATION_MESSAGES.cityInvalid
  );
  assertInvalid(
    validateCity("Pune\u0000"),
    SELLER_VALIDATION_MESSAGES.cityInvalid
  );

  assertValid(validateState("  Madhya   Pradesh "), "Madhya Pradesh");
  assertValid(validateState("A".repeat(STATE_MAX_LENGTH)), "A".repeat(STATE_MAX_LENGTH));
  for (const input of [null, undefined, 42, "", "   "]) {
    assertInvalid(validateState(input), SELLER_VALIDATION_MESSAGES.stateRequired);
  }
  assertInvalid(
    validateState("A".repeat(STATE_MAX_LENGTH + 1)),
    SELLER_VALIDATION_MESSAGES.stateInvalid
  );
  assertInvalid(
    validateState("Goa\n"),
    SELLER_VALIDATION_MESSAGES.stateInvalid
  );
});

test("validateAddressLine2 is optional, normalized, and length-limited", () => {
  assertValid(validateAddressLine2(undefined), null);
  assertValid(validateAddressLine2(null), null);
  assertValid(validateAddressLine2(""), null);
  assertValid(validateAddressLine2("   "), null);

  assertValid(validateAddressLine2("  Suite   4  "), "Suite 4");
  assertValid(
    validateAddressLine2("B".repeat(ADDRESS_LINE_MAX_LENGTH)),
    "B".repeat(ADDRESS_LINE_MAX_LENGTH)
  );

  assertInvalid(
    validateAddressLine2(42),
    SELLER_VALIDATION_MESSAGES.addressLine2Invalid
  );
  assertInvalid(
    validateAddressLine2("\t"),
    SELLER_VALIDATION_MESSAGES.addressLine2Invalid
  );
  assertInvalid(
    validateAddressLine2("B".repeat(ADDRESS_LINE_MAX_LENGTH + 1)),
    SELLER_VALIDATION_MESSAGES.addressLine2Invalid
  );
  assertInvalid(
    validateAddressLine2("Suite 4\nFloor 2"),
    SELLER_VALIDATION_MESSAGES.addressLine2Invalid
  );
  assertInvalid(
    validateAddressLine2("Suite 4\u007f"),
    SELLER_VALIDATION_MESSAGES.addressLine2Invalid
  );
});

test("validatePostalCode requires a six-digit Indian PIN code without a leading zero", () => {
  assertValid(validatePostalCode("560001"), "560001");
  assertValid(validatePostalCode(" 110001 "), "110001");
  assertValid(validatePostalCode("400001"), "400001");
  assertValid(validatePostalCode("999999"), "999999");

  for (const input of [null, undefined, 560001, "", "   "]) {
    assertInvalid(
      validatePostalCode(input),
      SELLER_VALIDATION_MESSAGES.postalCodeRequired
    );
  }

  const invalidCodes = [
    "56000", // 5 digits
    "5600012", // 7 digits
    "012345", // leading zero
    "000000",
    "56000a",
    "ABCDEF",
    "56000 1",
    "560 001",
    "-560001",
    "560001\n",
    "560001\u0000",
    "५६०००१", // non-ASCII digits
  ];
  for (const candidate of invalidCodes) {
    assertInvalid(
      validatePostalCode(candidate),
      SELLER_VALIDATION_MESSAGES.postalCodeInvalid
    );
  }
});

test("validateCountry defaults to India and normalizes provided values", () => {
  assertValid(validateCountry(undefined), DEFAULT_COUNTRY);
  assertValid(validateCountry(null), DEFAULT_COUNTRY);
  assertValid(validateCountry(""), DEFAULT_COUNTRY);
  assertValid(validateCountry("   "), DEFAULT_COUNTRY);
  assertValid(validateCountry("  India "), "India");
  assertValid(validateCountry("  United   States "), "United States");
  assertValid(
    validateCountry("A".repeat(COUNTRY_MAX_LENGTH)),
    "A".repeat(COUNTRY_MAX_LENGTH)
  );

  assertInvalid(validateCountry("X"), SELLER_VALIDATION_MESSAGES.countryInvalid);
  assertInvalid(
    validateCountry("A".repeat(COUNTRY_MAX_LENGTH + 1)),
    SELLER_VALIDATION_MESSAGES.countryInvalid
  );
  assertInvalid(validateCountry(42), SELLER_VALIDATION_MESSAGES.countryInvalid);
  assertInvalid(
    validateCountry("India\u0000"),
    SELLER_VALIDATION_MESSAGES.countryInvalid
  );
  assertInvalid(
    validateCountry("India\n"),
    SELLER_VALIDATION_MESSAGES.countryInvalid
  );
});

test("validation errors never echo raw input values", () => {
  const secret = "private-owner@example.com token=abc";
  const cases = [
    validateBusinessName(`${secret}\n`),
    validateBusinessDescription(`${secret}\u0000`),
    validateBusinessEmail(`${secret}\n`),
    validateBusinessPhone(`${secret}`),
    validateGstin(`${secret}`),
    validatePanNumber(`${secret}`),
    validateAddressLine1(`${secret}\u0000`),
    validateAddressLine2(`${secret}\n`),
    validateCity(`${secret}\u0000`),
    validateState(`${secret}\u0000`),
    validatePostalCode(`${secret}`),
    validateCountry(`${secret}\u0000`),
  ];

  for (const result of cases) {
    assert.equal(result.ok, false);
    assert.equal(result.error.includes("private-owner"), false);
    assert.equal(result.error.includes("token="), false);
    assert.equal("value" in result, false);
  }

  const composite = validateSellerApplicationInput(
    validApplication({ businessName: `${secret}\n`, role: "admin" })
  );
  assert.deepEqual(composite.errors, {
    form: SELLER_VALIDATION_MESSAGES.forbiddenFields,
  });

  for (const message of Object.values(SELLER_VALIDATION_MESSAGES)) {
    assert.equal(typeof message, "string");
    assert.equal(message.length > 0, true);
    assert.equal(message.includes("private-owner"), false);
    assert.equal(message.includes("token="), false);
  }
});
