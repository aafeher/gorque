// The letters in the account's round badge: the first two words of the name, or the first
// letter of the email while there is no name; none while the account is still unknown (a
// "?" there reads as help).
export function initialsOf(user) {
  const name = user?.name?.trim();
  if (name) {
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }
  return (user?.email?.[0] || '').toUpperCase();
}
