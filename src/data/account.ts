import { deleteAllCertificates } from './certificates';
import { readList, writeList } from './storage';

// The registered account ('user') and whether it is logged in ('loggedIn') are
// separate, so logging out does not delete the account you need to log in again.
const USER_KEY = 'user';
const LOGIN_KEY = 'loggedIn';

export interface Account {
  name: string;
  email: string;
  role: 'seeker' | 'employer';
}

const registeredAccount = (): Account | null => {
  try {
    const user = JSON.parse(localStorage.getItem(USER_KEY) ?? 'null');
    return typeof user?.email === 'string'
      ? {
          name: user.fullname || user.email || 'No name',
          email: user.email,
          role: user.role === 'employer' ? 'employer' : 'seeker',
        }
      : null;
  } catch {
    return null;
  }
};

export const hasAccount = () => registeredAccount() !== null;

/** The logged-in account, or null. */
export const currentAccount = (): Account | null => {
  const account = registeredAccount();
  const loggedIn = localStorage.getItem(LOGIN_KEY) ?? sessionStorage.getItem(LOGIN_KEY);
  return account && loggedIn === account.email ? account : null;
};

export const logOut = () => {
  localStorage.removeItem(LOGIN_KEY);
  sessionStorage.removeItem(LOGIN_KEY);
};

/**
 * Call after registering or after the password was checked. Without
 * "Remember me" the login ends when the tab is closed.
 */
export const logIn = (email: string, remember = true) => {
  logOut();
  (remember ? localStorage : sessionStorage).setItem(LOGIN_KEY, email);
};

export const dashboardOf = (role: Account['role']) => (role === 'employer' ? '/emdash' : '/sekdash');

/** Where "Post a vacancy" leads: the form, or registration as an employer. */
export const postVacancyPath = () =>
  currentAccount()?.role === 'employer' ? '/emdash?section=post' : '/register?role=employer';

/** Changes the name and email everywhere. Returns false when the browser could not store it. */
export const updateAccount = (name: string, email: string) => {
  const account = currentAccount();
  if (!account) return false;
  try {
    const user = JSON.parse(localStorage.getItem(USER_KEY) ?? '{}');
    localStorage.setItem(USER_KEY, JSON.stringify({ ...user, fullname: name, email }));
    logIn(email, localStorage.getItem(LOGIN_KEY) !== null);
  } catch {
    return false;
  }
  // Applications are found by email, so the ones already sent move along.
  const sent = readList<{ name: string; email: string }>('applications');
  return writeList(
    'applications',
    sent.map((item) =>
      item.email.toLowerCase() === account.email.toLowerCase() ? { ...item, name, email } : item
    )
  );
};

/** Logs out and deletes everything the site has saved in this browser. */
export const deleteAccount = () => {
  const saved = [
    USER_KEY,
    'savedJobs',
    'applications',
    'publishedVacancies',
    'deletedVacancies',
    'profile',
    'savedExamplesAdded',
    'vacancyDraft',
  ];
  saved.forEach((key) => localStorage.removeItem(key));
  logOut();
  deleteAllCertificates();
};
