import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import AuthCard from "../app/components/auth/auth-card.tsx";
import AuthSubmitButton from "../app/components/auth/auth-submit-button.tsx";
import FormField from "../app/components/auth/form-field.tsx";
import FormMessage from "../app/components/auth/form-message.tsx";

test("AuthCard renders its title, description, and children in a centered card", () => {
  const markup = renderToStaticMarkup(
    createElement(
      AuthCard,
      {
        title: "Welcome back",
        description: "Sign in to continue shopping.",
      },
      createElement("p", null, "Card content")
    )
  );

  assert.match(markup, /<section[^>]*class="[^"]*mx-auto[^"]*max-w-md[^"]*rounded-3xl[^"]*bg-white/);
  assert.match(markup, /<h1[^>]*>Welcome back<\/h1>/);
  assert.match(markup, /Sign in to continue shopping\./);
  assert.match(markup, /Card content/);
});

test("AuthCard omits the description when not provided", () => {
  const markup = renderToStaticMarkup(
    createElement(AuthCard, { title: "Create account" }, "Form")
  );

  assert.match(markup, /<h1[^>]*>Create account<\/h1>/);
  assert.equal(markup.includes("Sign in to continue shopping."), false);
  assert.match(markup, /Form/);
});

test("FormField associates its label and hint/error descriptions with the input", () => {
  const markup = renderToStaticMarkup(
    createElement(FormField, {
      label: "Email address",
      name: "email",
      type: "email",
      placeholder: "you@example.com",
      autoComplete: "email",
      required: true,
      hint: "We only use this for order updates.",
      error: "Enter a valid email address.",
    })
  );

  const labelFor = markup.match(/<label[^>]*for="([^"]+)"/)?.[1];
  assert.ok(labelFor, "label must have a for attribute");
  const inputTag = markup.match(/<input[^>]*>/)?.[0];
  assert.ok(inputTag, "input must be rendered");
  assert.match(inputTag, new RegExp(`id="${labelFor}"`));
  assert.match(inputTag, /name="email"/);
  assert.match(inputTag, /type="email"/);
  assert.match(inputTag, /placeholder="you@example.com"/);
  assert.match(inputTag, /autocomplete="email"/i);
  assert.match(inputTag, /required=""/);
  assert.match(inputTag, /aria-invalid="true"/);
  assert.match(
    inputTag,
    new RegExp(`aria-describedby="${labelFor}-error ${labelFor}-hint"`)
  );
  assert.match(markup, new RegExp(`<p id="${labelFor}-hint"`));
  assert.match(markup, new RegExp(`<p id="${labelFor}-error"`));
  assert.match(markup, /We only use this for order updates\./);
  assert.match(markup, /Enter a valid email address\./);
  assert.match(markup, /border-rose-300/);
});

test("FormField supports an explicit id and omits empty error descriptions", () => {
  const markup = renderToStaticMarkup(
    createElement(FormField, {
      id: "signup-password",
      label: "Password",
      name: "password",
      type: "password",
      error: "   ",
    })
  );

  assert.match(markup, /<label[^>]*for="signup-password"/);
  assert.match(markup, /<input[^>]*id="signup-password"/);
  assert.equal(markup.includes("aria-invalid"), false);
  assert.equal(markup.includes("aria-describedby"), false);
  assert.equal(markup.includes("text-rose-600"), false);
  assert.equal(markup.includes("Enter a valid"), false);
  assert.match(markup, /border-\[#E2E8F0\]/);
});

test("FormMessage uses alert semantics for errors and status semantics otherwise", () => {
  const errorMarkup = renderToStaticMarkup(
    createElement(FormMessage, { variant: "error" }, "This link is invalid.")
  );
  assert.match(errorMarkup, /role="alert"/);
  assert.match(errorMarkup, /aria-live="assertive"/);
  assert.match(errorMarkup, /bg-rose-50/);
  assert.match(errorMarkup, /This link is invalid\./);

  const successMarkup = renderToStaticMarkup(
    createElement(FormMessage, { variant: "success" }, "Password updated.")
  );
  assert.match(successMarkup, /role="status"/);
  assert.match(successMarkup, /aria-live="polite"/);
  assert.equal(successMarkup.includes('role="alert"'), false);
  assert.match(successMarkup, /bg-emerald-50/);

  const infoMarkup = renderToStaticMarkup(
    createElement(FormMessage, { variant: "info" }, "Check your email.")
  );
  assert.match(infoMarkup, /role="status"/);
  assert.match(infoMarkup, /Check your email\./);
});

test("FormMessage defaults to informational status styling", () => {
  const markup = renderToStaticMarkup(
    createElement(FormMessage, null, "Neutral update")
  );

  assert.match(markup, /role="status"/);
  assert.match(markup, /bg-\[#EFF6FF\]/);
  assert.match(markup, /Neutral update/);
});

test("AuthSubmitButton renders a normal submit button by default", () => {
  const markup = renderToStaticMarkup(
    createElement(AuthSubmitButton, { pendingLabel: "Signing in…" }, "Sign in")
  );

  assert.match(markup, /<button[^>]*type="submit"/);
  assert.match(markup, />Sign in</);
  assert.equal(markup.includes('disabled=""'), false);
  assert.equal(markup.includes("aria-busy"), false);
  assert.match(markup, /bg-\[#2563EB\]/);
  assert.match(markup, /rounded-full/);
});

test("AuthSubmitButton exposes a disabled, busy pending state", () => {
  const markup = renderToStaticMarkup(
    createElement(
      AuthSubmitButton,
      { pending: true, pendingLabel: "Creating account…" },
      "Create account"
    )
  );

  assert.match(markup, /<button[^>]*type="submit"[^>]*disabled=""/);
  assert.match(markup, /aria-busy="true"/);
  assert.match(markup, /Creating account…/);
  assert.equal(markup.includes(">Create account<"), false);
  assert.match(markup, /animate-spin/);
  assert.match(markup, /motion-reduce:animate-none/);
  assert.match(markup, /aria-hidden="true"/);
});

test("AuthSubmitButton supports custom pending labels, types, and disabled state", () => {
  const markup = renderToStaticMarkup(
    createElement(
      AuthSubmitButton,
      { pending: true, type: "button" },
      "Continue"
    )
  );
  assert.match(markup, /type="button"/);
  assert.match(markup, /Please wait…/);
  assert.match(markup, /disabled=""/);

  const disabledMarkup = renderToStaticMarkup(
    createElement(AuthSubmitButton, { disabled: true }, "Save")
  );
  assert.match(disabledMarkup, /disabled=""/);
  assert.equal(disabledMarkup.includes("aria-busy"), false);
});
