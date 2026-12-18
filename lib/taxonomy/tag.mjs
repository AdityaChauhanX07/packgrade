/**
 * @param {string} language
 * @param {string} name
 */
export function tag(language, name) {
  const slug = name.toLowerCase()
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .replace(/[^\p{Letter}\p{Number}]+/gu, "-")
    .replace(/^-|-$/g, "");

  return slug ? `${language}:${slug}` : null;
}
