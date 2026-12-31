import assert from "node:assert/strict";
import test from "node:test";
import { emailError, validateCredentials, validateReset } from "../src/authValidation.js";

const email = "guest@example.test";

test("login requires both fields and accepts existing short passwords", ()=>{
  assert.deepEqual(Object.keys(validateCredentials({email:" ", password:""}, false)), ["email", "password"]);
  assert.ok(validateCredentials({email:"not-an-email", password:"a"}, false).email);
  assert.deepEqual(validateCredentials({email, password:"old"}, false), {});
});

test("registration checks all four server password requirements", ()=>{
  for(const password of ["Abcdefgh1", "abcdefghi1", "ABCDEFGHI1", "Abcdefghij"]){
    const errors = validateCredentials({email, password, confirmPassword:password}, true);
    assert.deepEqual(Object.keys(errors), ["password"]);
  }
  const password = "Abcdefghi1";
  assert.deepEqual(validateCredentials({email, password, confirmPassword:password}, true), {});
});

test("registration checks the email domain and exact password confirmation", ()=>{
  const password = "Abcdefghi1";
  const errors = validateCredentials({email:"me@host", password, confirmPassword:""}, true);
  assert.deepEqual(Object.keys(errors), ["email", "confirmPassword"]);
  assert.ok(validateCredentials({email, password, confirmPassword:password + " "}, true).confirmPassword);
});

test("recovery requires an email and a six-digit verification code", ()=>{
  assert.ok(emailError(" "));
  assert.ok(emailError("guest@"));
  assert.equal(emailError(" guest@example.test "), undefined);
  const password = "Abcdefghi1";
  for(const code of ["", "12345", "1234567", "1a3456"]){
    assert.deepEqual(Object.keys(validateReset({code, password, confirmPassword:password})), ["code"]);
  }
  assert.deepEqual(validateReset({code:"123456", password, confirmPassword:password}), {});
});

test("password resets apply the same password and confirmation rules as registration", ()=>{
  const invalid = {password:"tooShort", confirmPassword:"different"};
  assert.deepEqual(validateReset({code:"123456", ...invalid}), validateCredentials({email, ...invalid}, true));
});
