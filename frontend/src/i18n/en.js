// English. vue-i18n message syntax: {name} is filled in; a literal @ { } | $ is written
// {'@'} and so on. hu.js has the same keys (e2e/unit/messages.test.mjs checks it).
export default {
  language: {
    label: 'Language',
    // Each language by its own name, in both lists.
    en: 'English',
    hu: 'Magyar',
  },
  theme: {
    label: 'Theme',
    current: 'Theme: {mode}',
    light: 'Light',
    dark: 'Dark',
    system: 'System',
    systemNow: { light: 'light', dark: 'dark' },
  },
  account: {
    label: 'Account',
    profile: 'Profile',
    signOut: 'Sign out',
  },
  shell: {
    skip: 'Skip to content',
  },
  // The browser tab's title: "<page> · gorque".
  page: {
    signIn: 'Sign in',
    register: 'Create account',
    profile: 'Profile',
    notFound: 'Page not found',
  },
  password: {
    show: 'Show password',
    hide: 'Hide password',
  },
  auth: {
    about: 'About gorque',
    headline: 'Every drive, {logged} and replayable.',
    logged: 'logged',
    features: {
      upload: {
        title: 'Live upload from Torque',
        text: 'Point the Torque app at your server; routes arrive while you drive.',
      },
      map: {
        title: 'Speed-colored routes',
        text: 'Replay any trip on the map with the car following the cursor.',
      },
      charts: {
        title: 'Your own chart layout',
        text: 'Combine or split any OBD metrics and save layouts.',
      },
    },
    footer: 'gorque · self-hosted Torque telemetry',
    email: 'Email',
    password: 'Password',
    signIn: {
      title: 'Sign in',
      lead: 'Welcome back. Use the account your Torque app uploads to.',
      keep: 'Keep me signed in on this device',
      submit: 'Sign in',
      noAccount: 'No account yet?',
      create: 'Create one',
      registered: 'Account created. Sign in to continue.',
      expired: 'Your session has expired. Sign in again to continue where you were.',
    },
    register: {
      title: 'Create account',
      lead: 'Use the email your Torque app will upload with; you can add a name later.',
      hint: 'At least {min} characters.',
      submit: 'Create account',
      haveAccount: 'Already have an account?',
      signIn: 'Sign in',
    },
    error: {
      emailRequired: 'Enter your email address.',
      emailInvalid: "Enter a valid email address, like name{'@'}example.com.",
      passwordRequired: 'Enter your password.',
      passwordChoose: 'Choose a password.',
      passwordShort: 'Use at least {min} characters.',
      passwordLong: 'Use at most {max} characters.',
      offline: "Can't reach the server. Check your connection and try again.",
      tooMany: 'Too many attempts. Wait a few minutes, then try again.',
      wrong: 'Email or password is incorrect.',
      server: 'Something went wrong on the server. Try again in a moment.',
      taken: 'An account with this email already exists.',
    },
  },
};
