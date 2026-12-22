// Magyar. Ugyanazok a kulcsok, mint az en.js-ben; tegező hangnem.
export default {
  language: {
    label: 'Nyelv',
    en: 'English',
    hu: 'Magyar',
  },
  theme: {
    label: 'Téma',
    current: 'Téma: {mode}',
    light: 'Világos',
    dark: 'Sötét',
    system: 'Rendszer',
    systemNow: { light: 'világos', dark: 'sötét' },
  },
  account: {
    label: 'Fiók',
    profile: 'Profil',
    signOut: 'Kijelentkezés',
  },
  shell: {
    skip: 'Ugrás a tartalomra',
  },
  page: {
    signIn: 'Bejelentkezés',
    register: 'Fiók létrehozása',
    profile: 'Profil',
    notFound: 'Az oldal nem található',
  },
  password: {
    show: 'Jelszó megjelenítése',
    hide: 'Jelszó elrejtése',
  },
  auth: {
    about: 'A gorque-ról',
    headline: 'Minden út {logged} és visszajátszható.',
    logged: 'naplózva',
    features: {
      upload: {
        title: 'Élő feltöltés a Torque-ból',
        text: 'Állítsd a Torque appot a saját szerveredre, és az utak vezetés közben megérkeznek.',
      },
      map: {
        title: 'Sebesség szerint színezett utak',
        text: 'Bármelyik utat visszajátszhatod a térképen, az autó követi a kurzort.',
      },
      charts: {
        title: 'Saját grafikonelrendezés',
        text: 'Bármelyik OBD-adatot összevonhatod vagy szétválaszthatod, és elmentheted az elrendezést.',
      },
    },
    footer: 'gorque · saját szerveren futó Torque-telemetria',
    email: 'E-mail-cím',
    password: 'Jelszó',
    signIn: {
      title: 'Bejelentkezés',
      lead: 'Üdv újra! Azzal a fiókkal lépj be, amelyikre a Torque appod feltölt.',
      keep: 'Maradjak bejelentkezve ezen az eszközön',
      submit: 'Bejelentkezés',
      noAccount: 'Még nincs fiókod?',
      create: 'Hozz létre egyet',
      registered: 'A fiók elkészült. Jelentkezz be a folytatáshoz.',
      expired: 'Lejárt a munkameneted. Jelentkezz be újra, és ott folytathatod, ahol abbahagytad.',
    },
    register: {
      title: 'Fiók létrehozása',
      lead: 'Azt az e-mail-címet add meg, amellyel a Torque appod feltölt majd. Nevet később is adhatsz.',
      hint: 'Legalább {min} karakter.',
      submit: 'Fiók létrehozása',
      haveAccount: 'Van már fiókod?',
      signIn: 'Jelentkezz be',
    },
    error: {
      emailRequired: 'Add meg az e-mail-címed.',
      emailInvalid: "Érvényes e-mail-címet adj meg, például nev{'@'}pelda.hu.",
      passwordRequired: 'Add meg a jelszavad.',
      passwordChoose: 'Válassz jelszót.',
      passwordShort: 'Legalább {min} karaktert használj.',
      passwordLong: 'Legfeljebb {max} karaktert használj.',
      offline: 'A szerver nem érhető el. Ellenőrizd a kapcsolatot, és próbáld újra.',
      tooMany: 'Túl sok próbálkozás. Várj néhány percet, aztán próbáld újra.',
      wrong: 'Hibás e-mail-cím vagy jelszó.',
      server: 'Hiba történt a szerveren. Próbáld újra egy kicsit később.',
      taken: 'Ezzel az e-mail-címmel már van fiók.',
    },
  },
};
