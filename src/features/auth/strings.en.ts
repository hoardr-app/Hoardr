export const authEn = {
  fields: {
    email: 'Email',
    password: 'Password',
    displayName: 'Display name',
  },
  validation: {
    email: 'Enter a valid email',
    passwordRequired: 'Password is required',
    passwordTooShort: 'At least 8 characters',
    displayNameRequired: 'Tell us what to call you',
  },
  login: {
    title: 'Welcome back',
    subtitle: 'Sign in to get back to your collection.',
    submit: 'Log in',
    toSignup: 'Create an account',
  },
  signup: {
    title: 'Start your collection',
    subtitle: 'Create an account to showcase and trade.',
    submit: 'Create account',
    toLogin: 'Back to login',
  },
  social: {
    or: 'or',
    google: 'Continue with Google',
  },
  googleErrors: {
    notConfigured: 'Google sign-in isn’t configured for this build yet (GOOGLE_WEB_CLIENT_ID is not set).',
    noIdToken: 'Google did not return an identity token. Check the configured web client ID.',
    noPlayServices: 'Google Play Services is unavailable or out of date on this device.',
  },
} as const;
