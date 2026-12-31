export const passwordRules = [
  {label:"10+ characters", test:value=>value.length >= 10},
  {label:"Uppercase", test:value=>/[A-Z]/.test(value)},
  {label:"Lowercase", test:value=>/[a-z]/.test(value)},
  {label:"Number", test:value=>/\d/.test(value)}
];

export function emailError(email, requireDomain = false){
  const pattern = requireDomain ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/ : /^[^\s@]+@[^\s@]+$/;
  if(!email.trim()){ return "Enter your email address."; }
  if(!pattern.test(email.trim())){ return "Enter a valid email address."; }
}

function passwordErrors(password, confirmPassword, creating){
  const errors = {};
  if(!password){
    errors.password = "Enter your password.";
  }
  else if(creating && !passwordRules.every(rule=>rule.test(password))){
    errors.password = "Meet all four password requirements.";
  }

  if(creating && !confirmPassword){
    errors.confirmPassword = "Confirm your password.";
  }
  else if(creating && password !== confirmPassword){
    errors.confirmPassword = "Passwords do not match.";
  }
  return errors;
}

export function validateCredentials({email, password, confirmPassword}, registering){
  const error = emailError(email, registering);
  return {
    ...(error && {email:error}),
    ...passwordErrors(password, confirmPassword, registering)
  };
}

export function validateReset({code, password, confirmPassword}){
  return {
    ...(!/^\d{6}$/.test(code) && {code:"Enter the six-digit verification code."}),
    ...passwordErrors(password, confirmPassword, true)
  };
}
