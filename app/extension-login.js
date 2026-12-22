import md5 from "blueimp-md5";

function storageKey({ ext, domain }) {
  return "auracall:sip:" + ext + "@" + domain;
}

export function readLogin(extension) {
  try {
    return localStorage.getItem(storageKey(extension));
  } catch {
    return null;
  }
}

export function saveLogin(extension, password) {
  const key = storageKey(extension);
  if (!password) return localStorage.removeItem(key);
  const { ext, domain } = extension;
  localStorage.setItem(key, md5(ext + ":" + domain + ":" + password));
}
